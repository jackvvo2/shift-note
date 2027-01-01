export type SourceKind = "memo" | "photo";
export type ListName = "prep" | "order" | "repair";

export type LineSource = {
  kind: SourceKind;
  photoId?: string;
  timestamp?: string;
  quote: string;
  region?: string;
};

export type ShiftLine = {
  id: string;
  text: string;
  source: LineSource;
  priceNote?: string;
};

export type FlaggedInstruction = {
  quote: string;
  source: LineSource;
};

export type ShiftLists = {
  transcript: string;
  prep: ShiftLine[];
  order: ShiftLine[];
  repair: ShiftLine[];
  flaggedInstructions: FlaggedInstruction[];
  /** Lines Gemini returned without a traceable source. They are not shown. */
  unsourcedCount?: number;
};

export type AnalyzeResponse = {
  /**
   * "live": Gemini answered this request. "cache": Gemini was called and refused with a
   * 429 or 503, so this is its last live result. "demo": no key is set, Gemini not called.
   */
  source: "live" | "cache" | "demo";
  model: string | null;
  restaurant: string;
  lists: ShiftLists;
  notice: string;
  cached?: { at: string; reason: "busy" | "quota" };
};
