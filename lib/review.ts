import type { ListName, ShiftLine, ShiftLists } from "./types";

export type Decision = "pending" | "approved" | "held";
export type LineReview = { decision: Decision; text: string };
export type LogAction = "approved" | "held" | "edited";

export type LogEntry = {
  id: number;
  at: string;
  action: LogAction;
  list: ListName;
  text: string;
  previousText?: string;
};

export type Review = { lines: Record<string, LineReview>; log: LogEntry[] };

/** A new set of lists starts undecided. Earlier log entries stay. */
export function startReview(lists: ShiftLists, log: LogEntry[] = []): Review {
  const lines: Record<string, LineReview> = {};
  for (const line of [...lists.prep, ...lists.order, ...lists.repair]) {
    lines[line.id] = { decision: "pending", text: line.text };
  }
  return { lines, log };
}

export function decide(
  review: Review,
  list: ListName,
  line: ShiftLine,
  decision: "approved" | "held",
  at: string,
): Review {
  const current = review.lines[line.id];
  if (!current || current.decision === decision) return review;
  return {
    lines: { ...review.lines, [line.id]: { ...current, decision } },
    log: append(review.log, { at, action: decision, list, text: current.text }),
  };
}

/** An edit clears any earlier approval, so the new wording needs its own decision. */
export function editLine(
  review: Review,
  list: ListName,
  line: ShiftLine,
  nextText: string,
  at: string,
): Review {
  const current = review.lines[line.id];
  const text = nextText.trim();
  if (!current || !text || text === current.text) return review;
  return {
    lines: {
      ...review.lines,
      [line.id]: { text, decision: current.decision === "held" ? "held" : "pending" },
    },
    log: append(review.log, { at, action: "edited", list, text, previousText: current.text }),
  };
}

function append(log: LogEntry[], entry: Omit<LogEntry, "id">): LogEntry[] {
  return [...log, { ...entry, id: (log.at(-1)?.id ?? 0) + 1 }];
}
