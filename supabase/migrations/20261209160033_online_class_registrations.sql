begin;

create table public.online_class_registrations (
  id uuid primary key,
  campaign_year smallint not null default 2027 check (campaign_year = 2027),
  grade smallint not null check (grade between 6 and 11),
  class_group smallint,
  student_name text not null check (char_length(student_name) between 2 and 120),
  student_phone text check (student_phone ~ '^\+94[1-9][0-9]{8}$'),
  address text not null check (char_length(address) between 2 and 100),
  school text not null check (char_length(school) between 2 and 160),
  guardian_name text not null check (char_length(guardian_name) between 2 and 120),
  guardian_phone text not null check (guardian_phone ~ '^\+947[0-9]{8}$'),
  secondary_phone text check (secondary_phone ~ '^\+94[1-9][0-9]{8}$'),
  guardian_consent boolean not null check (guardian_consent),
  consented_at timestamptz not null default now(),
  status text not null default 'received' check (status in ('received','contacted','confirmed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((grade between 6 and 9 and class_group is null)
    or (grade in (10,11) and class_group is not null and class_group in (1,2)))
);

create unique index online_class_registration_identity
  on public.online_class_registrations
  (campaign_year, grade, coalesce(class_group, 0), lower(student_name), guardian_phone);
create index online_class_registration_latest
  on public.online_class_registrations (campaign_year, created_at desc, id desc);

create table public.online_class_invites (
  grade smallint primary key check (grade between 6 and 11),
  invite_url text not null check (invite_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{20,32}$')
);

create schema online_registration_private;
revoke all on schema online_registration_private from public, anon, authenticated;
create table online_registration_private.online_registration_credentials (
  singleton boolean primary key default true check (singleton),
  token_hash bytea not null check (octet_length(token_hash) = 32)
);
alter table online_registration_private.online_registration_credentials enable row level security;
revoke all on online_registration_private.online_registration_credentials from public, anon, authenticated, service_role;

create table online_registration_private.online_registration_rate_buckets (
  scope text not null check (scope in ('ip', 'guardian')),
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  bucket timestamptz not null,
  attempts integer not null default 1 check (attempts > 0),
  primary key (scope, fingerprint, bucket)
);
create index online_rate_expiry on online_registration_private.online_registration_rate_buckets (bucket);

alter table public.online_class_registrations enable row level security;
alter table public.online_class_invites enable row level security;
alter table online_registration_private.online_registration_rate_buckets enable row level security;
revoke all on public.online_class_registrations, public.online_class_invites from public, anon, authenticated, service_role;
revoke all on online_registration_private.online_registration_rate_buckets from public, anon, authenticated, service_role;
grant select on public.online_class_registrations to authenticated;
grant update (status) on public.online_class_registrations to authenticated;
grant select, insert, update on public.online_class_invites to authenticated;

-- Match both office identities already used by the physical registration policies.
create policy "Office reads online registrations" on public.online_class_registrations
  for select to authenticated using (
    (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and ((select lower(auth.jwt() ->> 'email')) = 'info.warunasrathnayake@gmail.com'
         or (select private.is_waruna_password_office()))
  );
create policy "Office updates online registration status" on public.online_class_registrations
  for update to authenticated using (
    (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and ((select lower(auth.jwt() ->> 'email')) = 'info.warunasrathnayake@gmail.com'
         or (select private.is_waruna_password_office()))
  )
  with check (
    (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and ((select lower(auth.jwt() ->> 'email')) = 'info.warunasrathnayake@gmail.com'
         or (select private.is_waruna_password_office()))
  );
create policy "Office reads online invites" on public.online_class_invites
  for select to authenticated using (
    (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and ((select lower(auth.jwt() ->> 'email')) = 'info.warunasrathnayake@gmail.com'
         or (select private.is_waruna_password_office()))
  );
create policy "Office inserts online invites" on public.online_class_invites
  for insert to authenticated with check (
    (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and ((select lower(auth.jwt() ->> 'email')) = 'info.warunasrathnayake@gmail.com'
         or (select private.is_waruna_password_office()))
  );
create policy "Office updates online invites" on public.online_class_invites
  for update to authenticated using (
    (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and ((select lower(auth.jwt() ->> 'email')) = 'info.warunasrathnayake@gmail.com'
         or (select private.is_waruna_password_office()))
  )
  with check (
    (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and ((select lower(auth.jwt() ->> 'email')) = 'info.warunasrathnayake@gmail.com'
         or (select private.is_waruna_password_office()))
  );

create function private.stamp_online_registration_update() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
revoke all on function private.stamp_online_registration_update() from public, anon, authenticated;
create trigger stamp_online_registration_update before update on public.online_class_registrations
  for each row execute function private.stamp_online_registration_update();

create function public.online_class_counts() returns table (grade smallint, class_group smallint, count bigint)
language sql stable security invoker set search_path = '' as $$
  select r.grade, r.class_group, count(*)
  from public.online_class_registrations r where r.campaign_year = 2027 group by r.grade, r.class_group;
$$;
revoke all on function public.online_class_counts() from public, anon, authenticated;
grant execute on function public.online_class_counts() to authenticated;

create function online_registration_private.store_registration(
  p_id uuid, p_grade smallint, p_group smallint, p_student_name text, p_student_phone text,
  p_address text, p_school text, p_guardian_name text, p_guardian_phone text, p_secondary_phone text,
  p_consent boolean, p_guardian_key text, p_ip_key text
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  previous public.online_class_registrations%rowtype;
  counter integer;
  inserted uuid;
  hour_bucket timestamptz := pg_catalog.date_bin(interval '1 hour', pg_catalog.now(), '2000-01-01 00:00:00+00'::timestamptz);
begin
  if p_consent is distinct from true then raise invalid_parameter_value; end if;

  -- Serialize matching retry IDs so a lost response can safely be retried.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text, 0));
  select * into previous from public.online_class_registrations where id = p_id;
  if found then
    if row(previous.grade, previous.class_group, previous.student_name, previous.student_phone,
           previous.address, previous.school, previous.guardian_name, previous.guardian_phone, previous.secondary_phone)
       is not distinct from
       row(p_grade, p_group, p_student_name, p_student_phone, p_address, p_school, p_guardian_name,
           p_guardian_phone, p_secondary_phone) then
      return 'accepted';
    end if;
    return 'duplicate';
  end if;

  delete from online_registration_private.online_registration_rate_buckets where bucket < hour_bucket - interval '2 days';
  if p_ip_key is not null then
    insert into online_registration_private.online_registration_rate_buckets as bucket (scope, fingerprint, bucket)
    values ('ip', p_ip_key, hour_bucket)
    on conflict (scope, fingerprint, bucket) do update set attempts = least(bucket.attempts + 1, 41)
    returning attempts into counter;
    if counter > 40 then return 'limited'; end if;
  end if;

  insert into online_registration_private.online_registration_rate_buckets as bucket (scope, fingerprint, bucket)
  values ('guardian', p_guardian_key, hour_bucket)
  on conflict (scope, fingerprint, bucket) do update set attempts = least(bucket.attempts + 1, 11)
  returning attempts into counter;
  if counter > 10 then return 'limited'; end if;

  insert into public.online_class_registrations
    (id, grade, class_group, student_name, student_phone, address, school,
     guardian_name, guardian_phone, secondary_phone, guardian_consent)
  values (p_id, p_grade, p_group, p_student_name, p_student_phone, p_address, p_school,
     p_guardian_name, p_guardian_phone, p_secondary_phone, p_consent)
  on conflict do nothing returning id into inserted;
  if inserted is null then return 'duplicate'; end if;
  return 'accepted';
end;
$$;
revoke all on function online_registration_private.store_registration(uuid, smallint, smallint, text, text, text, text, text, text, text, boolean, text, text) from public, anon, authenticated, service_role;

-- This is the only public entry point. A dedicated high-entropy deployment token
-- authorizes one enrollment operation. It cannot query records or return invites alone.
create function public.submit_online_class_registration(
  p_token text, p_default_invite text,
  p_id uuid, p_grade smallint, p_group smallint, p_student_name text, p_student_phone text,
  p_address text, p_school text, p_guardian_name text, p_guardian_phone text, p_secondary_phone text,
  p_consent boolean, p_guardian_key text, p_ip_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  invite text;
  outcome text;
begin
  if p_token is null or char_length(p_token) <> 96 or not exists (
    select 1 from online_registration_private.online_registration_credentials
    where singleton and token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'))
  ) then
    raise insufficient_privilege;
  end if;

  select invite_url into invite from public.online_class_invites where grade = p_grade;
  invite := coalesce(invite, p_default_invite);
  if invite is null or invite !~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{20,32}$' then
    return pg_catalog.jsonb_build_object('state', 'unavailable');
  end if;

  outcome := online_registration_private.store_registration(
    p_id, p_grade, p_group, p_student_name, p_student_phone, p_address, p_school,
    p_guardian_name, p_guardian_phone, p_secondary_phone, p_consent, p_guardian_key, p_ip_key
  );
  if outcome = 'accepted' then
    return pg_catalog.jsonb_build_object('state', outcome, 'invite', invite);
  end if;
  return pg_catalog.jsonb_build_object('state', outcome);
end;
$$;
revoke all on function public.submit_online_class_registration(text, text, uuid, smallint, smallint, text, text, text, text, text, text, text, boolean, text, text) from public, anon, authenticated, service_role;
grant execute on function public.submit_online_class_registration(text, text, uuid, smallint, smallint, text, text, text, text, text, text, text, boolean, text, text) to anon;

commit;
