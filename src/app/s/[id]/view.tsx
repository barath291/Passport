"use client";
import { useEffect, useState } from "react";
import { useStudio, useText } from "@/components/layout/provider";
import { Button } from "@/components/ui/button";
export function SharedView({ id }: { id: string }) {
  const { ready } = useStudio(),
    l = useText(),
    [url, setUrl] = useState(""),
    [error, setError] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let active = true,
      resource = "";
    fetch("/api/shares/" + encodeURIComponent(id) + "/image", {
      cache: "no-store",
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.blob();
      })
      .then((b) => {
        if (active) {
          resource = URL.createObjectURL(b);
          setUrl(resource);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      if (resource) URL.revokeObjectURL(resource);
    };
  }, [ready, id]);
  return (
    <main className="shared-page">
      <h1>{l("Shared print sheet", "பகிரப்பட்ட அச்சுத் தாள்")}</h1>
      {error ? (
        <p>
          {l(
            "This link has expired or is unavailable.",
            "இந்த இணைப்பு காலாவதியானது அல்லது கிடைக்கவில்லை.",
          )}
        </p>
      ) : url ? (
        <>
          <img
            src={url}
            alt={l("Finished print sheet", "இறுதி அச்சுத் தாள்")}
          />
          <Button asChild variant="primary">
            <a href={url} download="Print_Sheet.jpg">
              {l("Download sheet", "தாள் பதிவிறக்கம்")}
            </a>
          </Button>
        </>
      ) : (
        <div className="skeleton" />
      )}
    </main>
  );
}
