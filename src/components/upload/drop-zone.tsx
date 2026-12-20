"use client";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Replace } from "lucide-react";
import { readPhoto, type Photo } from "@/lib/image";
import { useStudio, useText } from "@/components/layout/provider";
export function DropZone({
  label,
  photo,
  onPhoto,
  compact = false,
}: {
  label: string;
  photo: Photo | null;
  onPhoto: (photo: Photo) => void;
  compact?: boolean;
}) {
  const l = useText(),
    { toast } = useStudio(),
    [busy, setBusy] = useState(false),
    [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    serial = useRef(0);
  useEffect(
    () => () => {
      serial.current++;
    },
    [],
  );
  async function select(file?: File) {
    if (!file) return;
    const token = ++serial.current;
    setBusy(true);
    try {
      const p = await readPhoto(file);
      if (token !== serial.current) {
        URL.revokeObjectURL(p.url);
        return;
      }
      onPhoto(p);
    } catch (e) {
      if (token === serial.current)
        toast(
          e instanceof Error && e.message === "large"
            ? l(
                "Choose a photo smaller than 25 MB.",
                "25 MB-க்கு குறைவான படத்தைத் தேர்வுசெய்க.",
              )
            : l(
                "Choose a readable JPG, PNG, WebP or HEIC photo.",
                "செல்லுபடியாகும் JPG, PNG, WebP அல்லது HEIC படத்தைத் தேர்வுசெய்க.",
              ),
        );
    } finally {
      if (token === serial.current) setBusy(false);
    }
  }
  return (
    <div
      className={
        "drop-zone " + (drag ? "drag " : "") + (compact ? "compact" : "")
      }
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void select(e.dataTransfer.files[0]);
      }}
    >
      <input
        aria-label={label}
        ref={input}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void select(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label={label}
        disabled={busy}
      >
        {photo ? (
          <img src={photo.url} alt="" />
        ) : (
          <span className="drop-icon">
            {busy ? <LoaderCircle className="spin" /> : <ImagePlus />}
          </span>
        )}
        <strong>{label}</strong>
        <small>
          {photo ? (
            <>
              <Replace size={13} />
              {l("Replace photo", "படத்தை மாற்று")}
            </>
          ) : (
            l("Choose or drop a photo", "படத்தைத் தேர்வு செய்யவும்")
          )}
        </small>
      </button>
    </div>
  );
}
