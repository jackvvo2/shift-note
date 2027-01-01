export const MAX_PHOTOS = 4;
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 16 * 1024 * 1024;
// The host ends any request at 30 seconds, so the whole Gemini step, retry included,
// has to finish early enough to still answer with a message or the cached sample.
export const GEMINI_BUDGET_MS = 25_000;
export const RETRY_BACKOFF_MS = 1_500;
export const MIN_RETRY_MS = 6_000;

export type RateRule = { by: "cookie" | "ip"; windowMs: number; max: number };

const TEN_MINUTES = 10 * 60 * 1000;
const ONE_DAY = 24 * 60 * 60 * 1000;

// One Gemini quota serves the whole site, and one analysis uses up to 2 requests. These
// were sized for the free tier's 20 a day: the daily rules keep any one visitor under
// that, which 10-minute rules alone would not. The address rule is looser because several people can share one network.
export const RATE_LIMITS: RateRule[] = [
  { by: "cookie", windowMs: TEN_MINUTES, max: 3 },
  { by: "ip", windowMs: TEN_MINUTES, max: 6 },
  { by: "cookie", windowMs: ONE_DAY, max: 8 },
  { by: "ip", windowMs: ONE_DAY, max: 8 },
];

export const AUDIO_TYPES = new Set([
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/aac",
  "audio/ogg",
  "audio/webm",
  "audio/flac",
  "audio/m4a",
  "audio/x-m4a",
]);

export const PHOTO_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);
