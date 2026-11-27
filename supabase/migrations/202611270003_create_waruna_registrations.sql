create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.waruna_registration_credentials (
  id boolean primary key default true check (id),
  token_hash bytea not null
);

create table public.waruna_registrations (
  id uuid primary key,
  grade smallint not null check (grade between 6 and 11),
  student_name text not null check (char_length(student_name) between 2 and 120),
  address text not null check (char_length(address) between 3 and 240),
  city text not null check (char_length(city) between 2 and 80),
  student_phone text not null check (student_phone ~ '^\+947[0-9]{8}$'),
  parent_phone text not null check (parent_phone ~ '^\+947[0-9]{8}$'),
  source text not null check (source in ('website', 'facebook', 'instagram', 'whatsapp', 'tiktok', 'youtube', 'ad')),
  consented_at timestamptz not null default now()
);

create index waruna_registrations_latest on public.waruna_registrations (consented_at desc, id desc);
alter table public.waruna_registrations enable row level security;
revoke all on table public.waruna_registrations from public, anon, authenticated;
grant select on table public.waruna_registrations to authenticated;
create policy "Only the Waruna office reads registrations" on public.waruna_registrations
  for select to authenticated using (
    (select auth.uid()) is not null
    and (select lower(auth.jwt() ->> 'email')) = 'info.warunasrathnayake@gmail.com'
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
  );

create function public.submit_waruna_registration(
  p_token text, p_id uuid, p_grade smallint, p_student_name text, p_address text,
  p_city text, p_student_phone text, p_parent_phone text, p_source text, p_consent boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from private.waruna_registration_credentials
    where id and token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'))
  ) then
    raise insufficient_privilege;
  end if;
  if p_consent is distinct from true then
    raise invalid_parameter_value;
  end if;

  insert into public.waruna_registrations
    (id, grade, student_name, address, city, student_phone, parent_phone, source)
  values
    (p_id, p_grade, p_student_name, p_address, p_city, p_student_phone, p_parent_phone, p_source)
  on conflict (id) do nothing;

  return p_id;
end;
$$;

revoke all on function public.submit_waruna_registration(text, uuid, smallint, text, text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.submit_waruna_registration(text, uuid, smallint, text, text, text, text, text, text, boolean) to anon;
