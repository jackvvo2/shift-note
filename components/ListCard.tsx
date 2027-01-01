"use client";

import { useState } from "react";
import type { LineReview, Review } from "@/lib/review";
import type { LineSource, ShiftLine } from "@/lib/types";

const DECISION_LABELS = { pending: "Needs review", approved: "Approved", held: "On hold" } as const;

type Props = {
  title: string;
  lines: ShiftLine[];
  review: Review;
  onSource: (source: LineSource) => void;
  onDecide: (line: ShiftLine, decision: "approved" | "held") => void;
  onEdit: (line: ShiftLine, text: string) => void;
};

export function ListCard({ title, lines, review, onSource, onDecide, onEdit }: Props) {
  return (
    <section aria-label={`${title} list`}>
      <h2>{title}</h2>
      {lines.length === 0 ? <p className="hint">No lines.</p> : null}
      {lines.map((line) => (
        <LineRow
          key={line.id}
          line={line}
          state={review.lines[line.id] ?? { decision: "pending", text: line.text }}
          onSource={onSource}
          onDecide={(decision) => onDecide(line, decision)}
          onEdit={(text) => onEdit(line, text)}
        />
      ))}
    </section>
  );
}

function LineRow({
  line,
  state,
  onSource,
  onDecide,
  onEdit,
}: {
  line: ShiftLine;
  state: LineReview;
  onSource: (source: LineSource) => void;
  onDecide: (decision: "approved" | "held") => void;
  onEdit: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div className="line">
      <div className="line-head">
        <strong>{state.text}</strong>
        <span className={`pill ${state.decision}`}>{DECISION_LABELS[state.decision]}</span>
      </div>
      {line.priceNote ? (
        <p className="price-jump">
          <strong>Price jump.</strong> {line.priceNote}
        </p>
      ) : null}
      <button type="button" className="source-link" onClick={() => onSource(line.source)}>
        Source: {line.source.kind === "memo" ? "memo" : line.source.photoId || "photo"}
        {line.source.timestamp ? ` · ${line.source.timestamp}` : ""}
        {line.source.region ? ` · ${line.source.region}` : ""}
        {` · “${line.source.quote}”`}
      </button>

      {draft === null ? (
        <div className="actions">
          <button
            type="button"
            className="approve"
            aria-pressed={state.decision === "approved"}
            aria-label={`Approve: ${state.text}`}
            onClick={() => onDecide("approved")}
          >
            {state.decision === "approved" ? "Approved" : "Approve"}
          </button>
          <button
            type="button"
            className="hold"
            aria-pressed={state.decision === "held"}
            aria-label={`Hold: ${state.text}`}
            onClick={() => onDecide("held")}
          >
            {state.decision === "held" ? "On hold" : "Hold"}
          </button>
          <button type="button" aria-label={`Edit: ${state.text}`} onClick={() => setDraft(state.text)}>
            Edit
          </button>
        </div>
      ) : (
        <form
          style={{ marginTop: 10 }}
          onSubmit={(event) => {
            event.preventDefault();
            onEdit(draft);
            setDraft(null);
          }}
        >
          <textarea
            autoFocus
            aria-label="Edit line"
            maxLength={240}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="actions">
            <button type="submit" className="save" disabled={!draft.trim()}>
              Save edit
            </button>
            <button type="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
