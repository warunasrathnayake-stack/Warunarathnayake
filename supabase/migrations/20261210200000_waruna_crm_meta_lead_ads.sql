begin;

alter table public.waruna_crm_leads
  drop constraint waruna_crm_leads_source_check,
  add constraint waruna_crm_leads_source_check check (source in ('whatsapp','office_import','meta_lead_ads'));
alter table public.waruna_crm_messages
  add column ctwa_clid text check (char_length(ctwa_clid) <= 512),
  add column referral_phone_number_id text check (referral_phone_number_id ~ '^[0-9]{5,30}$');

create table public.waruna_crm_meta_lead_events (
  provider_id text primary key check (provider_id ~ '^[0-9]{5,30}$'),
  page_id text not null check (page_id ~ '^[0-9]{5,30}$'),
  form_id text not null check (form_id ~ '^[0-9]{5,30}$'),
  status text not null default 'pending' check (status in ('pending','processing','captured','review','failed')),
  contact_id uuid references public.waruna_crm_contacts(id),
  platform text check (platform in ('fb','ig')),
  ad_id text check (ad_id ~ '^[0-9]{5,30}$'),
  submitted_at timestamptz,
  provider_code integer,
  attempts integer not null default 0,
  received_at timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index waruna_crm_meta_events_due on public.waruna_crm_meta_lead_events (next_attempt_at,provider_id) where status='pending';
create index waruna_crm_meta_events_contact on public.waruna_crm_meta_lead_events (contact_id,received_at desc);
create index waruna_crm_meta_events_recent on public.waruna_crm_meta_lead_events (received_at desc);

-- A review signal carries only a keyed digest and a count. The conversations stay in Meta.
create table public.waruna_crm_review_signals (
  batch_key text primary key check (batch_key ~ '^[a-f0-9]{64}$'),
  unresolved integer not null check (unresolved between 1 and 10000),
  raised_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid
);

alter table public.waruna_crm_meta_lead_events enable row level security;
alter table public.waruna_crm_review_signals enable row level security;
revoke all on public.waruna_crm_meta_lead_events,public.waruna_crm_review_signals from public,anon,authenticated,service_role;
grant select on public.waruna_crm_meta_lead_events,public.waruna_crm_review_signals to authenticated;
create policy crm_office_read on public.waruna_crm_meta_lead_events for select to authenticated
  using ((select private.is_waruna_password_office()));
create policy crm_office_read on public.waruna_crm_review_signals for select to authenticated
  using ((select private.is_waruna_password_office()));

create function public.waruna_crm_ingest_meta_events(p_events jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.waruna_crm_meta_lead_events(provider_id,page_id,form_id)
    select provider_id,page_id,form_id
    from jsonb_to_recordset(p_events) as event(provider_id text,page_id text,form_id text)
    order by provider_id on conflict(provider_id) do nothing;
$$;

create function public.waruna_crm_claim_meta_lead(p_provider_ids text[] default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare event public.waruna_crm_meta_lead_events;
begin
  update public.waruna_crm_meta_lead_events set status='failed',updated_at=now()
    where status='processing' and updated_at<now()-interval '5 minutes' and attempts>=6;
  select * into event from public.waruna_crm_meta_lead_events
    where (p_provider_ids is null or provider_id=any(p_provider_ids)) and attempts<6
      and ((status='pending' and next_attempt_at<=now())
        or (status='processing' and updated_at<now()-interval '5 minutes'))
    order by next_attempt_at,provider_id limit 1 for update skip locked;
  if not found then return null; end if;
  update public.waruna_crm_meta_lead_events set status='processing',attempts=attempts+1,updated_at=now()
    where provider_id=event.provider_id;
  return jsonb_build_object('provider_id',event.provider_id,'page_id',event.page_id,'form_id',event.form_id,'attempts',event.attempts+1);
end;
$$;

create function public.waruna_crm_finish_meta_lead(p_id text,p_attempt integer,p_outcome text,p_data jsonb,p_code integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  event public.waruna_crm_meta_lead_events;
  contact_key uuid;
  details record;
begin
  select * into event from public.waruna_crm_meta_lead_events
    where provider_id=p_id and status='processing' and attempts=p_attempt for update;
  if not found then return; end if;
  if p_outcome='captured' then
    select * into details from jsonb_to_record(p_data) as lead(
      phone text,display_name text,grade smallint,class_type text,platform text,ad_id text,submitted_at timestamptz
    );
    insert into public.waruna_crm_contacts(phone,display_name)
      values(details.phone,details.display_name) on conflict(phone) do nothing;
    select id into strict contact_key from public.waruna_crm_contacts where phone=details.phone for update;
    if not exists (select from public.waruna_crm_leads where contact_id=contact_key and class_type=details.class_type
        and (details.grade is null or grade=details.grade)) then
      update public.waruna_crm_leads set grade=details.grade,class_type=details.class_type,updated_at=now()
        where contact_id=contact_key and grade is null and class_type='unknown' and status='new'
          and remarks is null and follow_up_on is null and online_registration_id is null;
      if not found then
        insert into public.waruna_crm_leads(contact_id,grade,class_type,source)
          values(contact_key,details.grade,details.class_type,'meta_lead_ads') on conflict do nothing;
      end if;
    end if;
    update public.waruna_crm_meta_lead_events
      set status='captured',contact_id=contact_key,platform=details.platform,ad_id=details.ad_id,
          submitted_at=details.submitted_at,updated_at=now(),provider_code=null
      where provider_id=p_id;
  elsif p_outcome='retry' and p_attempt<6 then
    update public.waruna_crm_meta_lead_events set status='pending',updated_at=now(),
      next_attempt_at=now()+make_interval(secs=>30*(1<<least(p_attempt,6))),provider_code=p_code
      where provider_id=p_id;
  elsif p_outcome in ('retry','failed','review') then
    update public.waruna_crm_meta_lead_events set status=case when p_outcome='review' then 'review' else 'failed' end,
      updated_at=now(),provider_code=p_code where provider_id=p_id;
  end if;
end;
$$;

create function public.waruna_crm_requeue_meta_lead(p_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  update public.waruna_crm_meta_lead_events set status='pending',attempts=0,next_attempt_at=now(),updated_at=now()
    where provider_id=p_id and status='failed';
  return found;
end;
$$;

create function public.waruna_crm_record_review_signal(p_digest text,p_count integer)
returns void language sql security definer set search_path = '' as $$
  insert into public.waruna_crm_review_signals(batch_key,unresolved)
    values(p_digest,p_count) on conflict(batch_key) do nothing;
$$;

create function public.waruna_crm_ack_review(p_digest text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  update public.waruna_crm_review_signals set reviewed_at=now(),reviewed_by=auth.uid()
    where batch_key=p_digest and reviewed_at is null;
  return found;
end;
$$;

create function public.waruna_crm_capture_ctwa(p_events jsonb)
returns void language sql security definer set search_path = '' as $$
  update public.waruna_crm_messages m set ctwa_clid=coalesce(m.ctwa_clid,event.ctwa_clid),
    referral_phone_number_id=coalesce(m.referral_phone_number_id,event.phone_number_id)
  from jsonb_to_recordset(p_events) as event(provider_id text,ctwa_clid text,phone_number_id text)
  where m.provider_id=event.provider_id and m.referral_type='ad';
$$;

create function public.waruna_crm_shared_reply_allowed(p_id uuid,p_phone_id text,p_ad_ids text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.waruna_crm_outbox q
    join public.waruna_crm_messages m on m.contact_id=q.contact_id
    where q.id=p_id and q.status='sending' and q.campaign_id is null
      and m.referral_type='ad' and m.referral_id=any(p_ad_ids)
      and m.referral_phone_number_id=p_phone_id and m.sent_at<=now() and m.sent_at>now()-interval '24 hours'
  );
$$;

do $$
declare signature text;
begin
  foreach signature in array array[
    'waruna_crm_ingest_meta_events(jsonb)','waruna_crm_claim_meta_lead(text[])',
    'waruna_crm_finish_meta_lead(text,integer,text,jsonb,integer)','waruna_crm_record_review_signal(text,integer)',
    'waruna_crm_capture_ctwa(jsonb)','waruna_crm_shared_reply_allowed(uuid,text,text[])'
  ] loop
    execute 'revoke all on function public.'||signature||' from public,anon,authenticated,service_role';
    execute 'grant execute on function public.'||signature||' to service_role';
  end loop;
end;
$$;
revoke all on function public.waruna_crm_ack_review(text) from public,anon,authenticated,service_role;
grant execute on function public.waruna_crm_ack_review(text) to authenticated;
revoke all on function public.waruna_crm_requeue_meta_lead(text) from public,anon,authenticated,service_role;
grant execute on function public.waruna_crm_requeue_meta_lead(text) to authenticated;

commit;
