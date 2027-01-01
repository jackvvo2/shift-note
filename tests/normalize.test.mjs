import test from "node:test";
import assert from "node:assert/strict";
import { countLines, normalizeLists } from "../lib/normalize.ts";

test("lines without a traceable source are left out and counted", () => {
  const lists = normalizeLists(
    {
      order: [
        { text: "Limes", source: { kind: "photo", photoId: "invoice", quote: "Limes, case" } },
        { text: "No quote", source: { kind: "memo", quote: "" } },
        { text: "Unknown photo", source: { kind: "photo", photoId: "nope", quote: "x" } },
        { text: "No source" },
      ],
    },
    ["invoice"],
    true,
  );
  assert.deepEqual(lists.order.map((line) => line.text), ["Limes"]);
  assert.equal(lists.unsourcedCount, 3);
});

test("a memo source is rejected when no memo was sent", () => {
  const lists = normalizeLists({ prep: [{ text: "A", source: { kind: "memo", quote: "a" } }] }, [], false);
  assert.equal(countLines(lists), 0);
});

test("line ids are unique even when the model repeats them", () => {
  const line = { id: "same", text: "A", source: { kind: "memo", quote: "a" } };
  const lists = normalizeLists({ prep: [line, line], order: [line] }, [], true);
  assert.deepEqual([...lists.prep, ...lists.order].map((item) => item.id), ["prep-1", "prep-2", "order-1"]);
});

test("garbled output becomes empty lists instead of an exception", () => {
  for (const raw of [null, "text", 4, [], { prep: "x", order: [null, 3], repair: {} }]) {
    assert.equal(countLines(normalizeLists(raw, [], true)), 0);
  }
});
