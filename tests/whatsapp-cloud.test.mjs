import { test } from "node:test";
import assert from "node:assert/strict";
import { approvedTemplates, cloudConfig, dispatchOne, outboundPayload, templateDigest } from "../lib/whatsapp-cloud.mjs";
import { deliveryEvents } from "../lib/whatsapp-crm.mjs";

const row = { id:"25335607-6518-4712-834c-b81187a9dfa1",kind:"text",phone:"+94770000333",payload:{ body:"Synthetic reply" } };
const config = cloudConfig({ WHATSAPP_PHONE_NUMBER_ID:"100021",WHATSAPP_BUSINESS_ACCOUNT_ID:"100022",WHATSAPP_ACCESS_TOKEN:"synthetic",
  WHATSAPP_SEND_ENABLED:"true",WHATSAPP_TEST_SENDER:"+94770000222",WHATSAPP_TEST_RECIPIENT:row.phone });
const json = (data,status=200) => Response.json(data,{ status });

function fixture(item=row) {
  const calls=[];
  const db = { async rpc(name,args) {
    calls.push([name,args]);
    return { data:name==="waruna_crm_claim_for_sender" ? item : name==="waruna_crm_campaign_before_send" ? "ready" : null,error:null };
  } };
  return { calls,db };
}

test("dispatch uses the exact verified sender and retains ambiguous outcomes", async () => {
  const { calls,db } = fixture();
  const response = await dispatchOne(db,config,async (url,options) => {
    if (url.includes("?fields")) return json({ id:config.phoneId,display_phone_number:"077 000 0222",code_verification_status:"VERIFIED" });
    assert.equal(options.headers.Authorization,"Bearer synthetic");
    const payload = JSON.parse(options.body);
    assert.equal(payload.biz_opaque_callback_data,row.id);
    assert.equal(payload.to,"94770000333");
    throw new Error("SIMULATED timeout");
  });
  assert.equal(response,"uncertain");
  assert.equal(calls.at(-1)[1].p_status,"uncertain");
});

test("dispatch reports accepted only after a real provider message ID", async () => {
  const { calls,db } = fixture();
  const outcome = await dispatchOne(db,config,async (url) => url.includes("?fields")
    ? json({ id:config.phoneId,display_phone_number:config.sender,code_verification_status:"VERIFIED" })
    : json({ messages:[{ id:"wamid.test" }] }));
  assert.equal(outcome,"accepted");
  assert.equal(calls.at(-1)[1].p_provider,"wamid.test");
});

test("wrong sender and test-mode non-test recipients are blocked", async () => {
  const { calls,db } = fixture();
  const mismatch = await dispatchOne(db,config,async () => json({ id:config.phoneId,display_phone_number:"+94770000999",code_verification_status:"VERIFIED" }));
  assert.equal(mismatch,"sender-unverified");
  assert.equal(calls.length,0);
  const other = fixture({ ...row,phone:"+94770000888" });
  assert.equal(await dispatchOne(other.db,config,async (url) => {
    assert.ok(url.includes("?fields"));
    return json({ id:config.phoneId,display_phone_number:config.sender,code_verification_status:"VERIFIED" });
  }),"failed");
});

test("template and attachment payloads allow only supported content", async () => {
  assert.deepEqual(outboundPayload({ ...row,kind:"document",payload:{ id:"100023",filename:"proof.pdf",url:"https://invalid.example/" } }).document,
    { id:"100023",filename:"proof.pdf" });
  const templates = await approvedTemplates(config,async () => json({ data:[
    { id:"1",name:"example",language:"si",status:"APPROVED",components:[{ type:"BODY",text:"Example" }] },
    { id:"2",name:"variable",language:"si",status:"APPROVED",components:[{ type:"BODY",text:"Example {{1}}" }] },
    { id:"3",name:"pending",language:"si",status:"PENDING",components:[{ type:"BODY",text:"Example" }] },
  ] }));
  assert.deepEqual(templates.map((template) => template.id),["1"]);
});

test("delivery and media webhooks must match both configured account and sender", () => {
  const webhook = { object:"whatsapp_business_account",entry:[{ id:config.accountId,changes:[{
    field:"messages",value:{ metadata:{ phone_number_id:config.phoneId },
      statuses:[{ id:"wamid.test",status:"delivered",biz_opaque_callback_data:row.id }],
      messages:[{ id:"wamid.image",type:"image",image:{ id:"100023" } }] },
  }] }] };
  assert.deepEqual(deliveryEvents(webhook,{ accountId:"wrong",phoneNumberId:config.phoneId }),{ statuses:[],media:[] });
  assert.deepEqual(deliveryEvents(webhook,{ accountId:config.accountId,phoneNumberId:config.phoneId }),{
    statuses:[{ id:row.id,status:"delivered",provider_id:"wamid.test",code:null }],
    media:[{ provider_id:"wamid.image",media_id:"100023" }],
  });
});

const temporaryEnv = {
  VERCEL_ENV:"preview", WHATSAPP_RUNTIME_PROFILE:"ceyteq_test", WHATSAPP_CRM_ENABLED:"true",
  SUPABASE_URL:"https://isolated-fixture.supabase.co", WHATSAPP_PREVIEW_DATABASE_HOST:"isolated-fixture.supabase.co",
  WHATSAPP_CEYTEQ_WABA_ID:"300010", WHATSAPP_CEYTEQ_PHONE_NUMBER_ID:"300020",
  WHATSAPP_CEYTEQ_ACCESS_TOKEN:"synthetic-test-only", WHATSAPP_CEYTEQ_SEND_ENABLED:"true",
  WHATSAPP_CEYTEQ_TEST_RECIPIENT:"+94770000333", WHATSAPP_CEYTEQ_APP_SECRET:"synthetic-app-secret",
  WHATSAPP_PHONE_NUMBER_ID:"400020", WHATSAPP_BUSINESS_ACCOUNT_ID:"400010", WHATSAPP_ACCESS_TOKEN:"synthetic-waruna",
};

test("temporary sender rejects production, Waruna database and missing allowlist", async () => {
  const { crmEnabled, whatsappConfig } = await import("../lib/whatsapp-config.js");
  assert.equal(crmEnabled(temporaryEnv),true);
  assert.equal(cloudConfig(temporaryEnv).sender,"+94768607143");
  assert.equal(cloudConfig(temporaryEnv).phoneId,"300020");
  assert.equal(cloudConfig(temporaryEnv).token,"synthetic-test-only");
  assert.equal(whatsappConfig(temporaryEnv).appSecret,"synthetic-app-secret");
  for (const override of [
    { VERCEL_ENV:"production" }, { WHATSAPP_CEYTEQ_TEST_RECIPIENT:"" }, { WHATSAPP_CEYTEQ_TEST_RECIPIENT:"+94768607143" },
    { SUPABASE_URL:"https://ftuuejtwsnuqfhanhxpu.supabase.co",WHATSAPP_PREVIEW_DATABASE_HOST:"ftuuejtwsnuqfhanhxpu.supabase.co" },
    { SUPABASE_URL:"https://other.supabase.co" },
  ]) {
    assert.equal(crmEnabled({ ...temporaryEnv,...override }),false);
    assert.equal(cloudConfig({ ...temporaryEnv,...override }),null);
  }
  const prod = cloudConfig({ ...temporaryEnv,VERCEL_ENV:"production",WHATSAPP_RUNTIME_PROFILE:"waruna",WHATSAPP_TEST_SENDER:"+94768607143" });
  assert.equal(prod.phoneId,"400020");
  assert.equal(prod.sender,"+94750920250");
});

test("a signed CEYTEQ batch cannot store another customer's message, media or receipt", async () => {
  const { inboundMessages } = await import("../lib/whatsapp-crm.mjs");
  const { whatsappConfig } = await import("../lib/whatsapp-config.js");
  const config = whatsappConfig(temporaryEnv);
  const customers = ["94770000333","94770000444"];
  const message = (phone,i) => ({ id:"wamid.photo"+i, from:phone, type:"image",timestamp:"1796880000",image:{ id:"10002"+i } });
  const receipt = (phone,i) => ({ id:"wamid.receipt"+i, recipient_id:phone, status:"delivered" });
  const batch = { object:"whatsapp_business_account",entry:[{ id:config.accountId,changes:[{ field:"messages",
    value:{ metadata:{ phone_number_id:config.phoneNumberId }, messages:customers.map(message),statuses:customers.map(receipt) },
  }] }] };
  assert.deepEqual(inboundMessages(batch,config).map((item) => item.phone),["+94770000333"]);
  const { statuses,media } = deliveryEvents(batch,config);
  assert.deepEqual(statuses.map((item) => item.provider_id),["wamid.receipt0"]);
  assert.deepEqual(media.map((item) => item.provider_id),["wamid.photo0"]);
});

test("CEYTEQ dispatch requires an explicit reply, correct WABA and allowlisted test contact",async () => {
  const cfg = cloudConfig(temporaryEnv);
  const test = fixture();
  let sent = 0;
  const provider = async (url) => {
    if (url.includes("?fields=id,display")) return json({ id:cfg.phoneId,display_phone_number:cfg.sender,code_verification_status:"VERIFIED" });
    if (url.includes("/phone_numbers")) return json({ data:[{ id:cfg.phoneId }] });
    sent += 1;
    return json({ messages:[{ id:"wamid.ceyteq" }] });
  };
  assert.equal(await dispatchOne(test.db,cfg,provider),"disabled");
  assert.equal(await dispatchOne(test.db,cfg,provider,row.id),"accepted");
  for (const item of [{ ...row,phone:"+94770000111" },{ ...row,campaign:true },{ ...row,kind:"template",payload:{ name:"registration",language:"si" } }]) {
    assert.equal(await dispatchOne(fixture(item).db,cfg,provider,row.id),"failed");
  }
  assert.equal(sent,1);
});

test("registration templates are dedicated, approved and pinned to the exact Waruna registration URL",async () => {
  const { registrationTemplates } = await import("../lib/whatsapp-cloud.mjs");
  const cfg = { ...config,registrationTemplateIds:new Set(["500001","500002","500003"]) };
  const template = (id,text,status="APPROVED") => ({ id,name:"waruna_registration",language:"en_US",status,components:[{ type:"BODY",text }] });
  const provider = async () => json({ data:[
    template("500001","Register at https://waruna.ceyteq.online/online-registration."),
    template("500002","Register at https://waruna.ceyteq.online/online-registration-lookalike"),
    template("500003","Register at https://waruna.ceyteq.online/online-registration","PENDING"),
    template("500004","Register at https://waruna.ceyteq.online/online-registration"),
  ] });
  assert.deepEqual((await registrationTemplates(cfg,provider)).map((template) => template.id),["500001"]);
  assert.equal(await registrationTemplates({ ...cfg,shared:true },provider),null);
});

test("queued campaign needs dedicated activation and a still-approved Waruna registration template",async () => {
  const template={ id:"500001",name:"waruna_registration",language:"en_US",status:"APPROVED",
    components:[{ type:"BODY",text:"https://waruna.ceyteq.online/online-registration" }] };
  const item={ ...row,kind:"template",campaign:true,payload:{
    name:template.name,language:template.language,template_id:template.id,template_digest:templateDigest(template),
  } };
  const cfg = { ...config,production:true,registrationCampaigns:true,registrationTemplateIds:new Set(["500001"]) };
  let sent=0;
  const provider=async (url) => {
    if (url.includes("?fields=id,display")) return json({ id:cfg.phoneId,display_phone_number:cfg.sender,code_verification_status:"VERIFIED" });
    if (url.includes("/phone_numbers")) return json({ data:[{ id:cfg.phoneId }] });
    if (url.includes("/message_templates")) return json({ data:[{ id:"500001",name:"waruna_registration",language:"en_US",status:"APPROVED",
      components:[{ type:"BODY",text:"https://waruna.ceyteq.online/online-registration" }] }] });
    sent+=1;
    return json({ messages:[{ id:"wamid.synthetic_campaign" }] });
  };
  assert.equal(await dispatchOne(fixture(item).db,{ ...cfg,registrationCampaigns:false },provider),"failed");
  assert.equal(sent,0);
  assert.equal(await dispatchOne(fixture(item).db,cfg,provider),"accepted");
  assert.equal(sent,1);
});
