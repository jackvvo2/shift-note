export const MAX_PHOTOS = 4;
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 16 * 1024 * 1024;
// The host ends any request at 30 seconds, so the whole Gemini step, retry included,
// has to finish early enough to still answer with a message or the cached sample.
export const GEMINI_BUDGET_MS = 25_000;
export const RETRY_BACKOFF_MS = 1_500;
export const MIN_RETRY_MS = 6_000;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const RATE_LIMIT_MAX = 8;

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
