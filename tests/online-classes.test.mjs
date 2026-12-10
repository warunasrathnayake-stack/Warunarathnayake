import assert from "node:assert/strict";
import { test } from "node:test";
import { grades, onlineClasses, validateRegistration, normalizeSriLankanPhone, validInvite } from "../lib/online-classes.mjs";
import { getCalendarOptions } from "../lib/online-calendar.mjs";

const sample = {
  student_name: "Synthetic Student", address: "Synthetic Town", school: "Synthetic School",
  guardian_name: "Synthetic Guardian", guardian_phone: "077 000 0001", consent: true,
};

test("official grades and every group accept the right payload and options", () => {
  assert.deepEqual(grades, [6, 7, 8, 9, 10, 11]);
  assert.deepEqual(onlineClasses.map(({ grade, group, weekday, start, end }) => [grade, group, weekday, start, end]), [
    [6, null, 6, "19:00", "20:30"], [7, null, 0, "19:00", "21:00"],
    [8, null, 1, "19:30", "21:30"], [9, null, 2, "19:30", "21:30"],
    [10, 1, 4, "20:00", "22:30"], [10, 2, 0, "21:00", "23:00"],
    [11, 1, 3, "20:00", "22:30"], [11, 2, 5, "20:00", "22:30"],
  ]);
  for (const { grade, group } of onlineClasses) {
    const { errors, values } = validateRegistration({ ...sample, grade, group });
    assert.deepEqual(errors, {});
    assert.equal(values.guardian_phone, "+94770000001");
    assert.equal(Object.hasOwn(values, "student_phone"), false);
  }
  assert.ok(validateRegistration({ ...sample, grade: 11, group: null }).errors.group);
  assert.ok(validateRegistration({ ...sample, grade: 6, group: 1, consent: false }).errors.consent);
});

test("phone canonicalization and invitation validation", () => {
  for (const phone of ["077-000-0001", "+94 (77) 000-0001", "0094770000001", "94770000001", "770000001"]) {
    assert.equal(normalizeSriLankanPhone(phone, true), "+94770000001");
  }
  assert.equal(normalizeSriLankanPhone("081 000 0000"), "+94810000000");
  assert.equal(normalizeSriLankanPhone("081 000 0000", true), null);
  assert.equal(normalizeSriLankanPhone("+1 555 0100"), null);
  assert.equal(validInvite("https://chat.whatsapp.com/abcdefghijklmnopqrstuv"), true);
  assert.equal(validInvite("https://chat.whatsapp.com.evil.example/abcdefghijklmnopqrstuv"), false);
});

test("calendar needs a valid, configured weekday date or HTTPS link", () => {
  const options = getCalendarOptions(onlineClasses, '{"6-0":"2027-01-02","7-0":"2027-01-02"}');
  assert.equal(options["6-0"].date, "2027-01-02");
  assert.equal(options["7-0"].date, null);
  assert.equal(getCalendarOptions(onlineClasses, undefined, "http://example.test")["6-0"].url, null);
});
