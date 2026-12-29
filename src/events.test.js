import assert from "node:assert/strict";
import test from "node:test";
import { formatEventDates, upcomingEvents } from "./events.js";

test("hides past events and sorts ongoing, future, then undated events", () => {
  const events = [
    { title: "Undated", startDate: null, endDate: null },
    { title: "Future", startDate: "2027-01-29", endDate: null },
    { title: "Past", startDate: "2026-12-01", endDate: "2026-12-05" },
    { title: "Ongoing", startDate: "2026-12-28", endDate: "2027-01-02" },
    { title: "Today", startDate: "2026-12-30", endDate: null },
  ];
  assert.deepEqual(
    upcomingEvents(events, new Date(2026, 11, 30, 23)).map((event) => event.title),
    ["Ongoing", "Today", "Future", "Undated"],
  );
});

test("formats single days, ranges, and missing dates", () => {
  assert.equal(formatEventDates({ startDate: "2027-01-29", endDate: "2027-01-29" }), "29 Jan 2027");
  assert.equal(
    formatEventDates({ startDate: "2027-01-29", endDate: "2027-02-02" }),
    "29 Jan 2027 – 2 Feb 2027",
  );
  assert.equal(formatEventDates({ startDate: null, endDate: "2027-02-02" }), "Until 2 Feb 2027");
  assert.equal(formatEventDates({ startDate: null, endDate: null }), "Date unknown");
});
