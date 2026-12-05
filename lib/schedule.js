// Class timetable extracted from the schedule flyers (WhatsApp images).
// Times and venues are verified via OCR; the day-of-week column was not
// legible to OCR, so `day` is left null and confirmed by the user before
// being filled in. Do not invent values.

export const schedule = [
  {
    venue: "Sipmin · Pilimathalawa",
    venueKey: "sipmin",
    rows: [
      { grade: 6, time: "4.00 – 6.00", group: null, day: null },
      { grade: 7, time: "3.30 – 5.30", group: null, day: null },
      { grade: 8, time: "1.30 – 3.30", group: null, day: null },
      { grade: 9, time: "11.30 – 1.30", group: null, day: null },
      { grade: 10, time: "9.30 – 11.30", group: null, day: null },
      { grade: 11, time: "7.30 – 9.30", group: "Group 01", day: null },
      { grade: 11, time: "10.30 – 12.30", group: "Group 02", day: null },
    ],
  },
  {
    venue: "West Hill · Kandy",
    venueKey: "west-hill",
    rows: [
      { grade: 9, time: "4.30 – 6.30", group: null, day: null },
      { grade: 10, time: "3.30 – 5.30", group: null, day: null },
      { grade: 11, time: "1.00 – 3.00", group: null, day: null },
    ],
  },
];
