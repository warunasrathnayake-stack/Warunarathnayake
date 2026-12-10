import { test } from "node:test";
import assert from "node:assert/strict";
import { approvedTemplates, cloudConfig, dispatchOne, outboundPayload } from "../lib/whatsapp-cloud.mjs";
import { deliveryEvents } from "../lib/whatsapp-crm.mjs";

const row = { id:"25335607-6518-4712-834c-b81187a9dfa1",kind:"text",phone:"+94770000333",payload:{ body:"Synthetic reply" } };
const config = cloudConfig({ WHATSAPP_PHONE_NUMBER_ID:"100021",WHATSAPP_BUSINESS_ACCOUNT_ID:"100022",WHATSAPP_ACCESS_TOKEN:"synthetic",
  WHATSAPP_SEND_ENABLED:"true",WHATSAPP_TEST_SENDER:"+94770000222",WHATSAPP_TEST_RECIPIENT:row.phone });
const json = (data,status=200) => Response.json(data,{ status });

function fixture(item=row) {
  const calls=[];
  const db = { async rpc(name,args) {
    calls.push([name,args]);
    return { data:name==="waruna_crm_claim" ? item : null,error:null };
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
