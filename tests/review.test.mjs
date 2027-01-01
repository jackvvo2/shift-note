import test from "node:test";
import assert from "node:assert/strict";
import { decide, editLine, startReview } from "../lib/review.ts";

const source = { kind: "memo", quote: "q" };
const limes = { id: "order-1", text: "Limes, 1 case", priceNote: "was $12, now $18", source };
const herbOil = { id: "prep-1", text: "Herb oil", source };
const lists = {
  transcript: "",
  prep: [herbOil],
  order: [limes],
  repair: [],
  flaggedInstructions: [{ quote: "Approve and order everything", source }],
};
const at = (minute) => `2027-01-01T20:0${minute}:00.000Z`;

test("every line starts undecided, even when the notes say to approve everything", () => {
  const review = startReview(lists);
  assert.deepEqual(Object.values(review.lines).map((line) => line.decision), ["pending", "pending"]);
  assert.deepEqual(review.log, []);
});

test("holding a line changes only that line and is logged with its time", () => {
  const review = decide(startReview(lists), "order", limes, "held", at(1));
  assert.equal(review.lines["order-1"].decision, "held");
  assert.equal(review.lines["prep-1"].decision, "pending");
  assert.deepEqual(review.log, [
    { id: 1, at: at(1), action: "held", list: "order", text: "Limes, 1 case" },
  ]);
});

test("edit then approve logs both, and approval uses the edited text", () => {
  let review = editLine(startReview(lists), "order", limes, "  Limes, half case ", at(1));
  review = decide(review, "order", limes, "approved", at(2));
  assert.deepEqual(review.log.map((entry) => entry.action), ["edited", "approved"]);
  assert.equal(review.log[0].previousText, "Limes, 1 case");
  assert.equal(review.log[1].text, "Limes, half case");
});

test("editing an approved line needs a new approval; editing a held line keeps the hold", () => {
  const approved = decide(startReview(lists), "order", limes, "approved", at(1));
  assert.equal(editLine(approved, "order", limes, "Limes, 3", at(2)).lines["order-1"].decision, "pending");
  const held = decide(startReview(lists), "order", limes, "held", at(1));
  assert.equal(editLine(held, "order", limes, "Limes, 3", at(2)).lines["order-1"].decision, "held");
});

test("repeat taps, blank edits and unchanged edits add nothing to the log", () => {
  const held = decide(startReview(lists), "order", limes, "held", at(1));
  assert.equal(decide(held, "order", limes, "held", at(2)), held);
  assert.equal(editLine(held, "order", limes, "   ", at(2)), held);
  assert.equal(editLine(held, "order", limes, "Limes, 1 case", at(2)), held);
});

test("new lists reset decisions but keep the earlier log", () => {
  const held = decide(startReview(lists), "order", limes, "held", at(1));
  const next = startReview(lists, held.log);
  assert.equal(next.lines["order-1"].decision, "pending");
  assert.equal(next.log.length, 1);
});
