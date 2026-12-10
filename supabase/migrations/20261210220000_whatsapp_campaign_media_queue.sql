begin;

alter table public.waruna_crm_campaigns
  add column scheduled_at timestamptz not null default now(),
  add column state text not null default 'approved' check (state in ('approved','paused','cancelled')),
  add column template_id text check (template_id ~ '^[0-9]{5,30}$');
alter table public.waruna_crm_outbox
  add column attempts integer not null default 0,
  add column next_attempt_at timestamptz not null default now();
create index waruna_crm_queue_due on public.waruna_crm_outbox (next_attempt_at,created_at,id) where status='queued';
create index waruna_crm_campaign_queue on public.waruna_crm_outbox(campaign_id,status);

create table private.waruna_crm_whatsapp_cooldown (
  singleton boolean primary key default true check (singleton),
  ready_at timestamptz not null
);

create table public.waruna_crm_activity (
  id bigint generated always as identity primary key,
  topic text not null,
  entity_id text not null,
  old_state text,
  new_state text not null,
  actor uuid,
  occurred_at timestamptz not null default clock_timestamp()
);
alter table public.waruna_crm_activity enable row level security;
revoke all on public.waruna_crm_activity from public,anon,authenticated,service_role;
grant select on public.waruna_crm_activity to authenticated;
create policy crm_office_read on public.waruna_crm_activity for select to authenticated
  using ((select private.is_waruna_password_office()));

create function private.waruna_crm_record_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare before_state text;
declare after_state text;
begin
  if tg_table_name='waruna_crm_campaigns' then
    after_state := new.state;
    if tg_op='UPDATE' then before_state := old.state; end if;
  else
    after_state := new.status;
    if tg_op='UPDATE' then before_state := old.status; end if;
  end if;
  if after_state is distinct from before_state then
    insert into public.waruna_crm_activity(topic,entity_id,old_state,new_state,actor)
      values(tg_table_name,new.id::text,before_state,after_state,auth.uid());
  end if;
  return new;
end;
$$;
revoke all on function private.waruna_crm_record_activity() from public,anon,authenticated,service_role;
create trigger waruna_crm_campaign_activity after insert or update of state on public.waruna_crm_campaigns
  for each row execute function private.waruna_crm_record_activity();
create trigger waruna_crm_queue_activity after insert or update of status on public.waruna_crm_outbox
  for each row execute function private.waruna_crm_record_activity();

create function public.waruna_crm_campaign_preview(p_grade smallint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  return (select jsonb_build_object('count',count(*),'fingerprint',md5(coalesce(string_agg(id::text,',' order by id),'')))
    from private.waruna_crm_campaign_recipients(p_grade) as id);
end;
$$;

create function public.waruna_crm_approve_campaign(
  p_id uuid,p_grade smallint,p_template_id text,p_name text,p_language text,
  p_media_id text,p_fingerprint text,p_scheduled_at timestamptz,p_phone_id text,p_template_digest text
)
returns integer language plpgsql security definer set search_path='' as $$
declare recipients uuid[];
declare body jsonb;
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  if p_template_digest is null or p_template_digest !~ '^[a-f0-9]{64}$' or p_phone_id is null or p_phone_id !~ '^[0-9]{5,30}$' or p_template_id is null or p_template_id !~ '^[0-9]{5,30}$' or p_name !~ '^[a-z0-9_]{1,128}$'
    or p_language !~ '^[a-zA-Z_]{2,16}$' or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{32}$'
    or p_scheduled_at is null or p_scheduled_at > now()+interval '7 days'
    or p_scheduled_at < now()-interval '5 minutes' or (p_media_id is not null and p_media_id !~ '^[0-9]{5,30}$') then return -1; end if;
  select array_agg(id order by id) into recipients from private.waruna_crm_campaign_recipients(p_grade) as id;
  if coalesce(cardinality(recipients),0) not between 1 and 300
    or md5(array_to_string(recipients,',')) is distinct from p_fingerprint then return -1; end if;
  insert into public.waruna_crm_campaigns(id,grade,template_name,language,created_by,scheduled_at,template_id)
    values(p_id,p_grade,p_name,p_language,auth.uid(),p_scheduled_at,p_template_id) on conflict(id) do nothing;
  if not found then return 0; end if;
  body:=jsonb_strip_nulls(jsonb_build_object('name',p_name,'language',p_language,'template_id',p_template_id,'template_digest',p_template_digest,'image_id',p_media_id,'sender_phone_id',p_phone_id));
  insert into public.waruna_crm_outbox(id,contact_id,campaign_id,kind,payload,created_by,next_attempt_at)
    select gen_random_uuid(),id,p_id,'template',body,auth.uid(),p_scheduled_at from unnest(recipients) as id;
  return cardinality(recipients);
end;
$$;

create function public.waruna_crm_set_campaign_state(p_id uuid,p_state text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  if p_state not in ('approved','paused','cancelled') then return false; end if;
  update public.waruna_crm_campaigns set state=p_state where id=p_id and state<>'cancelled';
  if not found then return false; end if;
  if p_state='cancelled' then
    update public.waruna_crm_outbox set status='cancelled',updated_at=now() where campaign_id=p_id and status='queued';
  end if;
  return true;
end;
$$;

create or replace function public.waruna_crm_cancel_campaign(p_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare cancelled integer;
begin
  if private.is_waruna_password_office() is not true then raise insufficient_privilege; end if;
  select count(*)::integer into cancelled from public.waruna_crm_outbox where campaign_id=p_id and status='queued';
  if not public.waruna_crm_set_campaign_state(p_id,'cancelled') then return 0; end if;
  return cancelled;
end;
$$;

create function public.waruna_crm_claim_for_sender(p_phone_id text,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item public.waruna_crm_outbox;
declare recipient text;
declare class_grade smallint;
begin
  update public.waruna_crm_outbox set status='uncertain',updated_at=now()
    where status='sending' and updated_at<now()-interval '5 minutes';
  if exists (select from private.waruna_crm_whatsapp_cooldown where ready_at>now()) then
    return jsonb_build_object('deferred',true);
  end if;
  select q.* into item from public.waruna_crm_outbox q left join public.waruna_crm_campaigns c on c.id=q.campaign_id
    where q.status='queued' and q.payload->>'sender_phone_id'=p_phone_id and q.next_attempt_at<=now() and (p_id is null or q.id=p_id)
      and (q.campaign_id is null or (c.state='approved' and c.scheduled_at<=now()))
    order by q.next_attempt_at,q.created_at,q.id limit 1 for update of q skip locked;
  if not found then return null; end if;
  select phone into recipient from public.waruna_crm_contacts where id=item.contact_id;
  if item.campaign_id is not null then
    select grade into class_grade from public.waruna_crm_campaigns where id=item.campaign_id;
  end if;
  if not private.waruna_crm_contact_can_message(item.contact_id,item.kind)
    or (class_grade is not null and not exists (select from private.waruna_crm_campaign_recipients(class_grade) as id where id=item.contact_id)) then
    update public.waruna_crm_outbox set status='cancelled',updated_at=now() where id=item.id;
    return jsonb_build_object('cancelled',true);
  end if;
  update public.waruna_crm_outbox set status='sending',attempts=attempts+1,updated_at=now() where id=item.id;
  return jsonb_build_object('id',item.id,'phone',recipient,'kind',item.kind,'payload',item.payload,'campaign',item.campaign_id is not null);
end;
$$;

create function public.waruna_crm_campaign_before_send(p_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare campaign_key uuid;
declare campaign_state text;
declare item public.waruna_crm_outbox;
begin
  select campaign_id into campaign_key from public.waruna_crm_outbox where id=p_id;
  if campaign_key is null then return 'cancelled'; end if;
  -- Staff pause/cancel uses the same lock order as this final dispatch check.
  select state into campaign_state from public.waruna_crm_campaigns where id=campaign_key for update;
  select * into item from public.waruna_crm_outbox where id=p_id for update;
  if item.status is distinct from 'sending' then return 'cancelled'; end if;
  if campaign_state='paused' then
    update public.waruna_crm_outbox set status='queued',attempts=greatest(0,attempts-1),updated_at=now() where id=p_id;
    return 'paused';
  end if;
  if campaign_state<>'approved' or not private.waruna_crm_contact_can_message(item.contact_id,'template')
    or not exists (select from private.waruna_crm_campaign_recipients(
      (select grade from public.waruna_crm_campaigns where id=campaign_key)) as id where id=item.contact_id) then
    update public.waruna_crm_outbox set status='cancelled',updated_at=now() where id=p_id;
    return 'cancelled';
  end if;
  return 'ready';
end;
$$;

create function public.waruna_crm_defer_message(p_id uuid,p_code integer,p_retry_seconds integer)
returns text language plpgsql security definer set search_path='' as $$
declare item public.waruna_crm_outbox;
declare delay_seconds integer;
declare next_state text;
begin
  select * into item from public.waruna_crm_outbox where id=p_id and status='sending' for update;
  if not found then return 'unchanged'; end if;
  delay_seconds:=greatest(60*(1<<least(item.attempts,6)),least(coalesce(p_retry_seconds,0),86400));
  insert into private.waruna_crm_whatsapp_cooldown(singleton,ready_at)
    values(true,now()+make_interval(secs=>delay_seconds))
    on conflict(singleton) do update set ready_at=greatest(private.waruna_crm_whatsapp_cooldown.ready_at,excluded.ready_at);
  next_state:=case when item.attempts>=4 then 'failed' else 'queued' end;
  update public.waruna_crm_outbox set status=next_state,updated_at=now(),result_code=p_code,
    next_attempt_at=now()+make_interval(secs=>delay_seconds) where id=p_id;
  return case when next_state='queued' then 'deferred' else next_state end;
end;
$$;

create function public.waruna_crm_campaign_delivery(p_campaign_ids uuid[])
returns table(campaign_id uuid,status text,total bigint,last_provider_code integer)
language sql stable security invoker set search_path='' as $$
  select q.campaign_id,q.status,count(*),
    (array_agg(q.result_code order by q.updated_at desc,q.id desc) filter (where q.result_code is not null))[1]
    from public.waruna_crm_outbox q where q.campaign_id=any(p_campaign_ids)
    group by q.campaign_id,q.status
$$;

revoke all on function public.waruna_crm_campaign_delivery(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.waruna_crm_campaign_delivery(uuid[]) to authenticated;

revoke execute on function public.waruna_crm_enqueue_campaign(uuid,smallint,text,text,integer) from public,anon,authenticated,service_role;
revoke all on function public.waruna_crm_campaign_preview(smallint),
  public.waruna_crm_approve_campaign(uuid,smallint,text,text,text,text,text,timestamptz,text,text),
  public.waruna_crm_set_campaign_state(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.waruna_crm_campaign_preview(smallint),
  public.waruna_crm_approve_campaign(uuid,smallint,text,text,text,text,text,timestamptz,text,text),
  public.waruna_crm_set_campaign_state(uuid,text) to authenticated;
revoke execute on function public.waruna_crm_claim(uuid) from public,anon,authenticated,service_role;
revoke all on function public.waruna_crm_claim_for_sender(text,uuid),public.waruna_crm_campaign_before_send(uuid),public.waruna_crm_defer_message(uuid,integer,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.waruna_crm_claim_for_sender(text,uuid),public.waruna_crm_campaign_before_send(uuid),public.waruna_crm_defer_message(uuid,integer,integer) to service_role;

commit;
