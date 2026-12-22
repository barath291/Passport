"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Cropper from "react-easy-crop";
import { useIsFetching } from "@tanstack/react-query";
import {
  Upload,
  SlidersHorizontal,
  RotateCw,
  ArrowLeftRight,
  RotateCcw,
  ChevronDown,
  ScanFace,
  ShieldCheck,
} from "lucide-react";
import { useText, useStudio } from "@/components/layout/provider";
import { Button } from "@/components/ui/button";
import { Field, Numeric, Toggle } from "./fields";
import { DropZone } from "@/components/upload/drop-zone";
import { SheetPreview } from "@/components/preview/sheet";
import { Actions } from "@/components/actions/bar";
import { useEditor, type Slot } from "@/store/editor";
import {
  dimensions,
  type Crop,
  type Model,
  type Picture,
} from "@/lib/export/render";
import type { Paper, Layout, Service, Settings } from "@/lib/api/contract";
import type { Photo } from "@/lib/image";
import { autoCropCard } from "@/lib/image/card-crop";
import { removePortraitBackground } from "@/lib/image/background";
const defaultTrim = { zoom: 1, x: 0.5, y: 0.5 };
type Trim = typeof defaultTrim;
const passportBackgrounds = [
  { hex: "#ffffff", en: "White", ta: "வெள்ளை" },
  { hex: "#bfe3ff", en: "Sky blue", ta: "வான் நீலம்" },
  { hex: "#1d4ed8", en: "Royal blue", ta: "அடர் நீலம்" },
  { hex: "#e5e7eb", en: "Light grey", ta: "வெளிர் சாம்பல்" },
  { hex: "#dc2626", en: "Red", ta: "சிவப்பு" },
] as const;
function picture(photo: Photo | null, angle: number, trim: Trim): Picture {
  const pic = { photo, angle };
  if (trim.zoom === 1) return pic;
  const box = dimensions(pic),
    width = box.width / trim.zoom,
    height = box.height / trim.zoom;
  return {
    ...pic,
    crop: {
      width,
      height,
      x: (box.width - width) * trim.x,
      y: (box.height - height) * trim.y,
    },
  };
}
function EditorBody({
  service,
  settings,
}: {
  service: Service;
  settings: Settings;
}) {
  const l = useText(),
    lRef = useRef(l),
    { toast } = useStudio(),
    passport = service === "PASSPORT",
    store = useEditor();
  lRef.current = l;
  const [paper, setPaper] = useState<Paper>(settings.defaultPaper),
    [layout, setLayout] = useState<Layout>(settings.aadhaarLayout),
    [margin, setMargin] = useState(settings.marginMm),
    [gap, setGap] = useState(settings.gapMm),
    [size, setSize] = useState(100),
    [white, setWhite] = useState(settings.whiteBackground),
    [actual, setActual] = useState(false),
    [copies, setCopies] = useState(settings.passportCopies),
    [cut, setCut] = useState(settings.showCutLines),
    [border, setBorder] = useState(false),
    [feed, setFeed] = useState(settings.rotateForPortraitFeed);
  const [angles, setAngles] = useState({ front: 0, back: 0, portrait: 0 }),
    [trims, setTrims] = useState({ front: defaultTrim, back: defaultTrim }),
    [guide, setGuide] = useState(true),
    [zoom, setZoom] = useState(1),
    [cropRevision, setCropRevision] = useState(0),
    [uploadRevision, setUploadRevision] = useState(0),
    [pan, setPan] = useState({ x: 0, y: 0 }),
    [crop, setCrop] = useState<Crop | null>(null),
    [removeBg, setRemoveBg] = useState(false),
    [bgColor, setBgColor] = useState("#ffffff"),
    [cutout, setCutout] = useState<Photo | null>(null),
    [removingBg, setRemovingBg] = useState(false),
    [autoCrop, setAutoCrop] = useState({ front: false, back: false }),
    [cropped, setCropped] = useState<{
      front: Photo | null;
      back: Photo | null;
    }>({ front: null, back: null }),
    [cropping, setCropping] = useState({ front: false, back: false }),
    [cropFailed, setCropFailed] = useState({ front: false, back: false }),
    [controls, setControls] = useState(true);
  useEffect(() => {
    setControls(window.matchMedia("(min-width: 720px)").matches);
    return () =>
      useEditor.getState().clear(passport ? ["portrait"] : ["front", "back"]);
  }, [passport]);
  useEffect(() => {
    return () => {
      if (cutout) URL.revokeObjectURL(cutout.url);
    };
  }, [cutout]);
  useEffect(() => {
    const slots = [
      ["front", store.front, autoCrop.front],
      ["back", store.back, autoCrop.back],
    ] as const;
    if (passport) {
      setCropped((prev) => {
        if (prev.front) URL.revokeObjectURL(prev.front.url);
        if (prev.back) URL.revokeObjectURL(prev.back.url);
        return prev.front || prev.back ? { front: null, back: null } : prev;
      });
      setCropping({ front: false, back: false });
      setCropFailed({ front: false, back: false });
      return;
    }
    let cancelled = false;
    for (const [slot, photo, enabled] of slots) {
      if (!photo || !enabled) {
        setCropped((prev) => {
          if (prev[slot]) URL.revokeObjectURL(prev[slot].url);
          return prev[slot] ? { ...prev, [slot]: null } : prev;
        });
        setCropping((prev) =>
          prev[slot] ? { ...prev, [slot]: false } : prev,
        );
        setCropFailed((prev) =>
          prev[slot] ? { ...prev, [slot]: false } : prev,
        );
        continue;
      }
      setCropping((prev) => ({ ...prev, [slot]: true }));
      setCropFailed((prev) => ({ ...prev, [slot]: false }));
      autoCropCard(photo)
        .then((next) => {
          if (cancelled) {
            if (next) URL.revokeObjectURL(next.url);
            return;
          }
          setCropped((prev) => {
            if (prev[slot]) URL.revokeObjectURL(prev[slot].url);
            return { ...prev, [slot]: next };
          });
          setCropping((prev) => ({ ...prev, [slot]: false }));
          setCropFailed((prev) => ({ ...prev, [slot]: !next }));
        })
        .catch(() => {
          if (cancelled) return;
          setCropping((prev) => ({ ...prev, [slot]: false }));
          setCropFailed((prev) => ({ ...prev, [slot]: true }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [passport, store.front, store.back, autoCrop.front, autoCrop.back]);
  useEffect(() => {
    if (!passport || !removeBg || !store.portrait) {
      setCutout(null);
      setRemovingBg(false);
      return;
    }
    let cancelled = false;
    setRemovingBg(true);
    removePortraitBackground(store.portrait)
      .then((next) => {
        if (cancelled) {
          URL.revokeObjectURL(next.url);
          return;
        }
        setCutout(next);
        setRemovingBg(false);
      })
      .catch(() => {
        if (cancelled) return;
        setRemovingBg(false);
        setRemoveBg(false);
        toast(
          lRef.current(
            "Could not remove the photo background.",
            "படத்தின் பின்னணியை நீக்க இயலவில்லை.",
          ),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [passport, removeBg, store.portrait, toast]);
  const resetCrop = () => {
    setCropRevision((revision) => revision + 1);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCrop(null);
  };
  function rotate(slot: Slot) {
    setAngles((a) => ({ ...a, [slot]: (a[slot] + 90) % 360 }));
    if (slot === "portrait") resetCrop();
  }
  function put(slot: Slot, p: Photo) {
    store.put(slot, p);
    setAngles((a) => ({ ...a, [slot]: 0 }));
    if (slot === "portrait") {
      setCutout(null);
      resetCrop();
    } else {
      setTrims((v) => ({ ...v, [slot]: defaultTrim }));
      setCropFailed((v) => ({ ...v, [slot]: false }));
    }
  }
  function resetToFullPhotos() {
    setAutoCrop({ front: false, back: false });
    setCropFailed({ front: false, back: false });
    setTrims({ front: defaultTrim, back: defaultTrim });
  }
  function reset() {
    setPaper(settings.defaultPaper);
    setLayout(settings.aadhaarLayout);
    setMargin(settings.marginMm);
    setGap(settings.gapMm);
    setSize(100);
    setWhite(settings.whiteBackground);
    setActual(false);
    setCopies(settings.passportCopies);
    setCut(settings.showCutLines);
    setBorder(false);
    setFeed(settings.rotateForPortraitFeed);
    setAngles({ front: 0, back: 0, portrait: 0 });
    setTrims({ front: defaultTrim, back: defaultTrim });
    setAutoCrop({ front: false, back: false });
    setCropFailed({ front: false, back: false });
    setRemoveBg(false);
    setBgColor("#ffffff");
    setCutout(null);
    resetCrop();
    setGuide(true);
  }
  function clear() {
    setUploadRevision((revision) => revision + 1);
    store.clear(passport ? ["portrait"] : ["front", "back"]);
    reset();
  }
  const frontPhoto =
    autoCrop.front && cropped.front ? cropped.front : store.front;
  const backPhoto = autoCrop.back && cropped.back ? cropped.back : store.back;
  const model: Model = useMemo(
    () => ({
      service,
      paper,
      layout,
      copies,
      front: picture(frontPhoto, angles.front, trims.front),
      back: picture(backPhoto, angles.back, trims.back),
      portrait: {
        photo: removeBg && cutout ? cutout : store.portrait,
        angle: angles.portrait,
        crop,
        backgroundColor: removeBg && cutout ? bgColor : null,
      },
      marginMm: margin,
      gapMm: gap,
      scale: size,
      actualSize: paper === "A4" && actual,
      white,
      border,
      cutLines: cut,
      portraitFeed: feed,
    }),
    [
      service,
      paper,
      layout,
      copies,
      frontPhoto,
      backPhoto,
      store.portrait,
      cutout,
      removeBg,
      bgColor,
      angles,
      trims,
      crop,
      margin,
      gap,
      size,
      actual,
      white,
      border,
      cut,
      feed,
    ],
  );
  const frontLabel = l("Front photo", "முன்பக்கப் படம்"),
    backLabel = l("Back photo", "பின்பக்கப் படம்");
  const complete = passport
    ? !!store.portrait && !!crop && (!removeBg || !!cutout)
    : !!store.front && !!store.back;
  return (
    <div className="editor-layout">
      <div className="editor-inputs">
        <section className="panel">
          <div className="panel-title">
            <h2>
              <Upload />
              {l("Source photos", "மூலப் படங்கள்")}
            </h2>
          </div>
          <div className="panel-body" key={uploadRevision}>
            <div className={passport ? "" : "upload-pair"}>
              {passport ? (
                <DropZone
                  label={l("Portrait photo", "முகப் படம்")}
                  photo={store.portrait}
                  onPhoto={(p) => put("portrait", p)}
                />
              ) : (
                <>
                  <DropZone
                    label={frontLabel}
                    photo={store.front}
                    onPhoto={(p) => put("front", p)}
                  />
                  <DropZone
                    label={backLabel}
                    photo={store.back}
                    onPhoto={(p) => put("back", p)}
                  />
                </>
              )}
            </div>
            <p className="hint">
              JPG, PNG, WebP, HEIC ·{" "}
              {l("Up to 25 MB each", "ஒவ்வொன்றும் 25 MB வரை")}
            </p>
            {!passport && (store.front || store.back) && (
              <div className="button-row">
                <Button disabled={!store.front} onClick={() => rotate("front")}>
                  <RotateCw />
                  {l("Front", "முன்")}
                </Button>
                <Button disabled={!store.back} onClick={() => rotate("back")}>
                  <RotateCw />
                  {l("Back", "பின்")}
                </Button>
                <Button
                  onClick={() => {
                    store.swap();
                    setAngles((a) => ({ ...a, front: a.back, back: a.front }));
                    setTrims((t) => ({ front: t.back, back: t.front }));
                    setAutoCrop((v) => ({ front: v.back, back: v.front }));
                    setCropFailed((v) => ({ front: v.back, back: v.front }));
                  }}
                >
                  <ArrowLeftRight />
                  {l("Swap", "இடமாற்று")}
                </Button>
              </div>
            )}
            {!passport && (store.front || store.back) && (
              <div className="bg-controls">
                <Toggle
                  label={l(
                    "Trim background (optional)",
                    "பின்னணியை வெட்டு (விருப்பம்)",
                  )}
                  value={autoCrop.front || autoCrop.back}
                  onChange={(v) => setAutoCrop({ front: v, back: v })}
                />
                {(cropping.front || cropping.back) && (
                  <p className="bg-status" role="status">
                    {l(
                      "Detecting card edges…",
                      "அட்டை ஓரங்களைக் கண்டறிகிறது…",
                    )}
                  </p>
                )}
                {!cropping.front &&
                  !cropping.back &&
                  ((autoCrop.front && cropFailed.front) ||
                    (autoCrop.back && cropFailed.back)) && (
                    <p className="bg-status" role="status">
                      {l(
                        "Couldn't detect card edges",
                        "அட்டை ஓரங்களைக் கண்டறிய முடியவில்லை",
                      )}
                    </p>
                  )}
                <Button onClick={resetToFullPhotos}>
                  <RotateCcw />
                  {l("Reset to full photo", "முழுப் படத்திற்கு மீட்டமை")}
                </Button>
              </div>
            )}
          </div>
        </section>
        {passport && store.portrait && (
          <section className="panel">
            <div className="panel-title">
              <h2>
                <ScanFace />
                {l("Crop portrait", "முகப்படம் வெட்டு")}
              </h2>
              <span>35 × 45 mm</span>
            </div>
            <div className="panel-body">
              <div className="crop-stage">
                <Cropper
                  key={cropRevision}
                  image={
                    removeBg && cutout ? cutout.url : store.portrait.url
                  }
                  crop={pan}
                  zoom={zoom}
                  rotation={angles.portrait}
                  aspect={35 / 45}
                  onCropChange={setPan}
                  onZoomChange={setZoom}
                  onCropComplete={(_, px) => setCrop(px)}
                  showGrid={false}
                  style={
                    removeBg && cutout
                      ? { containerStyle: { background: bgColor } }
                      : undefined
                  }
                />
                {guide && <div className="face-guide" />}
              </div>
              <Field label={l("Zoom", "பெரிதாக்கு")}>
                <input
                  type="range"
                  min="1"
                  max="3"
                  step=".01"
                  value={zoom}
                  onChange={(e) => setZoom(+e.target.value)}
                />
              </Field>
              <div className="button-row">
                <Button onClick={() => rotate("portrait")}>
                  <RotateCw />
                  90°
                </Button>
                <Toggle
                  label={l("Face guide", "முக வழிகாட்டி")}
                  value={guide}
                  onChange={setGuide}
                />
              </div>
              <div className="bg-controls">
                <Toggle
                  label={l("Remove background", "பின்னணியை நீக்கு")}
                  value={removeBg}
                  onChange={setRemoveBg}
                />
                {removingBg && (
                  <p className="bg-status" role="status">
                    {l(
                      "Removing background on this device…",
                      "இச்சாதனத்திலேயே பின்னணியை நீக்குகிறது…",
                    )}
                  </p>
                )}
                {removeBg && (
                  <div className="bg-palette">
                    <span className="bg-palette-label">
                      {l("Background color", "பின்னணி நிறம்")}
                    </span>
                    <div className="swatch-row">
                      {passportBackgrounds.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          className="swatch"
                          style={{ backgroundColor: swatch.hex }}
                          aria-label={l(swatch.en, swatch.ta)}
                          aria-pressed={
                            bgColor.toLowerCase() === swatch.hex
                          }
                          title={l(swatch.en, swatch.ta)}
                          onClick={() => setBgColor(swatch.hex)}
                        />
                      ))}
                      <label className="color-picker">
                        <input
                          type="color"
                          aria-label={l(
                            "Custom background color",
                            "விருப்ப பின்னணி நிறம்",
                          )}
                          value={bgColor}
                          onChange={(e) => setBgColor(e.target.value)}
                        />
                        <span>{l("Custom", "விருப்பம்")}</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
        <section className="panel">
          <button
            className="panel-title full"
            onClick={() => setControls(!controls)}
            aria-expanded={controls}
          >
            <h2>
              <SlidersHorizontal />
              {l("Sheet controls", "தாள் அமைப்புகள்")}
            </h2>
            <ChevronDown
              size={18}
              style={{ transform: controls ? "rotate(180deg)" : undefined }}
            />
          </button>
          {controls && (
            <div className="panel-body controls">
              <Field label={l("Paper size", "தாள் அளவு")}>
                <select
                  value={paper}
                  onChange={(e) => {
                    const p = e.target.value as Paper;
                    setPaper(p);
                    if (p === "4X6") setCopies((c) => Math.min(8, c));
                  }}
                >
                  <option value="4X6">4 × 6″</option>
                  <option value="A4">A4</option>
                </select>
              </Field>
              {passport ? (
                <Numeric
                  label={l("Copies", "பிரதிகள்")}
                  value={copies}
                  min={1}
                  max={paper === "A4" ? 32 : 8}
                  onChange={(v) => setCopies(Math.floor(v))}
                />
              ) : (
                <>
                  <Field label={l("Layout", "அமைப்பு")}>
                    <select
                      value={layout}
                      onChange={(e) => setLayout(e.target.value as Layout)}
                    >
                      <option value="SIDE_BY_SIDE">
                        {l("Side by side", "அருகருகே")}
                      </option>
                      <option value="TOP_BOTTOM">
                        {l("Top and bottom", "மேல் மற்றும் கீழ்")}
                      </option>
                    </select>
                  </Field>
                  <Field
                    label={l("Image size", "பட அளவு") + " · " + size + "%"}
                  >
                    <input
                      type="range"
                      min="50"
                      max="100"
                      value={size}
                      onChange={(e) => setSize(+e.target.value)}
                    />
                  </Field>
                  {paper === "A4" && (
                    <Toggle
                      label={l(
                        "Actual card size (85.6 × 54 mm)",
                        "அசல் அட்டை அளவு (85.6 × 54 mm)",
                      )}
                      value={actual}
                      onChange={setActual}
                    />
                  )}
                </>
              )}
              <div className="two-fields">
                <Numeric
                  label={l("Margin (mm)", "ஓரம் (mm)")}
                  value={margin}
                  onChange={setMargin}
                />
                <Numeric
                  label={l("Gap (mm)", "இடைவெளி (mm)")}
                  value={gap}
                  onChange={setGap}
                />
              </div>
              {passport && (
                <>
                  <Toggle
                    label={l("Photo border", "பட எல்லை")}
                    value={border}
                    onChange={setBorder}
                  />
                  <Toggle
                    label={l("Cut lines", "வெட்டுக் குறிகள்")}
                    value={cut}
                    onChange={setCut}
                  />
                </>
              )}
              <Toggle
                label={l("White background", "வெள்ளைப் பின்னணி")}
                value={white}
                onChange={setWhite}
              />
              {paper === "4X6" && (
                <Toggle
                  label={l(
                    "Rotate for portrait feed",
                    "செங்குத்து அச்சுக்கு சுழற்று",
                  )}
                  value={feed}
                  onChange={setFeed}
                />
              )}
              {!passport &&
                (["front", "back"] as const).map(
                  (slot) =>
                    store[slot] && (
                      <details className="trim" key={slot}>
                        <summary>
                          {l("Adjust", "சரிசெய்")} ·{" "}
                          {slot === "front" ? frontLabel : backLabel}
                        </summary>
                        <Toggle
                          label={l("Trim this side", "இப்பக்கத்தை வெட்டு")}
                          value={autoCrop[slot]}
                          onChange={(v) =>
                            setAutoCrop((prev) => ({ ...prev, [slot]: v }))
                          }
                        />
                        <Field label={l("Trim edges (zoom)", "ஓரங்களை வெட்டு")}>
                          <input
                            type="range"
                            min="1"
                            max="3"
                            step=".01"
                            value={trims[slot].zoom}
                            onChange={(e) =>
                              setTrims((v) => ({
                                ...v,
                                [slot]: { ...v[slot], zoom: +e.target.value },
                              }))
                            }
                          />
                        </Field>
                        {(["x", "y"] as const).map((axis) => (
                          <Field
                            key={axis}
                            label={
                              axis === "x"
                                ? l("Horizontal position", "கிடைமட்ட நிலை")
                                : l("Vertical position", "செங்குத்து நிலை")
                            }
                          >
                            <input
                              type="range"
                              min="0"
                              max="1"
                              step=".01"
                              disabled={trims[slot].zoom === 1}
                              value={trims[slot][axis]}
                              onChange={(e) =>
                                setTrims((v) => ({
                                  ...v,
                                  [slot]: {
                                    ...v[slot],
                                    [axis]: +e.target.value,
                                  },
                                }))
                              }
                            />
                          </Field>
                        ))}
                        <Button
                          onClick={() => {
                            setTrims((v) => ({ ...v, [slot]: defaultTrim }));
                            setAutoCrop((v) => ({ ...v, [slot]: false }));
                            setCropFailed((v) => ({ ...v, [slot]: false }));
                          }}
                        >
                          {l("Reset side", "பக்கத்தை மீட்டமை")}
                        </Button>
                      </details>
                    ),
                )}
              <Button onClick={reset}>
                <RotateCcw />
                {l("Reset controls", "அமைப்புகளை மீட்டமை")}
              </Button>
            </div>
          )}
        </section>
      </div>
      <div className="editor-output">
        <SheetPreview model={model} />
        <Actions
          model={model}
          complete={complete}
          hasPhoto={passport ? !!store.portrait : !!store.front || !!store.back}
          clear={clear}
        />
      </div>
    </div>
  );
}
export function Editor({ service }: { service: Service }) {
  const l = useText(),
    { settings, ready } = useStudio(),
    fetching = useIsFetching({ queryKey: ["settings"] });
  const [initial, setInitial] = useState<Settings | null>(null);
  useEffect(() => {
    if (ready && !fetching && !initial) setInitial(settings);
  }, [ready, fetching, settings, initial]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {service === "AADHAAR"
              ? l("Aadhaar front & back", "ஆதார் முன் & பின்")
              : l("Passport photo", "பாஸ்போர்ட் படம்")}
          </h1>
          <p>
            {service === "AADHAAR"
              ? l(
                  "Place both sides on one print-ready sheet.",
                  "இரு பக்கங்களையும் ஒரே அச்சுத் தாளில் அமைக்கவும்.",
                )
              : l(
                  "Crop a portrait and arrange true-size copies for printing.",
                  "முகப்படத்தை வெட்டி அசல் அளவிலான பிரதிகளை அமைக்கவும்.",
                )}
          </p>
        </div>
        <span className="privacy-chip">
          <ShieldCheck size={16} />
          {l("On-device editing", "சாதனத்திலேயே திருத்தம்")}
        </span>
      </div>
      {initial ? (
        <EditorBody service={service} settings={initial} />
      ) : (
        <div className="skeleton" />
      )}
    </>
  );
}
