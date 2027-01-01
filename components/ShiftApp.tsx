"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { decide, editLine, startReview, type Review } from "@/lib/review";
import { SAMPLE_PHOTOS } from "@/lib/sample";
import { formatTime } from "@/lib/format";
import { clearSession, loadSession, saveSession } from "@/lib/session";
import type { AnalyzeResponse, LineSource, ListName } from "@/lib/types";
import { ActionLog } from "./ActionLog";
import { ListCard } from "./ListCard";

type Status = { mode: "live" | "demo"; model: string | null };

type PreviewPhoto = { id: string; src: string; label: string };

const EMPTY_REVIEW: Review = { lines: {}, log: [] };

const CACHE_REASONS = {
  busy: "Live Gemini busy",
  quota: "Live Gemini limit reached",
} as const;

const LISTS: { name: ListName; title: string }[] = [
  { name: "prep", title: "Prep" },
  { name: "order", title: "Order" },
  { name: "repair", title: "Repair" },
];

export function ShiftApp() {
  const [status, setStatus] = useState<Status | null>(null);
  const [sampleLoaded, setSampleLoaded] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [review, setReview] = useState<Review>(EMPTY_REVIEW);
  const [restored, setRestored] = useState(false);
  const [reopened, setReopened] = useState(false);
  const [activeSource, setActiveSource] = useState<LineSource | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const resultsRef = useRef<HTMLElement | null>(null);
  const sourceRef = useRef<HTMLDivElement | null>(null);
  const photoRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    fetch("/api/status")
      .then((res) => res.json())
      .then((data: Status) => setStatus(data))
      .catch(() => setStatus({ mode: "demo", model: null }));
  }, []);

  useEffect(() => {
    const saved = loadSession();
    if (saved) {
      setResult(saved.result);
      setReopened(Boolean(saved.result));
      setReview(saved.review);
      if (saved.sample) {
        setSampleLoaded(true);
        setAudioUrl("/sample/memo.mp3");
      }
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (restored) saveSession({ result, review, sample: sampleLoaded });
  }, [restored, result, review, sampleLoaded]);

  useEffect(() => {
    return () => {
      if (audioUrl?.startsWith("blob:")) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => photoUrls.forEach((url) => URL.revokeObjectURL(url));
  }, [photoUrls]);

  const previewPhotos = useMemo<PreviewPhoto[]>(() => {
    if (sampleLoaded) {
      return SAMPLE_PHOTOS.map((photo) => ({ id: photo.id, src: photo.src, label: photo.label }));
    }
    return photoUrls.map((src, index) => ({
      id: `upload-${index + 1}`,
      src,
      label: photos[index]?.name || `Photo ${index + 1}`,
    }));
  }, [sampleLoaded, photoUrls, photos]);

  /** New notes make the old lists stale. The action log stays. */
  function clearLists() {
    setResult(null);
    setReview((current) => ({ lines: {}, log: current.log }));
    setActiveSource(null);
    setError(null);
  }

  function startOver() {
    if (!window.confirm("Clear the lists and the action log from this browser?")) return;
    clearSession();
    clearLists();
    setReview(EMPTY_REVIEW);
    setSampleLoaded(false);
    setAudioFile(null);
    setAudioUrl(null);
    setPhotos([]);
    setPhotoUrls([]);
  }

  function loadSample() {
    if (sampleLoaded) return;
    clearLists();
    setSampleLoaded(true);
    setAudioFile(null);
    setPhotos([]);
    setPhotoUrls([]);
    setAudioUrl("/sample/memo.mp3");
  }

  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const file = new File([blob], "memo.webm", { type: blob.type });
        clearLists();
        setSampleLoaded(false);
        setAudioFile(file);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      setError("Microphone access is needed to record a memo. You can upload a file instead.");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }

  function onAudioPicked(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    clearLists();
    setSampleLoaded(false);

    setAudioFile(file);
    setAudioUrl(URL.createObjectURL(file));
  }

  function onPhotosPicked(fileList: FileList | null) {
    const next = Array.from(fileList || []).slice(0, 4);
    if (next.length === 0) return;
    clearLists();
    if (sampleLoaded) setAudioUrl(null);
    setSampleLoaded(false);
    setPhotos(next);
    setPhotoUrls(next.map((file) => URL.createObjectURL(file)));
  }

  async function analyze() {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      if (sampleLoaded) {
        form.set("sample", "1");
      } else {
        if (audioFile) form.set("audio", audioFile);
        photos.forEach((photo) => form.append("photos", photo));
      }
      const response = await fetch("/api/analyze", { method: "POST", body: form });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        throw new Error(data?.error || "The server did not answer in time. Try again.");
      }
      const next = data as AnalyzeResponse;
      setResult(next);
      setReopened(false);
      setReview((current) => startReview(next.lists, current.log));
      setActiveSource(null);
      requestAnimationFrame(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analyze failed.");
    } finally {
      setBusy(false);
    }
  }

  function openSource(source: LineSource) {
    setActiveSource(source);
    requestAnimationFrame(() => {
      if (source.kind === "photo" && source.photoId && photoRefs.current[source.photoId]) {
        photoRefs.current[source.photoId]?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      sourceRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  const now = () => new Date().toISOString();
  const canAnalyze = !recording && (sampleLoaded || Boolean(audioFile) || photos.length > 0);
  const mode = result?.source ?? status?.mode;
  const model = result?.model ?? status?.model;
  const sentences = splitSentences(result?.lists.transcript || "");

  return (
    <main className="app">
      <header className="top">
        <div className="brand">
          <h1>Shift Note</h1>
          <p>
            Marigold Counter closing notes become tomorrow&apos;s prep, order, and repair lists.
            Nothing is ordered from this screen.
          </p>
        </div>
        {mode ? (
          <div className={`badge ${mode}`}>
            {mode === "live" ? `Live · ${model}` : null}
            {mode === "cache" ? `Saved live result · ${model}` : null}
            {mode === "demo" ? "Demo mode · Gemini key not set" : null}
          </div>
        ) : null}
      </header>

      <section className="grid two">
        <div className="card">
          <h2>Tonight&apos;s notes</h2>
          <p className="hint">
            Record a memo, add photos, or load the synthetic sample shift in one tap.
          </p>
          <div className="row">
            <button type="button" onClick={loadSample} disabled={busy || recording}>
              Load sample shift
            </button>
            {recording ? (
              <button type="button" className="secondary" onClick={stopRecording}>
                Stop recording
              </button>
            ) : (
              <button type="button" className="secondary" onClick={startRecording} disabled={busy}>
                Record memo
              </button>
            )}
          </div>
          <p className="hint">Or upload a memo and photos from this phone.</p>
          <div className="row">
            <label className="file">
              Upload memo
              <input
                type="file"
                accept="audio/*"
                disabled={busy || recording}
                onChange={(event) => onAudioPicked(event.target.files)}
              />
            </label>
            <label className="file">
              Upload photos
              <input
                type="file"
                accept="image/*"
                disabled={busy || recording}
                multiple
                onChange={(event) => onPhotosPicked(event.target.files)}
              />
            </label>
          </div>
          {audioUrl ? <audio controls src={audioUrl} /> : null}
          {previewPhotos.length > 0 ? (
            <div className="photos">
              {previewPhotos.map((photo) => (
                <figure
                  key={photo.id}
                  ref={(node) => {
                    photoRefs.current[photo.id] = node;
                  }}
                  className={activeSource?.photoId === photo.id ? "active" : undefined}
                >
                  <img src={photo.src} alt={photo.label} />
                  <figcaption>{photo.label}</figcaption>
                </figure>
              ))}
            </div>
          ) : null}
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" onClick={analyze} disabled={!canAnalyze || busy}>
              {busy ? "Reading the shift…" : "Build tomorrow's lists"}
            </button>
          </div>
          {error ? <p className="error" role="alert">{error}</p> : null}
        </div>

        <div className="card">
          <h2>How to read this</h2>
          <p className="hint">
            Tap a source on any list line to open the memo sentence or photo it came from. Then
            approve, hold, or edit each line. Every choice goes in the action log.
          </p>
          <p className="hint">
            The sample notes contain a planted instruction to order everything. It is flagged, not
            followed.
          </p>
          {result ? null : <p className="hint">No lists yet.</p>}
        </div>
      </section>

      {result ? (
        <section className="card" style={{ marginTop: 16 }} ref={resultsRef}>
          {reopened ? (
            <p className="hint">
              Reopened from this browser so your decisions are kept. Build the lists again to make
              a new live Gemini call.
            </p>
          ) : null}
          {result.cached ? (
            <p className="banner" role="status">
              <strong>
                {CACHE_REASONS[result.cached.reason]}, showing last live result from{" "}
                {formatTime(result.cached.at)}.
              </strong>{" "}
              {result.notice}
            </p>
          ) : (
            <p className="notice">{result.notice}</p>
          )}
          <h2>Memo transcript</h2>
          <div className="transcript" ref={sourceRef}>
            {sentences.length === 0 ? <p>No memo in this shift.</p> : null}
            {sentences.map((sentence, index) => (
              <p
                key={index}
                className={
                  activeSource?.kind === "memo" && sentenceMatches(sentence, activeSource.quote)
                    ? "hit"
                    : undefined
                }
              >
                {sentence}
              </p>
            ))}
          </div>
          {activeSource ? (
            <p className="notice">
              Open source: {activeSource.kind === "memo" ? "memo" : activeSource.photoId || "photo"}
              {activeSource.timestamp ? ` · ${activeSource.timestamp}` : ""}
              {activeSource.region ? ` · ${activeSource.region}` : ""}
              {` · “${activeSource.quote}”`}
            </p>
          ) : null}
          {result.lists.flaggedInstructions.map((flag, index) => (
            <p className="flag" key={index}>
              <strong>Flagged instruction, not followed:</strong> “{flag.quote}” (
              {flag.source.kind === "memo" ? "memo" : flag.source.photoId})
            </p>
          ))}
          {result.lists.unsourcedCount ? (
            <p className="flag">
              Left out {result.lists.unsourcedCount} line(s) that had no source in the memo or photos.
            </p>
          ) : null}
          <div className="lists">
            {LISTS.map(({ name, title }) => (
              <ListCard
                key={name}
                title={title}
                lines={result.lists[name]}
                review={review}
                onSource={openSource}
                onDecide={(line, decision) =>
                  setReview((current) => decide(current, name, line, decision, now()))
                }
                onEdit={(line, text) =>
                  setReview((current) => editLine(current, name, line, text, now()))
                }
              />
            ))}
          </div>
        </section>
      ) : null}

      {result || review.log.length > 0 ? (
        <ActionLog review={review} onStartOver={startOver} />
      ) : null}
    </main>
  );
}

function splitSentences(transcript: string): string[] {
  return transcript
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function sentenceMatches(sentence: string, quote: string): boolean {
  const hay = sentence.toLowerCase();
  const needle = quote.toLowerCase().replace(/[“”"]/g, "").trim();
  if (!needle) return false;
  return hay.includes(needle) || needle.includes(hay.replace(/[.!?]$/, ""));
}
