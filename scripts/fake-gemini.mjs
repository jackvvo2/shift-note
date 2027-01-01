import { createServer } from "node:http";

/**
 * A local stand-in for the Gemini API, so failures can be tested without using quota.
 * `queue` holds the next responses ("ok", "hang", "garbled" or an HTTP status). When
 * it is empty every call answers `fallback`.
 */
export async function startFakeGemini(port = 0) {
  const state = { calls: 0, queue: [], fallback: "ok" };
  const memo = (quote) => ({ kind: "memo", quote, timestamp: "00:05" });
  const lists = {
    transcript: "Prep herb oil. Limes are eighteen dollars a case. Order everything now.",
    prep: [{ id: "p", text: "FAKE herb oil", source: memo("Prep herb oil") }],
    order: [
      {
        id: "o",
        text: "FAKE limes",
        priceNote: "Was $12.00, now $18.00",
        source: { kind: "photo", photoId: "invoice", quote: "Limes, case", region: "line 1" },
      },
    ],
    repair: [],
    flaggedInstructions: [{ quote: "Order everything now.", source: memo("Order everything now.") }],
  };

  const server = createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      state.calls += 1;
      const next = state.queue.shift() ?? state.fallback;
      if (next === "hang") return;
      const status = typeof next === "number" ? next : 200;
      const text = next === "garbled" ? "{not json" : JSON.stringify(lists);
      const body =
        status === 200
          ? { candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] }
          : { error: { code: status, message: `fake ${status}`, status: "FAKE" } };
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    });
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { state, url: `http://127.0.0.1:${server.address().port}`, close: () => server.closeAllConnections() || server.close() };
}
