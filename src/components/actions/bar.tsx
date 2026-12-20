import { useState } from "react";
import {
  Download,
  Share2,
  Printer,
  Trash2,
  ChevronDown,
  Link2,
  Ruler,
  Copy,
  ExternalLink,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/controls/fields";
import { useStudio, useText } from "@/components/layout/provider";
import { enqueue, flushJobs, request } from "@/lib/api/client";
import { mockMode, shareSchema, type Action } from "@/lib/api/contract";
import {
  makeFile,
  download,
  shareImage,
  printCanvas,
} from "@/lib/export/files";
import { renderSheetToCanvas, ruler, type Model } from "@/lib/export/render";
export function Actions({
  model,
  complete,
  hasPhoto,
  clear,
}: {
  model: Model;
  complete: boolean;
  hasPhoto: boolean;
  clear: () => void;
}) {
  const l = useText(),
    { toast, settings, connected } = useStudio(),
    qc = useQueryClient();
  const [dialog, setDialog] = useState<null | "download" | "link" | "clear">(
      null,
    ),
    [busy, setBusy] = useState(false),
    [ttl, setTtl] = useState(24),
    [url, setUrl] = useState("");
  function log(action: Action) {
    enqueue({
      clientId: crypto.randomUUID(),
      service: model.service,
      layout: model.service === "PASSPORT" ? "GRID" : model.layout,
      paper: model.paper,
      copies: model.service === "PASSPORT" ? model.copies : 1,
      action,
      amount:
        model.service === "PASSPORT"
          ? settings.pricePassport
          : settings.priceAadhaar,
    });
    void flushJobs().then(() => qc.invalidateQueries({ queryKey: ["jobs"] }));
    if (settings.autoClearAfterExport) clear();
  }
  async function act(action: Action | "LINK" | "TEST") {
    if (busy) return;
    setBusy(true);
    try {
      if (action === "TEST") {
        await printCanvas(ruler(model), model);
        return;
      }
      if (action === "LINK") {
        const file = await makeFile(model, "JPEG");
        if (file.size > 8 * 1024 * 1024) {
          toast(
            l(
              "The sheet exceeds the 8 MB link limit.",
              "தாள் 8 MB அளவை மீறுகிறது.",
            ),
          );
          return;
        }
        const form = new FormData();
        form.set("file", file);
        form.set("ttlHours", String(ttl));
        const result = await request("/shares", shareSchema, {
          method: "POST",
          body: form,
        });
        setUrl(result.url);
        log("SHARE");
        return;
      }
      if (action === "SHARE") {
        const result = await shareImage(model);
        if (result === "cancelled") return;
        toast(
          result === "copied"
            ? l(
                "Image copied. Paste it into WhatsApp.",
                "படம் நகலெடுக்கப்பட்டது. WhatsApp-ல் ஒட்டவும்.",
              )
            : result === "downloaded"
              ? l(
                  "Image downloaded. Attach this file in WhatsApp.",
                  "படம் சேமிக்கப்பட்டது. WhatsApp-ல் இணைக்கவும்.",
                )
              : l("Image shared.", "படம் பகிரப்பட்டது."),
        );
      } else if (action === "PRINT") {
        await printCanvas(renderSheetToCanvas(model, {}), model);
      } else {
        download(await makeFile(model, action));
        toast(l("Print sheet downloaded.", "அச்சுத் தாள் சேமிக்கப்பட்டது."));
      }
      log(action);
      setDialog(null);
    } catch {
      toast(
        l(
          "Could not finish. Your photos are still here. Try again.",
          "முடிக்க இயலவில்லை. படங்கள் இங்கே உள்ளன. மீண்டும் முயலவும்.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="action-bar">
        <Button
          variant="primary"
          disabled={!complete || busy}
          onClick={() => setDialog("download")}
        >
          <Download />
          {l("Download", "பதிவிறக்கு")}
          <ChevronDown size={14} />
        </Button>
        <Button disabled={!complete || busy} onClick={() => act("SHARE")}>
          <Share2 />
          {l("Share image", "படம் பகிர்")}
        </Button>
        <Button disabled={!complete || busy} onClick={() => act("PRINT")}>
          <Printer />
          {l("Print", "அச்சிடு")}
        </Button>
        <Button
          variant="quiet"
          disabled={!hasPhoto || busy}
          onClick={() => setDialog("clear")}
        >
          <Trash2 />
          {l("Clear all", "அழி")}
        </Button>
      </div>
      <details className="more">
        <summary>
          {l(
            "More print and sharing options",
            "மேலும் அச்சு மற்றும் பகிர்வு விருப்பங்கள்",
          )}
        </summary>
        <div className="button-row">
          <Button
            disabled={!connected || !complete || busy}
            onClick={() => {
              setUrl("");
              setDialog("link");
            }}
          >
            <Link2 />
            {l("Create temporary link", "தற்காலிக இணைப்பு உருவாக்கு")}
          </Button>
          <Button disabled={busy} onClick={() => act("TEST")}>
            <Ruler />
            {l("Test print grid", "சோதனை அச்சு")}
          </Button>
        </div>
        <p>
          {l(
            "For printing, set margins to None and scale to 100%.",
            "அச்சிட ஓர இடைவெளி None, அளவு 100% என அமைக்கவும்.",
          )}
        </p>
      </details>
      {dialog === "download" && (
        <Dialog
          title={l("Download sheet", "தாள் பதிவிறக்கம்")}
          onClose={() => !busy && setDialog(null)}
        >
          {(["JPEG", "PNG", "PDF"] as const).map((f) => (
            <Button key={f} disabled={busy} onClick={() => act(f)}>
              <Download />
              {f}
            </Button>
          ))}
        </Dialog>
      )}
      {dialog === "clear" && (
        <Dialog
          title={l("Clear these photos?", "இந்தப் படங்களை அழிக்கவா?")}
          onClose={() => setDialog(null)}
        >
          <p>
            {l(
              "This removes the current photos from the editor.",
              "தற்போதைய படங்கள் எடிட்டரிலிருந்து அகற்றப்படும்.",
            )}
          </p>
          <div className="button-row">
            <Button onClick={() => setDialog(null)}>
              {l("Cancel", "ரத்து")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                clear();
                setDialog(null);
              }}
            >
              {l("Clear photos", "படங்களை அழி")}
            </Button>
          </div>
        </Dialog>
      )}
      {dialog === "link" && (
        <Dialog
          title={l("Create temporary link", "தற்காலிக இணைப்பு உருவாக்கு")}
          onClose={() => !busy && setDialog(null)}
        >
          {url ? (
            <>
              <Field label={l("Sheet link", "தாள் இணைப்பு")}>
                <input
                  readOnly
                  value={url}
                  onFocus={(e) => e.target.select()}
                />
              </Field>
              <Button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    toast(l("Link copied.", "இணைப்பு நகலெடுக்கப்பட்டது."));
                  } catch {
                    toast(
                      l(
                        "Select and copy the link above.",
                        "மேலே உள்ள இணைப்பைத் தேர்ந்தெடுத்து நகலெடுக்கவும்.",
                      ),
                    );
                  }
                }}
              >
                <Copy />
                {l("Copy link", "இணைப்பை நகலெடு")}
              </Button>
              <Button asChild>
                <a href={url} target="_blank" rel="noreferrer">
                  <ExternalLink />
                  {l("Open sheet", "தாளைத் திற")}
                </a>
              </Button>
              {!mockMode && (
                <Button asChild>
                  <a
                    href={"https://wa.me/?text=" + encodeURIComponent(url)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp
                  </a>
                </Button>
              )}
            </>
          ) : (
            <>
              <p>
                {l(
                  "Anyone with the link can view the finished sheet until it expires. Aadhaar is sensitive.",
                  "காலாவதியாகும் வரை இணைப்பு உள்ளவர்கள் தாளைப் பார்க்கலாம். ஆதார் தகவல் தனிப்பட்டது.",
                )}
              </p>
              <p>
                {mockMode
                  ? l(
                      "Demo links work in this browser while this tab stays open.",
                      "இந்தத் தாவல் திறந்திருக்கும்போது இவ்வுலாவியில் மாதிரி இணைப்பு இயங்கும்.",
                    )
                  : l(
                      "Confirm to upload the finished sheet to the server for the selected time.",
                      "தேர்ந்தெடுத்த நேரத்திற்குத் தாளைச் சேவையகத்தில் பதிவேற்ற உறுதிப்படுத்தவும்.",
                    )}
              </p>
              <Field label={l("Expires after (hours)", "காலாவதி (மணிநேரம்)")}>
                <input
                  type="number"
                  min={1}
                  max={72}
                  value={ttl}
                  onChange={(e) => setTtl(Number(e.target.value))}
                />
              </Field>
              <Button
                variant="primary"
                disabled={
                  busy ||
                  !connected ||
                  ttl < 1 ||
                  ttl > 72 ||
                  !Number.isInteger(ttl)
                }
                onClick={() => act("LINK")}
              >
                {l("Confirm and create link", "உறுதிசெய்து இணைப்பை உருவாக்கு")}
              </Button>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
