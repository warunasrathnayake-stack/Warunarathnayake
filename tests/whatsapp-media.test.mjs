import { test } from "node:test";
import assert from "node:assert/strict";
import { mediaKind,uploadMedia } from "../lib/whatsapp-image.mjs";
import { dispatchOne,registrationTemplates,templateDigest } from "../lib/whatsapp-cloud.mjs";

const png = new File([Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF4sAAAAASUVORK5CYII=",
  "base64")],"preview.png",{ type:"image/png" });
const cfg = { version:"v27.0",phoneId:"600002",accountId:"600003",token:"synthetic",sender:"+94750920250",
  sending:true,production:true,registrationCampaigns:true,registrationTemplateIds:new Set(["600004"]) };
const valid = { id:"600004",name:"waruna_image_invite",language:"si",status:"APPROVED",components:[
  { type:"HEADER",format:"IMAGE" },{ type:"BODY",text:"Class registration https://waruna.ceyteq.online/online-registration" },
] };
const requestId = "5ce9aaf2-ae99-47a6-8c80-118db7efe0cb";

function fixture(item) {
  const calls=[];
  const db={ rpc:async (name,args) => {
    calls.push([name,args]);
    return { data:name==="waruna_crm_claim_for_sender" ? item : name==="waruna_crm_campaign_before_send" ? "ready"
      : name==="waruna_crm_defer_message" ? "deferred" : null,error:null };
  } };
  return { calls,db };
}

function mockProvider(send) {
  return async (url,options) => {
    if (url.includes("?fields=id,display")) return Response.json({ id:cfg.phoneId,display_phone_number:cfg.sender,code_verification_status:"VERIFIED" });
    if (url.includes("/phone_numbers")) return Response.json({ data:[{ id:cfg.phoneId }] });
    if (url.includes("/message_templates")) return Response.json({ data:[valid] });
    if (url.includes("/media")) {
      assert.equal(options.method,"POST");
      assert.equal(options.body.get("file").type,"image/png");
      assert.equal(options.body.get("messaging_product"),"whatsapp");
      return Response.json({ id:"600005" });
    }
    assert.ok(url.endsWith("/messages"));
    return send(JSON.parse(options.body));
  };
}

test("Inbox validates a PNG and delivers one image payload with its caption",async () => {
  assert.equal(await mediaKind(png),"image");
  assert.equal(await mediaKind(new File(["forged"],"x.png",{ type:"image/png" })) ,null);
  assert.equal(await mediaKind(new File([Buffer.from([255,216,255,224])],"x.jpeg",{ type:"image/jpeg" })),"image");
  const provider = mockProvider((body) => {
    assert.equal(body.type,"image");
    assert.deepEqual(body.image,{ id:"600005",caption:"Synthetic caption" });
    return Response.json({ messages:[{ id:"wamid.image_fixture" }] });
  });
  const id = await uploadMedia(cfg,png,provider);
  const { db,calls } = fixture({ id:requestId,phone:"+94770000001",kind:"image",payload:{ id,caption:"Synthetic caption" } });
  assert.equal(await dispatchOne(db,cfg,provider,requestId),"accepted");
  assert.equal(calls.at(-1)[1].p_provider,"wamid.image_fixture");
});

test("dedicated image campaign uses approved body and media ID, handles rate limit and blocks shared sends",async () => {
  let sent=0;
  const provider = mockProvider((body) => {
    sent+=1;
    assert.equal(body.type,"template");
    assert.deepEqual(body.template,{
      name:valid.name,language:{ code:valid.language },
      components:[{ type:"header",parameters:[{ type:"image",image:{ id:"600005" } }] }],
    });
    return Response.json({ error:{ code:130429 } },{ status:429,headers:{ "Retry-After":"90" } });
  });
  assert.deepEqual((await registrationTemplates(cfg,provider)).map((row) => row.id),[valid.id]);
  const item = { id:requestId,phone:"+94770000001",kind:"template",campaign:true,
    payload:{ name:valid.name,language:valid.language,template_id:valid.id,template_digest:templateDigest(valid),image_id:"600005" } };
  const { db,calls } = fixture(item);
  assert.equal(await dispatchOne(db,cfg,provider),"deferred");
  assert.deepEqual(calls.at(-1)[1],{ p_id:requestId,p_code:130429,p_retry_seconds:90 });
  assert.equal(await dispatchOne(db,{ ...cfg,shared:true },provider),"disabled");
  assert.equal(await dispatchOne(fixture({ ...item,payload:{ ...item.payload,image_id:undefined } }).db,cfg,provider),"failed");
  assert.equal(sent,1);
});
