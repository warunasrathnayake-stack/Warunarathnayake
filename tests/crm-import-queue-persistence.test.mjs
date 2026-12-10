import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile,readdir,mkdtemp,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import Papa from "papaparse";
import { contactImportRow } from "../lib/crm-contacts.mjs";

const migrations = new URL("../supabase/migrations/",import.meta.url);
const claims = JSON.stringify({sub:"4bbc5536-5fc2-4443-8acb-ba3d59dfd06d",email:"office@example.test"});
const fixtures = [
  ...Array.from({length:80},(_,i) => ["Preview Guardian "+i,(i%2 ? "0770000" : "+94770000")+String(100+i),6+i%6]),
  ...Array.from({length:8},(_,i) => ["Shared guardian","0770000"+String(100+i),6+(i+1)%6]),
  ...Array.from({length:7},(_,i) => ["Repeated guardian","0094770000"+String(100+i),6+i%6]),
  ...Array.from({length:5},() => ["Invalid phone","000",6]),
];
const source = Papa.parse(Papa.unparse(fixtures)).data;

test("100 imported rows, durable queue, consent checks and recovery on a disk-backed database",async () => {
  const dir = await mkdtemp(join(tmpdir(),"waruna-crm-test-"));
  let db = new PGlite(dir);
  const admin = async (role,sql,params=[]) => db.transaction(async (t) => {
    await t.exec("set local role "+role);
    await t.query("select set_config('request.jwt.claims',$1,true)",[claims]);
    return t.query(sql,params);
  });
  const call = async (role,sql,params=[]) => (await admin(role,"select "+sql+" as result",params)).rows[0].result;
  const office = (sql,params) => call("authenticated",sql,params);
  const server = (sql,params) => call("service_role",sql,params);
  let campaign;
  let contact;
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      grant usage on schema auth to anon,authenticated,service_role;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
      $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    `);
    for (const name of (await readdir(migrations)).filter((name) => name.endsWith(".sql")).sort()) {
      await db.exec(await readFile(new URL(name,migrations),"utf8"));
    }
    await db.exec("insert into private.waruna_office_setup(email,token_hash,expires_at,completed_at) values ('office@example.test',''::bytea,now(),now())");
    await db.exec("insert into public.waruna_crm_contacts(phone,display_name) values ('+94770000100','Existing guardian')");
    const distinct = new Map();
    let rejected=0;
    let duplicates=0;
    for (const [name,phone,grade] of source) {
      const { record } = contactImportRow(phone,name,grade,"online");
      if (!record) { rejected++;continue; }
      const key = record.phone+":"+record.grade;
      if (distinct.has(key)) duplicates++;
      else distinct.set(key,record);
    }
    assert.deepEqual({ rows:source.length,uniquePhones:new Set([...distinct.values()].map((row) => row.phone)).size,
      inserted:distinct.size,duplicates,rejected },{ rows:100,uniquePhones:80,inserted:88,duplicates:7,rejected:5 });
    const importPayload = JSON.stringify([...distinct.values()]);
    assert.equal(await office("public.waruna_crm_import_contacts($1)",[importPayload]),88);
    assert.equal(await office("public.waruna_crm_import_contacts($1)",[importPayload]),0);
    assert.equal(await office("(select display_name from public.waruna_crm_contacts where phone='+94770000100')"),"Existing guardian");
    assert.equal(await office("(select count(distinct grade)::int from public.waruna_crm_leads)"),6);
    assert.equal(await office("(select count(*)::int from public.waruna_crm_leads where contact_id=(select id from public.waruna_crm_contacts where phone='+94770000100'))"),2);
    await assert.rejects(call("anon","public.waruna_crm_campaign_preview(6::smallint)"),{ code:"42501" });
    const preview = () => office("public.waruna_crm_campaign_preview(6::smallint)");
    assert.equal((await preview()).count,0);
    const leadIds = (await admin("authenticated","select id,contact_id from public.waruna_crm_leads where grade=6 order by id limit 4")).rows;
    for (const {id} of leadIds) await office("public.waruna_crm_record_consent($1,'opted_in','Synthetic documented opt-in')",[id]);
    await office("public.waruna_crm_flag_test($1,true)",[leadIds[1].id]);
    await office("public.waruna_crm_record_consent($1,'opted_out','Synthetic opted out')",[leadIds[2].id]);
    const eligible = await preview();
    assert.equal(eligible.count,2);
    campaign=randomUUID();
    const approve=(ref,fingerprint,when) => office(
      "public.waruna_crm_approve_campaign($1,6::smallint,'600004','waruna_image','si','600005',$2,$3,'600002',repeat('a',64))",[ref,fingerprint,when],
    );
    assert.equal(await approve(campaign,"f".repeat(32),new Date().toISOString()),-1);
    const scheduled=new Date(Date.now()+3600000).toISOString();
    assert.equal(await approve(campaign,eligible.fingerprint,scheduled),2);
    assert.equal(await approve(campaign,eligible.fingerprint,scheduled),0);
    assert.equal(await server("public.waruna_crm_claim_for_sender('600002')"),null);
    await db.query("update public.waruna_crm_campaigns set scheduled_at=now() where id=$1",[campaign]);
    await db.query("update public.waruna_crm_outbox set next_attempt_at=now() where campaign_id=$1",[campaign]);
    const claim=() => server("public.waruna_crm_claim_for_sender('600002')");
    assert.equal(await server("public.waruna_crm_claim_for_sender('999999')"),null);
    const item = await claim();
    assert.equal(await office("public.waruna_crm_set_campaign_state($1,'paused')",[campaign]),true);
    assert.equal(await server("public.waruna_crm_campaign_before_send($1)",[item.id]),"paused");
    assert.equal(await claim(),null);
    assert.equal(await office("public.waruna_crm_set_campaign_state($1,'approved')",[campaign]),true);
    const retried=await claim();
    assert.equal(await server("public.waruna_crm_campaign_before_send($1)",[retried.id]),"ready");
    assert.equal(await server("public.waruna_crm_defer_message($1,130429,190)",[retried.id]),"deferred");
    assert.deepEqual(await claim(),{ deferred:true });
    await db.exec("delete from private.waruna_crm_whatsapp_cooldown");
    await db.query("update public.waruna_crm_outbox set next_attempt_at=now() where id=$1",[retried.id]);
    const accepted=await claim();
    assert.equal(await server("public.waruna_crm_campaign_before_send($1)",[accepted.id]),"ready");
    await server("public.waruna_crm_finish($1,'accepted','wamid.disk_synthetic',null)",[accepted.id]);
    await server("public.waruna_crm_delivery($1,'[]')",[JSON.stringify([{provider_id:"wamid.disk_synthetic",status:"read"}])]);
    await server("public.waruna_crm_delivery($1,'[]')",[JSON.stringify([{provider_id:"wamid.disk_synthetic",status:"delivered"}])]);
    assert.equal(await office("(select status from public.waruna_crm_outbox where id=$1)",[accepted.id]),"read");
    contact=await office("(select contact_id from public.waruna_crm_outbox where id=$1)",[accepted.id]);
    const phone=await office("(select phone from public.waruna_crm_contacts where id=$1)",[contact]);
    await db.query(`insert into public.online_class_registrations
      (id,grade,student_name,address,school,guardian_name,guardian_phone,guardian_consent)
      values (gen_random_uuid(),6,'Synthetic Online','Synthetic City','Synthetic School','Synthetic Guardian',$1,true)`,[phone]);
    const code=await office("(select registration_code from public.online_class_registrations where guardian_phone=$1)",[phone]);
    const lead=await office("(select id from public.waruna_crm_leads where contact_id=$1 and grade=6)",[contact]);
    assert.equal(await office("public.waruna_crm_link_online($1,$2)",[lead,code]),true);
    assert.equal((await preview()).count,1);
    assert.equal(await office("public.waruna_crm_set_campaign_state($1,'cancelled')",[campaign]),true);
    await db.close();
    db = new PGlite(dir);
    assert.equal(await office("(select count(*)::int from public.waruna_crm_contacts)"),80);
    assert.equal(await office("(select count(*)::int from public.waruna_crm_imports)"),2);
    assert.equal(await office("(select state from public.waruna_crm_campaigns where id=$1)",[campaign]),"cancelled");
    assert.equal(await office("(select status from public.waruna_crm_outbox where id=$1)",[accepted.id]),"read");
    assert.equal(await office("(select count(*)::int from public.waruna_crm_outbox where campaign_id=$1 and status='cancelled')",[campaign]),1);
    assert.ok(await office("(select count(*)::int from public.waruna_crm_activity)")>=10);
  } finally {
    await db.close();
    await rm(dir,{ recursive:true,force:true });
  }
});
