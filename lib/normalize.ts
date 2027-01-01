import type { LineSource, ShiftLine, ShiftLists } from "./types";

type Loose = Record<string, unknown>;

/**
 * Turns Gemini's JSON into lists the UI can trust. A line whose source cannot be
 * traced to the memo or a submitted photo is left out and counted, never given a
 * made-up source.
 */
export function normalizeLists(raw: unknown, photoIds: string[], hasAudio: boolean): ShiftLists {
  const data = asObject(raw);
  let unsourcedCount = 0;

  const lines = (prefix: string, value: unknown): ShiftLine[] => {
    const kept: ShiftLine[] = [];
    for (const item of asArray(value)) {
      const line = asObject(item);
      const text = asText(line.text);
      if (!text) continue;
      const source = readSource(line.source, photoIds, hasAudio);
      if (!source) {
        unsourcedCount += 1;
        continue;
      }
      kept.push({
        id: `${prefix}-${kept.length + 1}`,
        text,
        source,
        priceNote: asText(line.priceNote) || undefined,
      });
    }
    return kept;
  };

  const prep = lines("prep", data.prep);
  const order = lines("order", data.order);
  const repair = lines("repair", data.repair);
  const flaggedInstructions = asArray(data.flaggedInstructions).flatMap((item) => {
    const flag = asObject(item);
    const source = readSource(flag.source, photoIds, hasAudio);
    const quote = asText(flag.quote) || source?.quote;
    return quote && source ? [{ quote, source }] : [];
  });

  return { transcript: asText(data.transcript), prep, order, repair, flaggedInstructions, unsourcedCount };
}

export function countLines(lists: ShiftLists): number {
  return lists.prep.length + lists.order.length + lists.repair.length;
}

function readSource(value: unknown, photoIds: string[], hasAudio: boolean): LineSource | null {
  const source = asObject(value);
  const quote = asText(source.quote);
  if (!quote) return null;
  if (source.kind === "photo") {
    const photoId = asText(source.photoId);
    if (!photoIds.includes(photoId)) return null;
    return { kind: "photo", photoId, quote, region: asText(source.region) || undefined };
  }
  if (source.kind === "memo" && hasAudio) {
    return { kind: "memo", quote, timestamp: asText(source.timestamp) || undefined };
  }
  return null;
}

function asObject(value: unknown): Loose {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
