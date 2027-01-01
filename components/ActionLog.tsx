"use client";

import { formatTime } from "@/lib/format";
import type { LogEntry, Review } from "@/lib/review";

export function ActionLog({ review, onStartOver }: { review: Review; onStartOver: () => void }) {
  const states = Object.values(review.lines);
  const count = (decision: string) => states.filter((line) => line.decision === decision).length;

  return (
    <section className="card log" aria-label="Action log">
      <div className="log-head">
        <h2>Action log</h2>
        <button type="button" className="secondary" onClick={onStartOver}>
          Start over
        </button>
      </div>
      <p className="banner" style={{ marginTop: 12 }}>
        <strong>Simulated send.</strong> No real messages are sent. Approving a line only records it
        here; no supplier or repair company is contacted.
      </p>
      {states.length > 0 ? (
        <p className="notice">
          {count("approved")} approved · {count("held")} on hold · {count("pending")} need review
        </p>
      ) : null}
      {review.log.length === 0 ? <p className="hint">No actions yet.</p> : null}
      <ol>
        {[...review.log].reverse().map((entry) => (
          <li key={entry.id}>
            <time dateTime={entry.at}>{formatTime(entry.at)}</time>
            <LogText entry={entry} />
          </li>
        ))}
      </ol>
      <p className="hint">This log is saved in this browser only.</p>
    </section>
  );
}

function LogText({ entry }: { entry: LogEntry }) {
  if (entry.action === "edited") {
    return (
      <>
        Owner <strong>edited</strong> {entry.list}: “{entry.previousText}” → “{entry.text}”
      </>
    );
  }
  return (
    <>
      Owner <strong>{entry.action}</strong> {entry.list}: “{entry.text}”
      {entry.action === "approved" ? " (simulated send, nothing sent)" : " (not sent)"}
    </>
  );
}
