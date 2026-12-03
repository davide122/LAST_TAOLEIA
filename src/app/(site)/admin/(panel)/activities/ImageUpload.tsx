"use client";

import { useId, useState } from "react";
import { IMAGE_FORMATS, MAX_IMAGE_BYTES } from "@/lib/image-url";

type UploadedImage = { url: string; cloudinary_public_id: string };
type Job = { id: string; name: string; progress: number; error?: string };

async function upload(file: File, activityId: number, progress: (value: number) => void): Promise<UploadedImage> {
  const format = file.name.split(".").pop()?.toLowerCase();
  if (!IMAGE_FORMATS.some((value) => value === format) || !file.size || file.size > MAX_IMAGE_BYTES) {
    throw new Error("Scegli una foto JPG, PNG, WebP o HEIC fino a 10 MB.");
  }
  const signed = await fetch("/api/admin/activities/upload-signature", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ activityId, size: file.size, format }),
  });
  if (!signed.ok) throw new Error("Firma di caricamento non disponibile. Riprova.");
  const { endpoint, params } = await signed.json() as { endpoint: string; params: Record<string, string> };
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const data = new FormData();
    data.append("file", file);
    for (const [key, value] of Object.entries(params)) data.append(key, value);
    xhr.open("POST", endpoint);
    xhr.responseType = "json";
    xhr.timeout = 90_000;
    const fail = () => reject(new Error("Caricamento non riuscito. Riprova."));
    xhr.onerror = xhr.onabort = xhr.ontimeout = fail;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(Math.min(99, Math.round(event.loaded * 100 / event.total)));
    };
    xhr.onload = () => {
      const result = xhr.response;
      if (xhr.status < 200 || xhr.status >= 300 || !result?.secure_url || !result?.public_id || result.bytes > MAX_IMAGE_BYTES) return fail();
      resolve({ url: result.secure_url, cloudinary_public_id: result.public_id });
    };
    xhr.send(data);
  });
}

export function ImageUpload({ activityId, enabled, remaining, onUploaded, onBusy }: {
  activityId?: number; enabled: boolean; remaining: number;
  onUploaded: (image: UploadedImage) => void; onBusy: (busy: boolean) => void;
}) {
  const id = useId();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  if (!enabled) return <p className="mb-3 text-sm text-lagoon-700">Caricamento foto non configurato. Puoi aggiungere un link.</p>;
  if (!activityId) return <p className="mb-3 text-sm text-lagoon-700">Salva l’attività per caricare le foto.</p>;
  const targetId = activityId;

  async function addFiles(files: FileList) {
    if (busy || !remaining || !files.length) return;
    const batch = Array.from(files).slice(0, remaining).map((file) => ({ file, id: crypto.randomUUID() }));
    setJobs(batch.map(({ id, file }) => ({ id, name: file.name, progress: 0 })));
    setBusy(true);
    onBusy(true);
    const update = (id: string, patch: Partial<Job>) => setJobs((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
    try {
      for (const { id, file } of batch) {
        try {
          onUploaded(await upload(file, targetId, (progress) => update(id, { progress })));
          update(id, { progress: 100 });
        } catch (error) {
          update(id, { error: error instanceof Error ? error.message : "Caricamento non riuscito." });
        }
      }
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return <div className="mb-4 space-y-3">
    <div className="rounded-xl border-2 border-dashed border-lagoon-700/35 bg-sand-50 p-4 text-sm"
      onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        void addFiles(event.dataTransfer.files);
      }}>
      <label htmlFor={id} className="mb-2 block font-semibold">Trascina le foto qui o scegli i file</label>
      <input id={id} type="file" multiple disabled={busy || !remaining} accept=".jpg,.jpeg,.png,.webp,.heic"
        onChange={(event) => { if (event.target.files) void addFiles(event.target.files); event.target.value = ""; }} />
      <p className="mt-2 text-lagoon-700">JPG, PNG, WebP o HEIC · 10 MB per foto · {remaining} posti disponibili</p>
    </div>
    {jobs.length > 0 && <ul aria-label="Caricamenti" className="space-y-2 text-sm">
      {jobs.map((job) => <li key={job.id} className="flex flex-wrap items-center gap-2">
        <span className="break-all">{job.name}</span>
        {job.error ? <span role="alert" className="text-red-700">{job.error}</span> : <>
          <progress aria-label={job.name} value={job.progress} max={100} />
          <span>{job.progress}%</span>
        </>}
      </li>)}
    </ul>}
  </div>;
}
