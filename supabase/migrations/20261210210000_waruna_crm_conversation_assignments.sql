begin;

-- Preserve the latest consent decision even when consecutive timestamps are equal.
create sequence public.waruna_crm_consent_event_order;
alter table public.waruna_crm_consents add column event_order bigint;
with ordered as (
  select id,row_number() over (order by recorded_at,(decision='opted_out'),id) as event_order
  from public.waruna_crm_consents
)
update public.waruna_crm_consents c set event_order=ordered.event_order from ordered where ordered.id=c.id;
select setval('public.waruna_crm_consent_event_order',coalesce(max(event_order),0)+1,false) from public.waruna_crm_consents;
alter table public.waruna_crm_consents alter column event_order set not null,
  alter column event_order set default nextval('public.waruna_crm_consent_event_order');
alter sequence public.waruna_crm_consent_event_order owned by public.waruna_crm_consents.event_order;
revoke all on sequence public.waruna_crm_consent_event_order from public,anon,authenticated,service_role;
create index waruna_crm_consent_order on public.waruna_crm_consents(contact_id,recorded_at desc,event_order desc);

create table public.waruna_crm_conversation_assignments (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.waruna_crm_leads(id),
  contact_id uuid not null references public.waruna_crm_contacts(id),
  phone_number_id text not null check (phone_number_id ~ '^[0-9]{5,30}$'),
  grade smallint not null,
  class_type text not null,
  anchor_id text not null references public.waruna_crm_messages(provider_id),
  approved_by uuid not null,
  approved_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_by uuid,
  check (expires_at > approved_at)
);

create index waruna_crm_conversation_assignment_current
  on public.waruna_crm_conversation_assignments(contact_id,phone_number_id,expires_at desc)
  where revoked_at is null;
alter table public.waruna_crm_conversation_assignments enable row level security;
revoke all on public.waruna_crm_conversation_assignments from public,anon,authenticated,service_role;
grant select on public.waruna_crm_conversation_assignments to authenticated;
create policy crm_office_read on public.waruna_crm_conversation_assignments for select to authenticated
  using ((select private.is_waruna_password_office()));

alter table public.waruna_crm_messages add column conversation_assignment_id uuid references public.waruna_crm_conversation_assignments(id);
alter table public.waruna_crm_outbox add column conversation_assignment_id uuid references public.waruna_crm_conversation_assignments(id);

create function public.waruna_crm_assign_conversation(p_lead uuid,p_anchor text,p_phone_id text,p_ads text[])
returns boolean language plpgsql security definer set search_path = '' as $$
declare contact_key uuid;
  lead_grade smallint;
  lead_class text;
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  select contact_id,grade,class_type into contact_key,lead_grade,lead_class from public.waruna_crm_leads
    where id=p_lead and grade is not null and class_type<>'unknown' and status not in ('archived','invalid','opted_out');
  if contact_key is null then return false; end if;
  perform 1 from public.waruna_crm_contacts where id=contact_key for update;
  if not exists (select from public.waruna_crm_messages m where m.provider_id=p_anchor and m.contact_id=contact_key
    and m.referral_type='ad' and m.referral_id=any(p_ads) and m.referral_phone_number_id=p_phone_id
    and m.sent_at between now()-interval '7 days' and now()) then return false; end if;
  update public.waruna_crm_conversation_assignments set revoked_at=now(),revoked_by=auth.uid()
    where contact_id=contact_key and phone_number_id=p_phone_id and revoked_at is null and expires_at>now();
  insert into public.waruna_crm_conversation_assignments(lead_id,contact_id,phone_number_id,grade,class_type,anchor_id,approved_by,expires_at)
    values(p_lead,contact_key,p_phone_id,lead_grade,lead_class,p_anchor,auth.uid(),now()+interval '7 days');
  return true;
end;
$$;

create function public.waruna_crm_revoke_conversation(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  update public.waruna_crm_conversation_assignments set revoked_at=now(),revoked_by=auth.uid()
    where id=p_id and revoked_at is null;
  return found;
end;
$$;

create or replace function private.waruna_crm_contact_can_message(p_contact uuid, p_kind text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce((
    select case when p_kind = 'template' then decision = 'opted_in'
      else decision is distinct from 'opted_out' and c.last_inbound_at > now() - interval '24 hours'
        and c.last_inbound_at <= now() end
    from public.waruna_crm_contacts c
    left join lateral (
      select decision from public.waruna_crm_consents where contact_id = c.id order by recorded_at desc,event_order desc limit 1
    ) consent on true where c.id = p_contact
  ), false)
$$;

create function private.waruna_crm_active_assignments(p_phone_id text,p_ads text[])
returns setof public.waruna_crm_conversation_assignments language sql stable set search_path = '' as $$
  select a.* from public.waruna_crm_conversation_assignments a
    join public.waruna_crm_messages m on m.provider_id=a.anchor_id and m.contact_id=a.contact_id
    join public.waruna_crm_leads l on l.id=a.lead_id
    where a.phone_number_id=p_phone_id and a.revoked_at is null and a.expires_at>now()
      and m.referral_type='ad' and m.referral_id=any(p_ads) and m.referral_phone_number_id=p_phone_id
      and l.grade=a.grade and l.class_type=a.class_type and l.status not in ('archived','invalid','opted_out')
      and (select decision from public.waruna_crm_consents c where c.contact_id=a.contact_id
        order by recorded_at desc,event_order desc limit 1) is distinct from 'opted_out';
$$;

create function public.waruna_crm_quoted_assignments(p_phone_id text,p_ads text[],p_contexts text[])
returns table(context_id text,assignment_id uuid,phone text,approved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select quote.context_id,a.id,c.phone,a.approved_at
  from private.waruna_crm_active_assignments(p_phone_id,p_ads) a
  join public.waruna_crm_contacts c on c.id=a.contact_id
  join lateral (
    select a.anchor_id as context_id where a.anchor_id=any(p_contexts)
    union
    select m.provider_id from public.waruna_crm_messages m
      where m.conversation_assignment_id=a.id and m.contact_id=a.contact_id and m.provider_id=any(p_contexts)
    union
    select o.provider_id from public.waruna_crm_outbox o
      where o.conversation_assignment_id=a.id and o.contact_id=a.contact_id and o.provider_id=any(p_contexts)
        and o.status in ('accepted','sent','delivered','read')
  ) quote on true;
$$;

create function public.waruna_crm_capture_quoted_messages(p_phone_id text,p_ads text[],p_messages jsonb)
returns text[] language plpgsql security definer set search_path = '' as $$
declare saved text[];
  eligible jsonb;
begin
  perform 1 from public.waruna_crm_conversation_assignments a where a.id::text in (
    select item->>'assignment_id' from jsonb_array_elements(p_messages) item
  ) order by a.id for update;
  -- Recheck the route after discovery. The quote must resolve to the same live assignment and phone.
  select array_agg(item->>'provider_id'),coalesce(jsonb_agg(item),'[]'::jsonb) into saved,eligible
  from (
    select distinct on (item->>'provider_id') item
    from jsonb_array_elements(p_messages) item
    join public.waruna_crm_quoted_assignments(p_phone_id,p_ads,array[item->>'context_id']) route
      on route.phone=item->>'phone' and route.assignment_id::text=item->>'assignment_id'
    where (item->>'sent_at')::timestamptz >= route.approved_at and (item->>'sent_at')::timestamptz<=now()
    order by item->>'provider_id'
  ) matches;
  perform public.capture_waruna_whatsapp_messages(eligible);

  -- Replays may arrive with a duplicate ID. Associate only messages belonging to the approved contact.
  update public.waruna_crm_messages m set conversation_assignment_id=a.id
    from jsonb_array_elements(eligible) item
    join public.waruna_crm_conversation_assignments a on a.id::text=item->>'assignment_id'
    where m.provider_id=item->>'provider_id' and m.provider_id=any(saved) and m.contact_id=a.contact_id
      and m.conversation_assignment_id is null
      and m.referral_id is null;
  return coalesce(saved,'{}'::text[]);
end;
$$;

alter table public.waruna_crm_outbox add column requested_lead_id uuid references public.waruna_crm_leads(id);

create or replace function public.waruna_crm_enqueue(p_id uuid, p_lead uuid, p_kind text, p_payload jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  contact_key uuid;
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  select contact_id into contact_key from public.waruna_crm_leads where id = p_lead and status not in ('opted_out','invalid','archived');
  if contact_key is null or not private.waruna_crm_contact_can_message(contact_key, p_kind) then return false; end if;
  if p_kind not in ('text','image','document','template') or jsonb_typeof(p_payload) <> 'object'
    or pg_column_size(p_payload) > 20000 then return false; end if;
  insert into public.waruna_crm_outbox (id, contact_id, kind, payload, created_by,requested_lead_id)
    values (p_id,contact_key,p_kind,p_payload,auth.uid(),p_lead) on conflict (id) do nothing;
  return true;
end;
$$;

create or replace function public.waruna_crm_shared_reply_allowed(p_id uuid,p_phone_id text,p_ad_ids text[])
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.waruna_crm_outbox q set conversation_assignment_id=a.id
    from private.waruna_crm_active_assignments(p_phone_id,p_ad_ids) a
    where q.id=p_id and q.contact_id=a.contact_id and q.status='sending' and q.campaign_id is null
      and q.kind in ('text','image','document') and q.requested_lead_id=a.lead_id
      and exists (select from public.waruna_crm_messages m where m.contact_id=a.contact_id
        and (m.provider_id=a.anchor_id or m.conversation_assignment_id=a.id)
        and m.sent_at between now()-interval '24 hours' and now());
  return found;
end;
$$;

revoke all on function private.waruna_crm_active_assignments(text,text[]) from public,anon,authenticated,service_role;
revoke all on function public.waruna_crm_assign_conversation(uuid,text,text,text[]),public.waruna_crm_revoke_conversation(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.waruna_crm_assign_conversation(uuid,text,text,text[]),public.waruna_crm_revoke_conversation(uuid) to authenticated;
revoke all on function public.waruna_crm_quoted_assignments(text,text[],text[]),public.waruna_crm_capture_quoted_messages(text,text[],jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.waruna_crm_quoted_assignments(text,text[],text[]),public.waruna_crm_capture_quoted_messages(text,text[],jsonb) to service_role;

commit;
