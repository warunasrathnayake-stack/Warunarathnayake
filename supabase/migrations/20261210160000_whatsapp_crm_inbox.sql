begin;

create table public.waruna_crm_contacts (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\+94[1-9][0-9]{8}$'),
  display_name text check (char_length(display_name) <= 120),
  last_inbound_at timestamptz,
  last_read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.waruna_crm_leads (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.waruna_crm_contacts(id),
  grade smallint check (grade between 6 and 11),
  class_type text not null default 'unknown' check (class_type in ('unknown','online','physical','general')),
  source text not null default 'whatsapp' check (source in ('whatsapp','office_import')),
  status text not null default 'new' check (status in
    ('new','contacted','interested','pending','registered','follow_up','declined','invalid','opted_out','archived')),
  follow_up_on date,
  remarks text check (char_length(remarks) <= 1500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (contact_id, grade, class_type)
);

create table public.waruna_crm_messages (
  provider_id text primary key check (char_length(provider_id) <= 518 and provider_id ~ '^wamid\.[A-Za-z0-9_+/=.-]+$'),
  contact_id uuid not null references public.waruna_crm_contacts(id),
  sent_at timestamptz not null,
  kind text not null check (kind ~ '^[a-z_]{1,30}$'),
  body text check (char_length(body) <= 4096),
  referral_id text check (char_length(referral_id) <= 150),
  referral_type text check (char_length(referral_type) <= 30),
  received_at timestamptz not null default now()
);

create table public.waruna_crm_imports (
  id uuid primary key default gen_random_uuid(),
  performed_by uuid not null,
  rows_submitted integer not null,
  leads_added integer not null,
  created_at timestamptz not null default now()
);

create table public.waruna_crm_consents (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.waruna_crm_contacts(id),
  recorded_by uuid not null,
  decision text not null check (decision in ('opted_in','opted_out')),
  evidence text not null check (char_length(evidence) between 3 and 400),
  recorded_at timestamptz not null default now()
);

create index waruna_crm_consent_latest on public.waruna_crm_consents (contact_id, recorded_at desc, id desc);
create index waruna_crm_import_latest on public.waruna_crm_imports (created_at desc);
create index waruna_crm_lead_dates on public.waruna_crm_leads (created_at desc);
create index waruna_crm_inbox on public.waruna_crm_contacts (last_inbound_at desc, id desc);
create index waruna_crm_leads_filter on public.waruna_crm_leads (grade, class_type, status, created_at desc);
create index waruna_crm_message_received on public.waruna_crm_messages (received_at desc);
create index waruna_crm_message_history on public.waruna_crm_messages (contact_id, sent_at desc, provider_id desc);

do $$
declare
  crm_table text;
begin
  foreach crm_table in array array[
    'waruna_crm_contacts','waruna_crm_leads','waruna_crm_messages','waruna_crm_imports','waruna_crm_consents'
  ] loop
    execute format('alter table public.%I enable row level security', crm_table);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', crm_table);
    execute format('grant select on table public.%I to authenticated', crm_table);
    execute format(
      'create policy crm_office_read on public.%I for select to authenticated using ((select private.is_waruna_password_office()))',
      crm_table
    );
  end loop;
end;
$$;

create function public.capture_waruna_whatsapp_messages(p_messages jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  incoming record;
  contact_key uuid;
  inserted integer := 0;
begin
  if jsonb_typeof(p_messages) is distinct from 'array' or jsonb_array_length(p_messages) > 1000 then
    raise exception 'Invalid WhatsApp batch';
  end if;
  for incoming in select * from jsonb_to_recordset(p_messages) as msg(
    provider_id text, phone text, display_name text, sent_at timestamptz, kind text, body text,
    referral_id text, referral_type text
  ) order by phone, provider_id loop
    if exists (select from public.waruna_crm_messages where provider_id = incoming.provider_id) then
      continue;
    end if;
    insert into public.waruna_crm_contacts as contacts (phone, display_name, last_inbound_at)
      values (incoming.phone, incoming.display_name, incoming.sent_at)
      on conflict (phone) do update set
        display_name = case when contacts.last_inbound_at is null or excluded.last_inbound_at >= contacts.last_inbound_at
          then coalesce(excluded.display_name, contacts.display_name) else contacts.display_name end,
        last_inbound_at = greatest(contacts.last_inbound_at, excluded.last_inbound_at)
      returning id into contact_key;

    insert into public.waruna_crm_messages
      (provider_id, contact_id, sent_at, kind, body, referral_id, referral_type)
      values (incoming.provider_id, contact_key, incoming.sent_at, incoming.kind, incoming.body,
        incoming.referral_id, incoming.referral_type)
      on conflict (provider_id) do nothing;

    if found then
      inserted := inserted + 1;
      insert into public.waruna_crm_leads (contact_id)
        select contact_key where not exists (
          select from public.waruna_crm_leads where contact_id = contact_key
        ) on conflict do nothing;
    end if;
  end loop;
  return inserted;
end;
$$;

create function public.waruna_crm_edit_lead(
  p_id uuid, p_grade smallint, p_class_type text, p_status text, p_follow_up date, p_remarks text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_waruna_password_office() then
    raise insufficient_privilege;
  end if;
  update public.waruna_crm_leads
    set grade = p_grade, class_type = p_class_type, status = p_status,
        follow_up_on = p_follow_up, remarks = p_remarks, updated_at = now()
    where id = p_id;
  return found;
end;
$$;

create function public.waruna_crm_add_class_lead(p_source_lead uuid, p_grade smallint, p_class_type text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  lead_key uuid;
  contact_key uuid;
  lead_source text;
begin
  if not private.is_waruna_password_office() then
    raise insufficient_privilege;
  end if;
  if p_grade is null or p_class_type is null or p_class_type = 'unknown' then
    raise exception 'Choose a grade and class type';
  end if;
  select contact_id, source into contact_key, lead_source from public.waruna_crm_leads where id = p_source_lead;
  if contact_key is null then
    return null;
  end if;
  perform 1 from public.waruna_crm_contacts where id = contact_key for update;
  insert into public.waruna_crm_leads (contact_id, grade, class_type, source)
    values (contact_key, p_grade, p_class_type, lead_source)
    on conflict (contact_id, grade, class_type) do nothing
    returning id into lead_key;
  if lead_key is null then
    select id into lead_key from public.waruna_crm_leads
      where contact_id = contact_key and grade = p_grade and class_type = p_class_type;
  end if;
  return lead_key;
end;
$$;

create function public.waruna_crm_mark_read(p_contact uuid, p_seen_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_waruna_password_office() then
    raise insufficient_privilege;
  end if;
  update public.waruna_crm_contacts
    set last_read_at = greatest(last_read_at, least(p_seen_at, last_inbound_at))
    where id = p_contact and p_seen_at is not null;
end;
$$;

create function public.waruna_crm_import_contacts(p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  imported record;
  contact_key uuid;
  inserted integer := 0;
begin
  if not private.is_waruna_password_office() then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 300 then
    raise exception 'Invalid contact import';
  end if;
  for imported in select * from jsonb_to_recordset(p_rows) as row_data(
    phone text, display_name text, grade smallint, class_type text
  ) order by phone, grade, class_type loop
    insert into public.waruna_crm_contacts (phone, display_name)
      values (imported.phone, nullif(imported.display_name, '')) on conflict (phone) do nothing;
    select id into strict contact_key from public.waruna_crm_contacts where phone = imported.phone;
    insert into public.waruna_crm_leads (contact_id, grade, class_type, source)
      values (contact_key, imported.grade, imported.class_type, 'office_import') on conflict do nothing;
    if found then
      inserted := inserted + 1;
    end if;
  end loop;
  insert into public.waruna_crm_imports (performed_by, rows_submitted, leads_added)
    values (auth.uid(), jsonb_array_length(p_rows), inserted);
  return inserted;
end;
$$;

create function public.waruna_crm_record_consent(p_lead uuid, p_decision text, p_evidence text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  contact_key uuid;
begin
  if not private.is_waruna_password_office() then
    raise insufficient_privilege;
  end if;
  select contact_id into contact_key from public.waruna_crm_leads where id = p_lead;
  if contact_key is null then
    return false;
  end if;
  perform 1 from public.waruna_crm_contacts where id = contact_key for update;
  insert into public.waruna_crm_consents (contact_id, recorded_by, decision, evidence, recorded_at)
    values (contact_key, auth.uid(), p_decision, trim(p_evidence), clock_timestamp());
  return true;
end;
$$;

create function public.waruna_crm_registration_candidates(p_lead uuid, p_year integer)
returns bigint language sql stable security invoker set search_path = '' as $$
  select case when l.class_type = 'online' then (
    select count(*) from public.online_class_registrations r
    where r.grade = l.grade and r.guardian_phone = c.phone and r.campaign_year = p_year and r.status <> 'cancelled'
  ) when l.class_type = 'physical' then (
    select count(*) from public.waruna_registrations r where r.grade = l.grade and r.parent_phone = c.phone
  ) else null end
  from public.waruna_crm_leads l join public.waruna_crm_contacts c on c.id = l.contact_id
  where l.id = p_lead and l.grade is not null;
$$;

revoke all on function public.waruna_crm_registration_candidates(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.waruna_crm_registration_candidates(uuid, integer) to authenticated;

create function public.waruna_crm_report(p_from timestamptz, p_until timestamptz, p_today date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with scoped as (
    select * from public.waruna_crm_leads
    where (p_from is null or created_at >= p_from) and (p_until is null or created_at < p_until)
  )
  select jsonb_build_object(
    'unique_contacts', (select count(distinct contact_id) from scoped),
    'new_inquiries', (select count(*) from scoped where status = 'new' and source = 'whatsapp'),
    'registered', (select count(*) from scoped where status = 'registered'),
    'registration_pending', (select count(*) from scoped where status = 'pending'),
    'follow_ups_due', (select count(*) from scoped where follow_up_on <= p_today and status not in
      ('registered','opted_out','archived','declined','invalid')),
    'unread_contacts', (select count(*) from public.waruna_crm_contacts c
      where c.last_inbound_at is not null and (c.last_read_at is null or c.last_read_at < c.last_inbound_at)
      and exists (select from scoped where contact_id = c.id)),
    'classes', (select coalesce(jsonb_agg(to_jsonb(summary)), '[]'::jsonb) from (
      select grade, class_type, count(*) as leads from scoped group by grade, class_type order by grade, class_type
    ) as summary)
  );
$$;

revoke all on function public.waruna_crm_report(timestamptz, timestamptz, date) from public, anon, authenticated, service_role;
grant execute on function public.waruna_crm_report(timestamptz, timestamptz, date) to authenticated;

revoke all on function public.waruna_crm_import_contacts(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.waruna_crm_import_contacts(jsonb) to authenticated;
revoke all on function public.waruna_crm_record_consent(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.waruna_crm_record_consent(uuid, text, text) to authenticated;

revoke all on function public.capture_waruna_whatsapp_messages(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.capture_waruna_whatsapp_messages(jsonb) to service_role;
revoke all on function public.waruna_crm_edit_lead(uuid, smallint, text, text, date, text) from public, anon, authenticated, service_role;
grant execute on function public.waruna_crm_edit_lead(uuid, smallint, text, text, date, text) to authenticated;
revoke all on function public.waruna_crm_add_class_lead(uuid, smallint, text) from public, anon, authenticated, service_role;
grant execute on function public.waruna_crm_add_class_lead(uuid, smallint, text) to authenticated;
revoke all on function public.waruna_crm_mark_read(uuid, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.waruna_crm_mark_read(uuid, timestamptz) to authenticated;

commit;
