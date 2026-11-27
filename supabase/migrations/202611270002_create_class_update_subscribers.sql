create table public.class_update_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  consented_at timestamptz not null default now()
);

alter table public.class_update_subscribers enable row level security;
revoke all on table public.class_update_subscribers from anon, authenticated;
grant insert, select on table public.class_update_subscribers to service_role;
