import { sql } from "./db";
import type { ShiftLists } from "./types";

// Only the synthetic sample shift is stored. A visitor's own memo and photos never are.
const SAMPLE_ID = "marigold-counter";

export type CachedSample = { lists: ShiftLists; model: string; capturedAt: string };

export async function saveSample(lists: ShiftLists, model: string): Promise<void> {
  await sql(
    `insert into sample_analyses (id, model, lists, captured_at) values ($1, $2, $3::jsonb, now())
     on conflict (id) do update
       set model = excluded.model, lists = excluded.lists, captured_at = excluded.captured_at`,
    [SAMPLE_ID, model, JSON.stringify(lists)],
  );
}

export async function readSample(): Promise<CachedSample | null> {
  const [row] = await sql<{ lists: ShiftLists; model: string; captured_at: string | Date }>(
    "select lists, model, captured_at from sample_analyses where id = $1",
    [SAMPLE_ID],
  );
  if (!row) return null;
  return { lists: row.lists, model: row.model, capturedAt: new Date(row.captured_at).toISOString() };
}
