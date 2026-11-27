create table public.class_enquiry_leads (
  id uuid primary key default gen_random_uuid(),
  guardian_name text not null check (char_length(guardian_name) between 2 and 100),
  phone text not null check (phone ~ '^\+94[1-9][0-9]{8}$'),
  grade smallint not null check (grade between 6 and 11),
  venue text not null check (venue in ('sipmin', 'west-hill')),
  source text not null check (source in ('website', 'facebook')),
  consented_at timestamptz not null default now(),
  unique (phone, grade, venue)
);

alter table public.class_enquiry_leads enable row level security;
revoke all on table public.class_enquiry_leads from anon, authenticated;
grant insert, select on table public.class_enquiry_leads to service_role;
