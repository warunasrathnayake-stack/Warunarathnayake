begin;

alter table public.online_class_registrations
  add column registration_code text unique
  check (registration_code <> 'SOCR100' and registration_code ~ '^SOCR[1-9][0-9]{2,}$');

-- Earlier registrations keep their UUID and timestamps. The transaction holds the table lock.
alter table public.online_class_registrations disable trigger stamp_online_registration_update;
with ranked as (
  select id, 100 + row_number() over (order by created_at, id) as registration_number
  from public.online_class_registrations
)
update public.online_class_registrations r
  set registration_code = 'SOCR' || ranked.registration_number::text
  from ranked where r.id = ranked.id;
alter table public.online_class_registrations enable trigger stamp_online_registration_update;

create table online_registration_private.registration_code_counter (
  singleton boolean primary key default true check (singleton),
  last_number bigint not null check (last_number >= 100)
);
alter table online_registration_private.registration_code_counter enable row level security;
revoke all on online_registration_private.registration_code_counter from public, anon, authenticated, service_role;
insert into online_registration_private.registration_code_counter (last_number)
  select 100 + count(*) from public.online_class_registrations;

-- Only inserted rows allocate a code. A rejected duplicate or rollback consumes nothing.
create function online_registration_private.assign_registration_code()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  allocated_number bigint;
begin
  update online_registration_private.registration_code_counter
  set last_number = last_number + 1 where singleton returning last_number into strict allocated_number;
  update public.online_class_registrations
  set registration_code = 'SOCR' || allocated_number::text where id = new.id;
  return null;
end;
$$;
revoke all on function online_registration_private.assign_registration_code() from public, anon, authenticated, service_role;
create trigger assign_online_registration_code
  after insert on public.online_class_registrations
  for each row execute function online_registration_private.assign_registration_code();

create or replace function public.submit_online_class_registration(
  p_token text, p_default_invite text,
  p_id uuid, p_grade smallint, p_group smallint, p_student_name text, p_student_phone text,
  p_address text, p_school text, p_guardian_name text, p_guardian_phone text, p_secondary_phone text,
  p_consent boolean, p_guardian_key text, p_ip_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  registration_code text;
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
    select r.registration_code into strict registration_code
      from public.online_class_registrations r where r.id = p_id;
    return pg_catalog.jsonb_build_object('state', outcome, 'invite', invite, 'registration_code', registration_code);
  end if;
  return pg_catalog.jsonb_build_object('state', outcome);
end;
$$;

commit;
