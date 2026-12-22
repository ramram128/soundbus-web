import test from "node:test";
import assert from "node:assert/strict";
import { activeRule, estimate } from "./refund.js";

const reference = "2026-12-22T00:45:00+05:30";
const rules = [24, 12, 5, 0].map((h, i) => ({
  hoursBefore: String(h).padStart(2, "0") + ":00:00",
  chargePercent: [10, 25, 50, 100][i],
  refundPercent: [90, 75, 50, 0][i],
}));
const windows = rules.map(({ chargePercent }) => ({ chargePercent }));

test("INR 630 training ticket, relative rules and dated windows", () => {
  for (const schedule of [rules, windows]) {
    assert.deepEqual(schedule.map(r => estimate(63000, r)), [56700,47250,31500,0]);
  }
  const now = Date.parse("2026-12-21T15:46:00+05:30");
  assert.equal(activeRule(rules, windows, reference, now), 2);
  assert.equal(estimate(63000, windows[2]), 31500);
});

test("current window changes at the operator cutoff, independent of browser timezone", () => {
  const cutoff = Date.parse(reference) - 5 * 3600000;
  assert.equal(activeRule(rules, [], reference, cutoff - 1), 2);
  assert.equal(activeRule(rules, [], reference, cutoff + 1), 3);
  assert.equal(activeRule(rules, windows, reference, Date.parse(reference)), -1);
});

test("omit unreliable estimates", () => {
  assert.equal(activeRule(rules, windows.slice(1), reference, 0), -1);
  assert.equal(activeRule(rules, [], null, 0), -1);
  assert.equal(estimate(63000, { chargePercent: 101 }), null);
  assert.equal(estimate(63000, {}), null);
});
