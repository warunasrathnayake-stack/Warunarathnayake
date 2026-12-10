import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { inboundMessages, validWebhookSignature } from "../lib/whatsapp-crm.mjs";

import { normalizeSriLankanPhone } from "../lib/crm-contacts.mjs";

test("Sri Lankan phone normalization accepts local and international formats", () => {
  for (const number of ["077 000 0000", "94770000000", "+94 (77) 000-0000", "0094770000000"]) {
    assert.equal(normalizeSriLankanPhone(number), "+94770000000");
  }
  for (const number of ["+1 555 555 5555", "077000000", "+940770000000", "0770000000 ext 1", null]) {
    assert.equal(normalizeSriLankanPhone(number), null);
  }
});

test("signature verification uses exact request bytes", () => {
  const body = Buffer.from('{"text":"ආයුබෝවන්"}');
  const secret = "fixture-secret";
  const signature = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  assert.equal(validWebhookSignature(body, secret, signature), true);
  assert.equal(validWebhookSignature(Buffer.concat([body, Buffer.from("\n")]), secret, signature), false);
  assert.equal(validWebhookSignature(body, "different", signature), false);
  assert.equal(validWebhookSignature(body, secret, null), false);
});

test("scopes inbound data to the configured number, deduplicates IDs and preserves provided referral", () => {
  const message = {
    id: "wamid.fixture", from: "94770000000", type: "text", timestamp: "1796870000",
    text: { body: "විද්‍යාව ගැන විමසීමක්" }, referral: { source_id: "fixture-ad", source_type: "ad" },
  };
  const event = { field: "messages", value: {
    metadata: { phone_number_id: "phone-id" },
    contacts: [{ wa_id: message.from, profile: { name: "Synthetic Guardian" } }],
    messages: [message, message, { ...message, id: "wrong-format" }],
    statuses: [{ id: "wamid.outbound", status: "read" }],
  } };
  const payload = { object: "whatsapp_business_account", entry: [{ id: "account-id", changes: [event] }] };
  const [row, ...others] = inboundMessages(payload, { accountId: "account-id", phoneNumberId: "phone-id" });
  assert.deepEqual(others, []);
  assert.equal(row.phone, "+94770000000");
  assert.equal(row.body, message.text.body);
  assert.equal(row.referral_id, "fixture-ad");
  assert.deepEqual(inboundMessages(payload, { accountId: "other", phoneNumberId: "phone-id" }), []);
  assert.deepEqual(inboundMessages(payload, { accountId: "account-id", phoneNumberId: "other" }), []);
});

test("import keeps distinct grade associations and restores Excel numeric phone formatting", async () => {
  const { contactImportRow, worksheetClassType } = await import("../lib/crm-contacts.mjs");
  assert.equal(worksheetClassType("  Physical Classes "), "physical");
  assert.equal(worksheetClassType("Online Class"), "online");
  assert.equal(worksheetClassType("All Contacts"), "unknown");
  assert.deepEqual(contactImportRow(770000000, "  Fixture guardian  ", "Grade 6", "physical").record, {
    phone: "+94770000000", display_name: "Fixture guardian", grade: 6, class_type: "physical",
  });
  assert.equal(contactImportRow("0770000000", "", 11, "online").record.grade, 11);
  assert.ok(contactImportRow("0770000000", "", 12, "online").error);
});
