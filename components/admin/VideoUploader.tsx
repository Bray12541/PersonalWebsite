"use client";

import { Film, FolderOpen, Loader2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Job = {
  key: string;
  file: File;
  title: string;
  /** 0-100 while sending. */
  percent: number;
  state: "waiting" | "sending" | "done" | "failed";
  error?: string;
};

const VIDEO_EXTENSIONS =
  /\.(mp4|m4v|mkv|mov|avi|wmv|flv|webm|ts|mts|m2ts|3gp|mpg|mpeg|ogv|vob|divx)$/i;

function isVideo(file: File) {
  return file.type.startsWith("video/") || VIDEO_EXTENSIONS.test(file.name);
}

/** Release-name noise that never belongs in a title. */
const RELEASE_TAGS =
  /\b(2160p|1080p|720p|480p|4k|uhd|hdr10?|dv|bluray|blu ray|brrip|bdrip|web ?dl|webrip|web|hdtv|dvdrip|remux|x26[45]|h ?26[45]|hevc|avc|aac\d?(\s?\d)?|ac3|dts(\s?hd)?|ddp?\d?(\s?\d)?|atmos|10bit|8bit|yify|yts(\s?\w+)?|rarbg|proper|repack|extended|unrated|multi|subs?)\b/gi;

function titleFromFile(name: string) {
  let title = name
    .replace(/\.[^.]+$/, "")
    .replace(/[._]+/g, " ")
    .replace(/\[[^\]]*\]/g, " ");
  // "Movie Name 1999 1080p ..." -> "Movie Name (1999)"
  const year = /^(.+?)\s\(?((?:19|20)\d{2})\)?(\s|$)/.exec(title);
  const [, beforeYear = "", releaseYear = ""] = year ?? [];
  if (year && beforeYear.trim().length > 1) {
    title = `${beforeYear.trim()} (${releaseYear})`;
  } else {
    title = title.replace(RELEASE_TAGS, " ");
  }
  title = title.replace(/\s+-\s*$/, "").replace(/\s{2,}/g, " ").trim();
  return title.slice(0, 120) || "Untitled";
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function readError(response: Response) {
  const body = (await response.json().catch(() => null)) as {
    error?: string;
    fieldErrors?: Record<string, string>;
  } | null;
  return (
    Object.values(body?.fieldErrors ?? {})[0] ??
    body?.error ??
    `Upload failed (${response.status})`
  );
}

/** Every file inside dropped folders (and the dropped files themselves). */
async function filesFromDrop(transfer: DataTransfer): Promise<File[]> {
  // Entries must be taken synchronously, before the first await.
  const entries = Array.from(transfer.items)
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);
  if (entries.length === 0) return Array.from(transfer.files);

  const files: File[] = [];
  async function walk(entry: FileSystemEntry): Promise<void> {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      ).catch(() => null);
      if (file) files.push(file);
      return;
    }
    if (!entry.isDirectory) return;
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      ).catch(() => []);
      if (batch.length === 0) break;
      for (const child of batch) await walk(child);
    }
  }
  for (const entry of entries) await walk(entry);
  return files;
}

/** Send one file in chunks, retrying a chunk a few times on network errors. */
async function uploadFile(
  file: File,
  title: string,
  description: string,
  onProgress: (percent: number) => void,
) {
  const start = await fetch("/admin/movies/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      description,
      originalName: file.name || "video",
      size: file.size,
    }),
  });
  if (!start.ok) throw new Error(await readError(start));
  const { id, chunkSize } = (await start.json()) as { id: string; chunkSize: number };

  let offset = 0;
  while (offset < file.size) {
    const end = Math.min(file.size, offset + chunkSize);
    let attempt = 0;
    for (;;) {
      try {
        const response = await fetch(`/admin/movies/upload/${id}?offset=${offset}`, {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream" },
          body: file.slice(offset, end),
        });
        const body = (await response.json().catch(() => null)) as {
          received?: number;
          error?: string;
        } | null;
        if (response.ok && typeof body?.received === "number") {
          offset = body.received;
          break;
        }
        // The server already has a different amount: continue from there.
        if (response.status === 409 && typeof body?.received === "number") {
          offset = body.received;
          break;
        }
        throw new Error(body?.error ?? `Upload failed (${response.status})`);
      } catch (error) {
        attempt += 1;
        if (attempt >= 4) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1_500 * attempt));
      }
    }
    onProgress(Math.floor((offset / file.size) * 100));
  }

  const finish = await fetch(`/admin/movies/upload/${id}/finish`, { method: "POST" });
  if (!finish.ok) throw new Error(await readError(finish));
}

export function VideoUploader() {
  const router = useRouter();
  const inputId = useId();
  const folderId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [jobs, setJobsState] = useState<Job[]>([]);
  // Mirror of `jobs` for the upload workers, which outlive a render.
  const jobsRef = useRef<Job[]>([]);
  const claimed = useRef(new Set<string>());
  const descriptionRef = useRef("");
  const [description, setDescription] = useState("");
  const [running, setRunning] = useState(false);
  /** Uploads in flight, and the tally for the current run. */
  const activeRef = useRef(0);
  const run = useRef({ done: 0, lastRefresh: 0 });
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(
    null,
  );

  function setJobs(update: (current: Job[]) => Job[]) {
    const next = update(jobsRef.current);
    jobsRef.current = next;
    setJobsState(next);
  }

  function patch(key: string, change: Partial<Job>) {
    setJobs((current) =>
      current.map((job) => (job.key === key ? { ...job, ...change } : job)),
    );
  }

  // Leaving mid-upload would cut the transfer off.
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  function add(files: File[]) {
    const videos = files.filter(isVideo);
    const skipped = files.length - videos.length;
    if (videos.length === 0) {
      setMessage({ tone: "error", text: "No video files found there." });
      return;
    }

    const known = new Set(
      jobsRef.current.map((job) => `${job.file.name}|${job.file.size}`),
    );
    const fresh = videos
      .filter((file) => !known.has(`${file.name}|${file.size}`))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    setJobs((current) => [
      ...current,
      ...fresh.map((file) => ({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        title: titleFromFile(file.name),
        percent: 0,
        state: "waiting" as const,
      })),
    ]);

    const notes = [
      `${fresh.length} ${fresh.length === 1 ? "video" : "videos"} added`,
      videos.length > fresh.length ? `${videos.length - fresh.length} already in the list` : null,
      skipped > 0 ? `${skipped} non-video ${skipped === 1 ? "file" : "files"} skipped` : null,
    ].filter(Boolean);
    setMessage({
      tone: "success",
      text: `${notes.join(" · ")}.${activeRef.current > 0 ? " Uploading them now too." : ""}`,
    });

    // Mid-run, new files start straight away alongside the others.
    if (activeRef.current > 0) spawn(fresh.length);
  }

  function choose(list: FileList | null, input: HTMLInputElement | null) {
    if (list?.length) add(Array.from(list));
    if (input) input.value = "";
  }

  /** A file finished: count it, and show new rows below now and then. */
  function onDone() {
    run.current.done += 1;
    if (Date.now() - run.current.lastRefresh > 5_000) {
      run.current.lastRefresh = Date.now();
      router.refresh();
    }
  }

  function finishRun() {
    setRunning(false);
    router.refresh();
    const { done } = run.current;
    const failed = jobsRef.current.filter((job) => job.state === "failed").length;
    if (done > 0 || failed > 0) {
      setMessage({
        tone: failed > 0 ? "error" : "success",
        text: [
          done > 0
            ? `${done === 1 ? "1 video" : `${done} videos`} uploaded. They convert one at a time and appear on the Movies tab when ready.`
            : null,
          failed > 0 ? `${failed} failed; press Upload to retry them.` : null,
        ]
          .filter(Boolean)
          .join(" "),
      });
      if (failed === 0) setDescription("");
    }
  }

  /** Start `count` uploads at once; the run ends when the last one stops. */
  function spawn(count: number) {
    for (let index = 0; index < count; index += 1) {
      activeRef.current += 1;
      void worker().finally(() => {
        activeRef.current -= 1;
        if (activeRef.current === 0) finishRun();
      });
    }
  }

  async function worker() {
    for (;;) {
      const job = jobsRef.current.find(
        (item) => item.state === "waiting" && !claimed.current.has(item.key),
      );
      if (!job) return;
      claimed.current.add(job.key);
      patch(job.key, { state: "sending", percent: 0, error: undefined });
      try {
        await uploadFile(
          job.file,
          job.title.trim() || "Untitled",
          descriptionRef.current,
          (percent) => patch(job.key, { percent }),
        );
        patch(job.key, { state: "done", percent: 100 });
        onDone();
      } catch (error) {
        patch(job.key, {
          state: "failed",
          error: error instanceof Error ? error.message : "Upload failed",
        });
      } finally {
        claimed.current.delete(job.key);
      }
    }
  }

  async function startAll() {
    // Failed files get another go.
    setJobs((current) =>
      current.map((job) =>
        job.state === "failed" ? { ...job, state: "waiting", percent: 0, error: undefined } : job,
      ),
    );
    const waitingCount = jobsRef.current.filter((job) => job.state === "waiting").length;
    if (waitingCount === 0) {
      setMessage({ tone: "error", text: "Choose at least one video." });
      return;
    }

    descriptionRef.current = description;
    run.current = { done: 0, lastRefresh: 0 };
    setRunning(true);
    setMessage(null);
    // Every queued file uploads at the same time.
    spawn(waitingCount);
  }

  const waiting = jobs.filter((job) => job.state === "waiting" || job.state === "failed");
  const finished = jobs.filter((job) => job.state === "done").length;
  const totalBytes = jobs.reduce((sum, job) => sum + job.file.size, 0);
  const sentBytes = jobs.reduce(
    (sum, job) => sum + (job.file.size * (job.state === "done" ? 100 : job.percent)) / 100,
    0,
  );
  const overall = totalBytes > 0 ? Math.floor((sentBytes / totalBytes) * 100) : 0;

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
          <Film className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-white">
            Upload videos
          </h2>
          <p className="mt-0.5 text-[10px] text-white/30">
            Any format, as many as you like. Drop files or whole folders; keep this page open
            until everything says uploaded.
          </p>
        </div>
      </div>

      <div
        className={cn(
          "mt-4 flex min-h-[130px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-6 text-center transition",
          dragging && "border-violet-300/60 bg-violet-400/[0.06]",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void filesFromDrop(event.dataTransfer).then(add);
        }}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/60">
          <Upload className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="text-[13px] font-medium text-white/80">
          Drop videos or folders here
        </span>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <label
            htmlFor={inputId}
            className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[12px] text-white/80 transition hover:border-white/25 hover:bg-white/[0.08]"
          >
            Choose files
          </label>
          <label
            htmlFor={folderId}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[12px] text-white/80 transition hover:border-white/25 hover:bg-white/[0.08]"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Choose a folder
          </label>
        </div>
        <span className="text-[11px] text-white/35">
          MP4, MKV, MOV, AVI, WebM… up to 60 GB each · other files are skipped
        </span>
      </div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="video/*,.mkv,.avi,.wmv,.flv,.m4v,.ts,.mts,.m2ts,.3gp,.mpg,.mpeg,.vob,.divx"
        multiple
        className="sr-only"
        onChange={(event) => choose(event.target.files, inputRef.current)}
      />
      <input
        ref={folderRef}
        id={folderId}
        type="file"
        multiple
        className="sr-only"
        {...{ webkitdirectory: "", directory: "" }}
        onChange={(event) => choose(event.target.files, folderRef.current)}
      />

      {jobs.length > 0 ? (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/50">
            <span>
              {finished} of {jobs.length} uploaded · {formatBytes(totalBytes)} total
              {running ? ` · ${overall}%` : ""}
            </span>
            <div className="flex gap-1.5">
              {finished > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setJobs((current) => current.filter((job) => job.state !== "done"))}
                >
                  Clear uploaded
                </Button>
              ) : null}
              {!running && waiting.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setJobs((current) =>
                      current.filter((job) => job.state !== "waiting" && job.state !== "failed"),
                    )
                  }
                >
                  Remove waiting
                </Button>
              ) : null}
            </div>
          </div>
          {running ? (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-violet-400/80 transition-[width] duration-500"
                style={{ width: `${overall}%` }}
              />
            </div>
          ) : null}

          <ul className="mt-3 max-h-[480px] space-y-2 overflow-y-auto pr-1">
            {jobs.map((job) => (
              <li
                key={job.key}
                className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3"
              >
                <div className="flex items-center gap-2">
                  <Input
                    aria-label={`Title for ${job.file.name}`}
                    value={job.title}
                    maxLength={120}
                    disabled={job.state === "sending" || job.state === "done"}
                    onChange={(event) => patch(job.key, { title: event.target.value })}
                    className="h-9 flex-1 text-[12px]"
                  />
                  <span className="shrink-0 font-mono text-[10px] text-white/35">
                    {formatBytes(job.file.size)}
                  </span>
                  {job.state === "waiting" || job.state === "failed" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setJobs((current) => current.filter((item) => item.key !== job.key))
                      }
                      aria-label={`Remove ${job.file.name}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-white/40 transition hover:bg-white/[0.06] hover:text-white/80"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-[width] duration-500",
                      job.state === "failed" ? "bg-red-400/70" : "bg-violet-400/80",
                    )}
                    style={{ width: `${job.percent}%` }}
                  />
                </div>
                <p className="mt-1.5 truncate font-mono text-[10px] text-white/40">
                  {job.state === "waiting" && `Waiting · ${job.file.name}`}
                  {job.state === "sending" && `Uploading… ${job.percent}%`}
                  {job.state === "done" && "Uploaded · converting"}
                  {job.state === "failed" && (
                    <span className="text-red-300/90">{job.error}</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <div className="mt-4">
        <Field label="Description" htmlFor="video-description" optional meta="Applies to this batch">
          <Textarea
            id="video-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={1000}
            rows={2}
            disabled={running}
            placeholder="What it is, when it's from…"
          />
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[10px] text-white/30">
          Only upload videos you made or have the right to share publicly.
        </p>
        <Button
          type="button"
          size="md"
          onClick={startAll}
          disabled={running || waiting.length === 0}
        >
          {running ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Uploading
            </>
          ) : (
            <>
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {waiting.length > 1 ? `Upload ${waiting.length}` : "Upload"}
            </>
          )}
        </Button>
      </div>

      {message ? (
        <div className="mt-3" role="status">
          <FormMessage tone={message.tone}>{message.text}</FormMessage>
        </div>
      ) : null}
    </section>
  );
}
