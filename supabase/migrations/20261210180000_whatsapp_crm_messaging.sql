begin;

alter table public.waruna_crm_contacts add column is_test boolean not null default false;
alter table public.waruna_crm_messages add column media_id text;
alter table public.waruna_crm_leads add column online_registration_id uuid references public.online_class_registrations(id);
create unique index waruna_crm_linked_registration on public.waruna_crm_leads (online_registration_id)
  where online_registration_id is not null;

create table public.waruna_crm_campaigns (
  id uuid primary key,
  grade smallint not null check (grade between 6 and 11),
  template_name text not null,
  language text not null,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table public.waruna_crm_outbox (
  id uuid primary key,
  contact_id uuid not null references public.waruna_crm_contacts(id),
  campaign_id uuid references public.waruna_crm_campaigns(id),
  kind text not null check (kind in ('text','image','document','template')),
  payload jsonb not null,
  status text not null default 'queued' check (status in
    ('queued','sending','accepted','sent','delivered','read','failed','uncertain','cancelled')),
  provider_id text unique,
  result_code integer,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, contact_id)
);
create index waruna_crm_outbox_pending on public.waruna_crm_outbox (created_at, id) where status = 'queued';
create index waruna_crm_outbox_history on public.waruna_crm_outbox (contact_id, created_at desc);

alter table public.waruna_crm_campaigns enable row level security;
alter table public.waruna_crm_outbox enable row level security;
revoke all on public.waruna_crm_outbox, public.waruna_crm_campaigns from public, anon, authenticated, service_role;
grant select on public.waruna_crm_outbox, public.waruna_crm_campaigns to authenticated;
create policy crm_office_read on public.waruna_crm_outbox for select to authenticated using ((select private.is_waruna_password_office()));
create policy crm_office_read on public.waruna_crm_campaigns for select to authenticated using ((select private.is_waruna_password_office()));

create function private.waruna_crm_contact_can_message(p_contact uuid, p_kind text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce((
    select case when p_kind = 'template' then decision = 'opted_in'
      else decision is distinct from 'opted_out' and c.last_inbound_at > now() - interval '24 hours'
        and c.last_inbound_at <= now() end
    from public.waruna_crm_contacts c
    left join lateral (
      select decision from public.waruna_crm_consents where contact_id = c.id order by recorded_at desc,id desc limit 1
    ) consent on true where c.id = p_contact
  ), false)
$$;

create function public.waruna_crm_enqueue(p_id uuid, p_lead uuid, p_kind text, p_payload jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  contact_key uuid;
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  select contact_id into contact_key from public.waruna_crm_leads where id = p_lead and status not in ('opted_out','invalid','archived');
  if contact_key is null or not private.waruna_crm_contact_can_message(contact_key, p_kind) then return false; end if;
  if p_kind not in ('text','image','document','template') or jsonb_typeof(p_payload) <> 'object'
    or pg_column_size(p_payload) > 20000 then return false; end if;
  insert into public.waruna_crm_outbox (id, contact_id, kind, payload, created_by)
    values (p_id,contact_key,p_kind,p_payload,auth.uid()) on conflict (id) do nothing;
  return true;
end;
$$;

create function private.waruna_crm_campaign_recipients(p_grade smallint)
returns setof uuid language sql stable set search_path = '' as $$
  select c.id from public.waruna_crm_contacts c
  where not c.is_test and private.waruna_crm_contact_can_message(c.id, 'template')
    and exists (select from public.waruna_crm_leads l where l.contact_id = c.id and l.grade = p_grade
      and l.class_type = 'online' and l.status in ('new','contacted','interested','pending','follow_up')
      and l.online_registration_id is null)
    and not exists (
      select from public.waruna_crm_leads l where l.contact_id = c.id and l.grade = p_grade and l.class_type = 'online'
        and l.status in ('registered','opted_out','invalid')
    )
    and not exists (
      select from public.online_class_registrations r where r.guardian_phone = c.phone and r.grade = p_grade
        and r.campaign_year = 2027 and r.status <> 'cancelled'
    )
$$;

create function public.waruna_crm_campaign_count(p_grade smallint)
returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  return (select count(*)::integer from private.waruna_crm_campaign_recipients(p_grade));
end;
$$;

create function public.waruna_crm_enqueue_campaign(p_id uuid, p_grade smallint, p_name text, p_language text, p_expected integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  recipients uuid[];
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  if p_name !~ '^[a-z0-9_]{1,128}$' or p_language !~ '^[a-zA-Z_]{2,16}$' then return -1; end if;
  select array_agg(id) into recipients from private.waruna_crm_campaign_recipients(p_grade) as id;
  if coalesce(cardinality(recipients), 0) <> p_expected or p_expected not between 1 and 300 then return -1; end if;
  insert into public.waruna_crm_campaigns(id,grade,template_name,language,created_by)
    values(p_id,p_grade,p_name,p_language,auth.uid()) on conflict (id) do nothing;
  if not found then return 0; end if;
  insert into public.waruna_crm_outbox(id,contact_id,campaign_id,kind,payload,created_by)
    select gen_random_uuid(),id,p_id,'template',jsonb_build_object('name',p_name,'language',p_language),auth.uid()
    from unnest(recipients) as id;
  return cardinality(recipients);
end;
$$;

create function public.waruna_crm_claim(p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item public.waruna_crm_outbox;
  recipient text;
  class_grade smallint;
begin
  update public.waruna_crm_outbox set status='uncertain',updated_at=now()
    where status='sending' and updated_at < now()-interval '5 minutes';
  select * into item from public.waruna_crm_outbox where status='queued' and (p_id is null or id=p_id)
    order by created_at,id limit 1 for update skip locked;
  if not found then return null; end if;
  select phone into recipient from public.waruna_crm_contacts where id=item.contact_id;
  if item.campaign_id is not null then
    select grade into class_grade from public.waruna_crm_campaigns where id=item.campaign_id;
  end if;
  if not private.waruna_crm_contact_can_message(item.contact_id,item.kind) or
     (class_grade is not null and not exists (select from private.waruna_crm_campaign_recipients(class_grade) as id where id=item.contact_id)) then
    update public.waruna_crm_outbox set status='cancelled',updated_at=now() where id=item.id;
    return jsonb_build_object('cancelled',true);
  end if;
  update public.waruna_crm_outbox set status='sending',updated_at=now() where id=item.id;
  return jsonb_build_object('id',item.id,'phone',recipient,'kind',item.kind,'payload',item.payload,'campaign',item.campaign_id is not null);
end;
$$;

create function public.waruna_crm_finish(p_id uuid, p_status text, p_provider text, p_code integer)
returns void language sql security definer set search_path = '' as $$
  update public.waruna_crm_outbox set status=p_status,provider_id=p_provider,result_code=p_code,updated_at=now()
  where id=p_id and status='sending' and p_status in ('accepted','failed','uncertain');
$$;

create function public.waruna_crm_delivery(p_events jsonb, p_media jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare event record;
begin
  for event in select * from jsonb_to_recordset(p_events) as e(id uuid,provider_id text,status text,code integer) loop
    update public.waruna_crm_outbox q set provider_id=coalesce(q.provider_id,event.provider_id),
      status=event.status,result_code=event.code,updated_at=now()
    where (q.provider_id=event.provider_id or (q.provider_id is null and q.id=event.id))
      and q.status in ('sending','uncertain','accepted','sent','delivered','failed')
      and (event.status='read' or (event.status='delivered' and q.status<>'delivered')
        or (event.status='sent' and q.status in ('sending','uncertain','accepted'))
        or (event.status='failed' and q.status in ('sending','uncertain','accepted','sent')));
  end loop;
  update public.waruna_crm_messages m set media_id=e.media_id
  from jsonb_to_recordset(p_media) as e(provider_id text,media_id text)
  where m.provider_id=e.provider_id and e.media_id ~ '^[0-9]{5,30}$';
end;
$$;

create function public.waruna_crm_link_online(p_lead uuid,p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  select r.id into target from public.online_class_registrations r
    join public.waruna_crm_leads l on l.id=p_lead and l.grade=r.grade and l.class_type='online'
    join public.waruna_crm_contacts c on c.id=l.contact_id and c.phone=r.guardian_phone
    where r.registration_code=p_code and r.campaign_year=2027 and r.status<>'cancelled'
    for update of l;
  if target is null then return false; end if;
  update public.waruna_crm_leads set online_registration_id=target,status='registered',updated_at=now()
    where id=p_lead and (online_registration_id is null or online_registration_id=target);
  return found;
end;
$$;

create or replace function public.waruna_crm_edit_lead(
  p_id uuid,p_grade smallint,p_class_type text,p_status text,p_follow_up date,p_remarks text
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  update public.waruna_crm_leads set grade=p_grade,class_type=p_class_type,status=p_status,
    follow_up_on=p_follow_up,remarks=p_remarks,updated_at=now()
  where id=p_id and (online_registration_id is null or
    (grade is not distinct from p_grade and class_type=p_class_type and p_status='registered'));
  return found;
end;
$$;

create function public.waruna_crm_flag_test(p_lead uuid,p_test boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  update public.waruna_crm_contacts c set is_test=p_test from public.waruna_crm_leads l where l.id=p_lead and l.contact_id=c.id;
end;
$$;

create table public.waruna_crm_connection_checks (
  id uuid primary key default gen_random_uuid(),
  checked_by uuid not null,
  checked_at timestamptz not null default now(),
  phone_verified boolean not null,
  app_subscribed boolean,
  graph_code integer
);
alter table public.waruna_crm_connection_checks enable row level security;
revoke all on public.waruna_crm_connection_checks from public, anon, authenticated, service_role;
grant select on public.waruna_crm_connection_checks to authenticated;
create policy crm_office_read on public.waruna_crm_connection_checks for select to authenticated
  using ((select private.is_waruna_password_office()));

create function public.waruna_crm_connection_check(p_verified boolean,p_subscribed boolean,p_code integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  insert into public.waruna_crm_connection_checks(checked_by,phone_verified,app_subscribed,graph_code)
    values(auth.uid(),p_verified,p_subscribed,p_code);
end;
$$;

create function public.waruna_crm_cancel_campaign(p_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare cancelled integer;
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  update public.waruna_crm_outbox set status='cancelled',updated_at=now() where campaign_id=p_id and status='queued';
  get diagnostics cancelled = row_count;
  return cancelled;
end;
$$;

create function public.waruna_crm_delivery_report(p_from timestamptz,p_until timestamptz)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(status,total),'{}'::jsonb) from (
    select status,count(*) as total from public.waruna_crm_outbox
      where (p_from is null or created_at>=p_from) and (p_until is null or created_at<p_until)
      group by status
  ) totals;
$$;

do $$
declare signature text;
begin
  foreach signature in array array[
    'waruna_crm_enqueue(uuid,uuid,text,jsonb)','waruna_crm_campaign_count(smallint)',
    'waruna_crm_connection_check(boolean,boolean,integer)','waruna_crm_cancel_campaign(uuid)',
    'waruna_crm_delivery_report(timestamptz,timestamptz)',
    'waruna_crm_enqueue_campaign(uuid,smallint,text,text,integer)','waruna_crm_link_online(uuid,text)','waruna_crm_flag_test(uuid,boolean)'
  ] loop
    execute 'revoke all on function public.'||signature||' from public, anon, authenticated, service_role';
    execute 'grant execute on function public.'||signature||' to authenticated';
  end loop;
  foreach signature in array array[
    'waruna_crm_claim(uuid)','waruna_crm_finish(uuid,text,text,integer)','waruna_crm_delivery(jsonb,jsonb)'
  ] loop
    execute 'revoke all on function public.'||signature||' from public, anon, authenticated, service_role';
    execute 'grant execute on function public.'||signature||' to service_role';
  end loop;
end;
$$;
revoke all on function private.waruna_crm_contact_can_message(uuid,text), private.waruna_crm_campaign_recipients(smallint)
  from public, anon, authenticated, service_role;

commit;
