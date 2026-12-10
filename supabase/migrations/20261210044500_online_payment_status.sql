begin;

alter table public.online_class_registrations
  add column payment_status text not null default 'not_recorded'
  check (payment_status in ('not_recorded', 'unpaid', 'paid', 'waived'));

grant update (payment_status) on public.online_class_registrations to authenticated;

commit;
