create table private.waruna_office_setup (
  id boolean primary key default true check (id),
  email text not null check (email = lower(email)),
  token_hash bytea not null,
  expires_at timestamptz not null,
  claim_id uuid,
  claimed_at timestamptz,
  completed_at timestamptz
);

create function private.is_waruna_password_office() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and (auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and exists (
      select 1 from private.waruna_office_setup
      where id and completed_at is not null and email = lower(auth.jwt() ->> 'email')
    );
$$;

revoke all on function private.is_waruna_password_office() from public, anon, authenticated;
grant execute on function private.is_waruna_password_office() to authenticated;
create policy "Password office account reads registrations"
  on public.waruna_registrations for select to authenticated
  using ((select private.is_waruna_password_office()));

create function public.claim_waruna_office_setup(p_token text, p_claim uuid) returns text
language sql security definer set search_path = '' as $$
  update private.waruna_office_setup
  set claim_id = p_claim, claimed_at = pg_catalog.now()
  where id and completed_at is null and expires_at > pg_catalog.now()
    and (claim_id is null or claimed_at < pg_catalog.now() - interval '2 minutes')
    and token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'))
  returning email;
$$;

create function public.finish_waruna_office_setup(p_claim uuid, p_success boolean) returns boolean
language sql security definer set search_path = '' as $$
  with finished as (
    update private.waruna_office_setup
    set claim_id = null, claimed_at = null,
        completed_at = case when p_success then pg_catalog.now() else null end
    where id and claim_id = p_claim and completed_at is null
    returning id
  )
  select exists(select 1 from finished);
$$;

revoke all on function public.claim_waruna_office_setup(text, uuid) from public, anon, authenticated;
revoke all on function public.finish_waruna_office_setup(uuid, boolean) from public, anon, authenticated;
grant execute on function public.claim_waruna_office_setup(text, uuid) to service_role;
grant execute on function public.finish_waruna_office_setup(uuid, boolean) to service_role;
