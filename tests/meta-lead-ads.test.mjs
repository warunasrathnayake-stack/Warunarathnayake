import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { authorizedLeadEvents,extractLead,metaLeadConfig,metaLeadDiagnostics,processMetaLead } from "../lib/meta-lead-ads.mjs";
import { readSignedEvent } from "../lib/signed-meta-webhook.mjs";
import { deliveryEvents,inboundMessages } from "../lib/whatsapp-crm.mjs";
import { cloudConfig,dispatchOne } from "../lib/whatsapp-cloud.mjs";

const env = {
  VERCEL_ENV:"preview",WHATSAPP_CRM_ENABLED:"true",SUPABASE_URL:"https://fixture.example",
  WHATSAPP_PREVIEW_DATABASE_HOST:"fixture.example",META_LEAD_ADS_ENABLED:"true",META_LEAD_ADS_PAGE_ID:"700010",
  META_LEAD_ADS_APP_ID:"700011",META_LEAD_ADS_APP_SECRET:"fixture-app-secret",META_LEAD_ADS_VERIFY_TOKEN:"fixture-challenge",
  META_LEAD_ADS_PAGE_ACCESS_TOKEN:"fixture-page-token",
  META_LEAD_ADS_FORMS:JSON.stringify({ "700012":{ phone:"phone_number",name:"full_name",gradeField:"grade",classType:"online" } }),
};
const config = metaLeadConfig(env);
const event = { provider_id:"700013",page_id:"700010",form_id:"700012",attempts:1 };
const payload = { object:"page",entry:[{ id:event.page_id,changes:[
  { field:"leadgen",value:{ leadgen_id:event.provider_id,page_id:event.page_id,form_id:event.form_id } },
  { field:"leadgen",value:{ leadgen_id:"800010",page_id:event.page_id,form_id:"800011" } },
  { field:"leadgen",value:{ leadgen_id:"800012",page_id:"800013",form_id:event.form_id } },
]}] };
const details = { id:event.provider_id,form_id:event.form_id,platform:"ig",ad_id:"800012",field_data:[
  { name:"phone_number",values:["0770000123"] },{ name:"full_name",values:["Synthetic"] },
  { name:"grade",values:["6"] },{ name:"guardian_consent",values:["yes"] },{ name:"email",values:["fixture@example.test"] },
] };

test("lead webhook accepts exact signed bytes and matches Page and form before any lead fetch",async () => {
  const body = JSON.stringify(payload);
  const signature = "sha256="+createHmac("sha256",config.appSecret).update(body).digest("hex");
  const request = (data,header=signature) => new Request("https://fixture.example/api/meta/leadgen",{
    method:"POST",body:data,headers:{"x-hub-signature-256":header},
  });
  assert.equal((await readSignedEvent(request(body+" "),config.appSecret)).status,403);
  const signed = await readSignedEvent(request(body),config.appSecret);
  assert.deepEqual(authorizedLeadEvents(signed.payload,config),[{
    provider_id:event.provider_id,page_id:event.page_id,form_id:event.form_id,
  }]);
  assert.deepEqual(authorizedLeadEvents({ ...payload,entry:[{ ...payload.entry[0],id:"999999" }] },config),[]);
  assert.equal(metaLeadConfig({ ...env,SUPABASE_URL:"https://ftuuejtwsnuqfhanhxpu.supabase.co" }),null);
});

test("form retrieval rejects a provider form mismatch and stores only approved fields without inferring consent",() => {
  const rule = config.forms.get(event.form_id);
  assert.equal(extractLead({ ...details,form_id:"800011" },event,rule),null);
  assert.deepEqual(extractLead(details,event,rule),{
    phone:"+94770000123",display_name:"Synthetic",grade:6,class_type:"online",platform:"ig",ad_id:"800012",submitted_at:null,
  });
  const duplicate = { ...details,field_data:[...details.field_data,{ name:"phone_number",values:["0770000999"] }] };
  assert.equal(extractLead(duplicate,event,rule),null);
});

test("worker uses the Page token and stores failures with a retry classification",async () => {
  const calls=[];
  const db={ rpc:async (name,args) => { calls.push([name,args]);return { data:name.includes("claim")?event:null,error:null }; } };
  assert.equal(await processMetaLead(db,config,async (url,options) => {
    assert.ok(url.includes(event.provider_id));assert.equal(options.headers.Authorization,"Bearer fixture-page-token");
    return Response.json(details);
  }),"captured");
  assert.equal(calls.at(-1)[1].p_data.phone,"+94770000123");
  assert.equal(await processMetaLead(db,config,async () => Response.json({ error:{code:4} },{status:400})),"retry");
  assert.equal(calls.at(-1)[1].p_code,4);
  const diagnostics = await metaLeadDiagnostics(config,async (url) => url.includes("/me?")
    ? Response.json({ id:config.page }) : Response.json({ data:[{ id:config.appId,subscribed_fields:["leadgen"] }] }));
  assert.deepEqual(diagnostics,{ pageMatches:true,subscription:true,code:null });
});

const sharedEnv = {
  ...env,VERCEL_ENV:"production",SUPABASE_URL:"https://ftuuejtwsnuqfhanhxpu.supabase.co",
  WHATSAPP_RUNTIME_PROFILE:"waruna_shared",WHATSAPP_WARUNA_SHARED_APPROVED:"true",
  WHATSAPP_WARUNA_SHARED_REPLY_ENABLED:"true",WHATSAPP_WARUNA_SHARED_WABA_ID:"700020",
  WHATSAPP_WARUNA_SHARED_PHONE_NUMBER_ID:"700021",WHATSAPP_WARUNA_SHARED_ACCESS_TOKEN:"shared-fixture",
  WHATSAPP_WARUNA_SHARED_AD_IDS:"700022",
};

test("shared sender routes only explicit approved ad referrals, even for the same phone",() => {
  const cfg = cloudConfig(sharedEnv);
  assert.equal(cfg.sender,"+94768607143");
  assert.equal(cloudConfig({ ...sharedEnv,WHATSAPP_WARUNA_SHARED_APPROVED:"false" }),null);
  const whatsapp = { object:"whatsapp_business_account",entry:[{ id:cfg.accountId,changes:[{ field:"messages",value:{
    metadata:{ phone_number_id:cfg.phoneId },
    messages:[{ id:"wamid.a",from:"94770000123",timestamp:"1796880000",type:"text",
      referral:{ source_id:"700022",source_type:"ad",ctwa_clid:"fixture-click" },text:{ body:"Synthetic Waruna" } },
    { id:"wamid.b",from:"94770000123",timestamp:"1796880000",type:"text",text:{ body:"Unrelated" } },
    { id:"wamid.c",from:"94770000999",timestamp:"1796880000",type:"image",image:{ id:"700024" },
      referral:{ source_id:"700025",source_type:"ad" } }],
  } }] }] };
  const adapter = { accountId:cfg.accountId,phoneNumberId:cfg.phoneId,warunaAdIds:cfg.warunaAdIds };
  const approved = inboundMessages(whatsapp,adapter);
  assert.equal(approved.length,1);
  assert.equal(approved[0].ctwa_clid,"fixture-click");
  assert.deepEqual(inboundMessages(whatsapp,{ ...adapter,warunaAdIds:null,identifiersOnly:true })[1],{ provider_id:"wamid.b" });
  assert.equal(deliveryEvents(whatsapp,adapter).media.length,1);
});

test("shared dispatch never calls Meta for a contact without verified Waruna routing evidence",async () => {
  const cfg = cloudConfig(sharedEnv);
  const row={ id:"25335607-6518-4712-834c-b81187a9dfa1",kind:"text",phone:"+94770000333",payload:{ body:"Synthetic" } };
  const db={ rpc:async (name) => ({ data:name==="waruna_crm_claim_for_sender"?row:false,error:null }) };
  const fetcher=async (url) => {
    if (url.includes("?fields=id,display")) return Response.json({ id:cfg.phoneId,display_phone_number:cfg.sender,code_verification_status:"VERIFIED" });
    if (url.includes("/phone_numbers")) return Response.json({ data:[{ id:cfg.phoneId }] });
    assert.fail("A non-Waruna message would be sent.");
  };
  assert.equal(await dispatchOne(db,cfg,fetcher),"disabled");
  assert.equal(await dispatchOne(db,cfg,fetcher,row.id),"failed");
});
