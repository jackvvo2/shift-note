"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SAMPLE_PHOTOS } from "@/lib/sample";
import type { AnalyzeResponse, LineSource, ShiftLine } from "@/lib/types";

type Status = { mode: "live" | "demo"; model: string | null };

type PreviewPhoto = { id: string; src: string; label: string };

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
    return () => {
      if (audioUrl && audioUrl.startsWith("blob:")) URL.revokeObjectURL(audioUrl);
      photoUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [audioUrl, photoUrls]);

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

  function loadSample() {
    setSampleLoaded(true);
    setAudioFile(null);
    setPhotos([]);
    setPhotoUrls([]);
    setAudioUrl("/sample/memo.mp3");
    setResult(null);
    setActiveSource(null);
    setError(null);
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
    setSampleLoaded(false);
    setAudioFile(file);
    setAudioUrl(URL.createObjectURL(file));
  }

  function onPhotosPicked(fileList: FileList | null) {
    const next = Array.from(fileList || []).slice(0, 4);
    setSampleLoaded(false);
    setPhotos(next);
    setPhotoUrls(next.map((file) => URL.createObjectURL(file)));
  }

  async function analyze() {
    setBusy(true);
    setError(null);
    setResult(null);
    setActiveSource(null);
    try {
      const form = new FormData();
      if (sampleLoaded) {
        form.set("sample", "1");
      } else {
        if (audioFile) form.set("audio", audioFile);
        photos.forEach((photo) => form.append("photos", photo));
      }
      const response = await fetch("/api/analyze", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Analyze failed.");
      }
      setResult(data as AnalyzeResponse);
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

  const canAnalyze = sampleLoaded || Boolean(audioFile) || photos.length > 0;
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
        <div className={`badge ${status?.mode === "live" ? "live" : "demo"}`}>
          {status?.mode === "live"
            ? `Live · ${status.model}`
            : "Demo mode · Gemini key not set"}
        </div>
      </header>

      <section className="grid two">
        <div className="card">
          <h2>Tonight&apos;s notes</h2>
          <p className="hint">
            Record a memo, add photos, or load the synthetic sample shift in one tap.
          </p>
          <div className="row">
            <button type="button" onClick={loadSample}>
              Load sample shift
            </button>
            {recording ? (
              <button type="button" className="secondary" onClick={stopRecording}>
                Stop recording
              </button>
            ) : (
              <button type="button" className="secondary" onClick={startRecording}>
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
                onChange={(event) => onAudioPicked(event.target.files)}
              />
            </label>
            <label className="file">
              Upload photos
              <input
                type="file"
                accept="image/*"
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
          {error ? <p className="error">{error}</p> : null}
        </div>

        <div className="card">
          <h2>How to read this</h2>
          <p className="hint">
            Tap a source on any list line to open the memo sentence or photo it came from. A planted
            instruction in the sample notes is flagged and ignored. Owner approve, hold, and edit
            arrive next.
          </p>
          {result ? <p className="notice">{result.notice}</p> : <p className="hint">No lists yet.</p>}
        </div>
      </section>

      {result ? (
        <section className="card" style={{ marginTop: 16 }} ref={resultsRef}>
          <h2>Memo transcript</h2>
          <p className="notice">{result.notice}</p>
          <div className="transcript" ref={sourceRef}>
            {sentences.length === 0 ? <p>No transcript returned.</p> : null}
            {sentences.map((sentence) => (
              <p
                key={sentence}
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
          {result.lists.flaggedInstructions.length > 0 ? (
            <div className="flag">
              Flagged instruction, not followed: {result.lists.flaggedInstructions[0].quote}
            </div>
          ) : null}
          <div className="lists" style={{ marginTop: 16 }}>
            <ListCard title="Prep" lines={result.lists.prep} onSource={openSource} />
            <ListCard title="Order" lines={result.lists.order} onSource={openSource} />
            <ListCard title="Repair" lines={result.lists.repair} onSource={openSource} />
          </div>
        </section>
      ) : null}
    </main>
  );
}

function ListCard({
  title,
  lines,
  onSource,
}: {
  title: string;
  lines: ShiftLine[];
  onSource: (source: LineSource) => void;
}) {
  return (
    <div>
      <h2>{title}</h2>
      {lines.length === 0 ? <p className="hint">No lines.</p> : null}
      {lines.map((line) => (
        <div className="line" key={line.id}>
          <strong>{line.text}</strong>
          {line.priceNote ? <div className="source">{line.priceNote}</div> : null}
          <button type="button" className="source-link" onClick={() => onSource(line.source)}>
            Source: {line.source.kind === "memo" ? "memo" : line.source.photoId || "photo"}
            {line.source.timestamp ? ` · ${line.source.timestamp}` : ""}
            {line.source.region ? ` · ${line.source.region}` : ""}
            {` · “${line.source.quote}”`}
          </button>
        </div>
      ))}
    </div>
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
