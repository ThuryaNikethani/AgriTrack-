"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/**
 * Shrinks a photo in the browser before upload (max 1600 px JPEG), so uploads
 * from phones are quick. iPhone HEIC photos become JPEG here as well.
 */
async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) return file;
    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg" });
  } catch {
    return file; // the server checks and converts it
  }
}

/** "Add photos" button with previews. The files are sent with the form as "photos". */
export function PhotoPicker({ max, error }: { max: number; error?: string[] }) {
  const p = useT().harvests.photos;
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Keep the hidden file input in step with the chosen (shrunk) photos.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.files = dt.files;
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  // Clear the previews after the form is reset (e.g. after saving).
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const onReset = () => setFiles([]);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  async function onPick(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    const chosen = [...list].slice(0, Math.max(0, max - files.length));
    const shrunk = await Promise.all(chosen.map(shrink));
    setFiles((current) => [...current, ...shrunk].slice(0, max));
    setBusy(false);
  }

  return (
    <div>
      {/* Sent with the form; filled from `files` above. */}
      <input ref={inputRef} type="file" name="photos" multiple hidden tabIndex={-1} aria-hidden="true" />
      <div className="flex flex-wrap gap-3">
        {previews.map((src, i) => (
          <div key={src} className="relative h-24 w-24 overflow-hidden rounded-xl ring-1 ring-gray-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              aria-label={p.remove}
              title={p.remove}
              onClick={() => setFiles((current) => current.filter((_, j) => j !== i))}
              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {files.length < max && (
          <label
            className={cn(
              "flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-green-300 bg-green-50/60 text-center text-xs font-semibold text-green-800 transition hover:bg-green-50",
              busy && "pointer-events-none opacity-60",
            )}
          >
            <Camera className="h-6 w-6" />
            {busy ? p.preparing : p.add}
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                onPick(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <p className="mt-2 text-xs text-gray-500">{p.hint(max)}</p>
      {error?.[0] && <p className="mt-1 text-xs font-medium text-red-600">{error[0]}</p>}
    </div>
  );
}
