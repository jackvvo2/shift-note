export type SourceKind = "memo" | "photo";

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
};

export type AnalyzeMode = "live" | "demo";

export type AnalyzeResponse = {
  mode: AnalyzeMode;
  model: string | null;
  restaurant: string;
  lists: ShiftLists;
  notice: string;
};
