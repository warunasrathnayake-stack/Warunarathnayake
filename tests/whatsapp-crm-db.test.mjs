import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const migration = new URL("../supabase/migrations/20261210160000_whatsapp_crm_inbox.sql", import.meta.url);
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    grant usage on schema auth to anon, authenticated, service_role;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
  `);
  for (const name of [
    "202611270003_create_waruna_registrations.sql", "202611270004_create_waruna_office_setup.sql",
    "20261209160033_online_class_registrations.sql", "20261210033000_online_registration_codes.sql",
    "20261210044500_online_payment_status.sql",
  ]) await db.exec(await readFile(new URL(name, migration), "utf8"));
  await db.exec("insert into private.waruna_office_setup(email,token_hash,expires_at,completed_at) values ('office@example.test', ''::bytea, now(), now())");
  await db.exec(await readFile(migration, "utf8"));
  await db.exec(await readFile(new URL("20261210180000_whatsapp_crm_messaging.sql", migration), "utf8"));
  await db.exec(await readFile(new URL("20261210200000_waruna_crm_meta_lead_ads.sql",migration),"utf8"));
  const owner = JSON.stringify({ email: "office@example.test", sub: "9cb171bf-f4d0-41b8-a12d-88322cd99cf3" });
  const other = JSON.stringify({ email: "other@example.test", sub: "5b2e0d95-9463-4d63-ba7f-ef28be8437f2" });

  const messages = [1, 2].map((n) => ({
    provider_id: "wamid.synthetic_" + n, phone: "+94770000000", display_name: "Synthetic Guardian",
    sent_at: "2026-12-10T08:00:0" + n + "Z", kind: "text", body: "Synthetic Data",
  }));
  const capture = async (records) => (await db.query(
    "select public.capture_waruna_whatsapp_messages($1::jsonb) as count", [JSON.stringify(records)],
  )).rows[0].count;

  await db.exec("set role service_role");
  assert.equal(await capture(messages), 2);
  assert.equal(await capture(messages), 0);
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select * from public.waruna_crm_contacts"), { code: "42501" });
  await assert.rejects(capture(messages), { code: "42501" });
  await db.exec("reset role");
  await db.exec(`insert into public.waruna_registrations
    (id,grade,student_name,address,city,student_phone,parent_phone,source)
    values (gen_random_uuid(),8,'Synthetic Student','Synthetic Address','Synthetic City','+94770004000','+94770000000','website')`);
  await db.exec("reset role; set role authenticated");
  await db.query("select set_config('request.jwt.claims', $1, false)", [other]);
  assert.equal((await db.query("select * from public.waruna_crm_messages")).rows.length, 0);
  await assert.rejects(capture(messages), { code: "42501" });
  await assert.rejects(db.query("select public.waruna_crm_mark_read(gen_random_uuid(),now())"), { code: "42501" });
  await db.query("select set_config('request.jwt.claims', $1, false)", [owner]);
  const { rows: [contact] } = await db.query("select * from public.waruna_crm_contacts");
  const { rows: [lead] } = await db.query("select * from public.waruna_crm_leads");
  assert.equal(contact.phone, "+94770000000");
  assert.equal((await db.query("select count(*)::int as count from public.waruna_crm_leads")).rows[0].count, 1);
  await db.query("select public.waruna_crm_edit_lead($1,6::smallint,'online','contacted',null,'Synthetic notes')", [lead.id]);
  const addLead = () => db.query("select public.waruna_crm_add_class_lead($1,8::smallint,'physical') as id", [lead.id]);
  assert.equal((await addLead()).rows[0].id, (await addLead()).rows[0].id);
  assert.deepEqual((await db.query("select grade,class_type,status from public.waruna_crm_leads order by grade")).rows, [
    { grade: 6, class_type: "online", status: "contacted" }, { grade: 8, class_type: "physical", status: "new" },
  ]);
  await db.query("select public.waruna_crm_mark_read($1,$2)", [contact.id, messages[0].sent_at]);
  const { rows: [unread] } = await db.query("select last_read_at < last_inbound_at as unread from public.waruna_crm_contacts");
  assert.equal(unread.unread, true);
  const entries = [
    { phone: "+94770000000", display_name: "Overwrite should be ignored", grade: 6, class_type: "online" },
    { phone: "+94770000000", display_name: null, grade: 10, class_type: "general" },
    { phone: "+94770000099", display_name: "Synthetic Imported Guardian", grade: 11, class_type: "physical" },
  ];
  const importRows = async () => (await db.query(
    "select public.waruna_crm_import_contacts($1::jsonb) as count", [JSON.stringify(entries)],
  )).rows[0].count;
  assert.equal(await importRows(), 2);
  assert.equal(await importRows(), 0);
  const { rows: [classified] } = await db.query("select status, remarks from public.waruna_crm_leads where id = $1", [lead.id]);
  assert.equal(classified.status, "contacted");
  assert.equal(classified.remarks, "Synthetic notes");
  assert.equal((await db.query("select count(*)::int as count from public.waruna_crm_consents")).rows[0].count, 0);
  await db.query("select public.waruna_crm_record_consent($1,'opted_in','Synthetic consent evidence')", [lead.id]);
  await db.query("select public.waruna_crm_record_consent($1,'opted_out','Synthetic opt-out evidence')", [lead.id]);
  assert.equal((await db.query("select decision from public.waruna_crm_consents order by recorded_at desc limit 1")).rows[0].decision, "opted_out");
  const candidate = (id) => db.query("select public.waruna_crm_registration_candidates($1,2027)::int as count", [id]);
  assert.equal((await candidate(lead.id)).rows[0].count, 0);
  const physical = (await db.query("select id from public.waruna_crm_leads where grade=8")).rows[0];
  assert.equal((await candidate(physical.id)).rows[0].count, 1);
  const report = (await db.query("select public.waruna_crm_report(null,null,current_date) as result")).rows[0].result;
  assert.equal(report.unique_contacts, 2);
  assert.equal(report.classes.length, 4);
  assert.equal(report.unread_contacts, 1);
  await db.exec("reset role; set role service_role");
  await assert.rejects(capture([{ ...messages[0], provider_id: "wamid.synthetic_3" }, { ...messages[0], phone: "invalid", provider_id: "wamid.synthetic_bad" }]), { code: "23514" });
  await db.exec("reset role");
  assert.equal((await db.query("select count(*)::int as count from public.waruna_crm_messages")).rows[0].count, 2);
  await db.exec("set role authenticated");
  const queueId = "1d8e34db-10e6-425a-82e2-c0d89017bf1a";
  const campaignId = "32943abc-71fc-47d4-a343-de6bce6c6dc5";
  const scalar = async (sql, values) => (await db.query("select " + sql + " as value", values)).rows[0].value;
  const queue = () => scalar("public.waruna_crm_enqueue($1,$2,'template','{\"name\":\"academy_registration\",\"language\":\"si\"}')", [queueId,lead.id]);
  assert.equal(await queue(), false);
  await db.query("select public.waruna_crm_record_consent($1,'opted_in','Synthetic consent evidence')", [lead.id]);
  assert.equal(await scalar("public.waruna_crm_campaign_count(6::smallint)"), 1);
  await db.query("select public.waruna_crm_flag_test($1,true)", [lead.id]);
  assert.equal(await scalar("public.waruna_crm_campaign_count(6::smallint)"), 0);
  await db.query("select public.waruna_crm_flag_test($1,false)", [lead.id]);
  assert.equal(await queue(), true);
  assert.equal(await queue(), true);
  assert.equal(await scalar("(select count(*)::int from public.waruna_crm_outbox)"), 1);
  assert.equal(await scalar("public.waruna_crm_enqueue_campaign($1,6::smallint,'academy_registration','si',1)", [campaignId]), 1);
  assert.equal(await scalar("public.waruna_crm_enqueue_campaign($1,6::smallint,'academy_registration','si',1)", [campaignId]), 0);
  await assert.rejects(scalar("public.waruna_crm_claim($1)", [queueId]), { code:"42501" });
  await db.exec("reset role; set role service_role");
  assert.equal((await scalar("public.waruna_crm_claim($1)",[queueId])).id,queueId);
  assert.equal(await scalar("public.waruna_crm_claim($1)",[queueId]), null);
  await db.query("select public.waruna_crm_delivery($1,'[]')", [JSON.stringify([{ id:queueId,provider_id:"wamid.queue",status:"read" }])]);
  await db.query("select public.waruna_crm_finish($1,'accepted','wamid.queue',null)", [queueId]);
  await db.query("select public.waruna_crm_delivery($1,'[]')", [JSON.stringify([{ provider_id:"wamid.queue",status:"delivered" }])]);
  await db.exec("reset role; set role authenticated");
  assert.equal(await scalar("(select status from public.waruna_crm_outbox where id=$1)",[queueId]),"read");
  await db.query("select public.waruna_crm_record_consent($1,'opted_out','Synthetic opt-out evidence')", [lead.id]);
  await db.exec("reset role; set role service_role");
  assert.deepEqual(await scalar("public.waruna_crm_claim()"),{ cancelled:true });
  await db.exec("reset role");
  await db.exec(`insert into public.online_class_registrations
    (id,grade,student_name,address,school,guardian_name,guardian_phone,guardian_consent,registration_code)
    values (gen_random_uuid(),6,'Synthetic Online','Synthetic City','Synthetic School','Synthetic Guardian','+94770000000',true,'SOCR501')`);
  await db.exec("set role authenticated");
  const code = await scalar("(select registration_code from public.online_class_registrations where guardian_phone='+94770000000')");
  assert.match(code,/^SOCR/);
  assert.equal(await scalar("public.waruna_crm_link_online($1,$2)", [physical.id,code]),false);
  assert.equal(await scalar("public.waruna_crm_link_online($1,$2)", [lead.id,code]),true);
  assert.equal(await scalar("(select status from public.waruna_crm_leads where id=$1)",[lead.id]),"registered");
  await db.exec("reset role");
  const metaEvent = { provider_id:"700001",page_id:"700002",form_id:"700003" };
  const later = { ...metaEvent,provider_id:"700004" };
  const ingest = (events) => scalar("public.waruna_crm_ingest_meta_events($1)",[JSON.stringify(events)]);
  await db.exec("set role service_role");
  await ingest([metaEvent,metaEvent,later]);
  await ingest([metaEvent]);
  const first = await scalar("public.waruna_crm_claim_meta_lead(array['700001'])");
  assert.equal(first.attempts,1);
  assert.equal(await scalar("public.waruna_crm_claim_meta_lead(array['700001'])"),null);
  const metaDetails = { phone:contact.phone,grade:6,class_type:"online",display_name:"Imported name must not overwrite",platform:"ig" };
  await scalar("public.waruna_crm_finish_meta_lead($1,1,'captured',$2,null)",[metaEvent.provider_id,JSON.stringify(metaDetails)]);
  const next = await scalar("public.waruna_crm_claim_meta_lead(array['700004'])");
  await scalar("public.waruna_crm_finish_meta_lead($1,1,'retry',null,4)",[next.provider_id]);
  assert.equal(await scalar("public.waruna_crm_claim_meta_lead(array['700004'])"),null);
  await scalar("public.waruna_crm_record_review_signal($1,2)",["a".repeat(64)]);
  await scalar("public.waruna_crm_record_review_signal($1,2)",["a".repeat(64)]);
  await db.exec("reset role; set role authenticated");
  assert.equal(await scalar("(select count(*)::int from public.waruna_crm_meta_lead_events)"),2);
  assert.equal(await scalar("(select count(*)::int from public.waruna_crm_leads where contact_id=$1 and grade=6)",[contact.id]),1);
  assert.equal(await scalar("(select contact_id from public.waruna_crm_meta_lead_events where provider_id=$1)",[metaEvent.provider_id]),contact.id);
  assert.equal(await scalar("(select display_name from public.waruna_crm_contacts where id=$1)",[contact.id]),"Synthetic Guardian");
  assert.equal(await scalar("(select count(*)::int from public.waruna_crm_review_signals)"),1);
  assert.equal(await scalar("public.waruna_crm_ack_review($1)",["a".repeat(64)]),true);
  await assert.rejects(ingest([metaEvent]),{ code:"42501" });
  await db.exec("reset role");
  const backup = await db.dumpDataDir("none");
  const restored = new PGlite({ loadDataDir: backup });
  try {
    assert.equal((await restored.query("select count(*)::int as count from public.online_class_registrations")).rows[0].count,1);
    assert.equal((await restored.query("select count(*)::int as count from public.waruna_registrations")).rows[0].count,1);
    assert.equal((await restored.query("select count(*)::int as count from public.waruna_crm_outbox")).rows[0].count,2);
    await restored.exec("set role anon");
    await assert.rejects(restored.query("select * from public.waruna_crm_outbox"),{ code:"42501" });
  } finally {
    await restored.close();
  }
  console.log("CRM SQL passed: migration, event replay, role isolation, classification, shared households, unread race, atomic rollback, import skips, consent history and report");
} finally {
  await db.close();
}
