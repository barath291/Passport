"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  Store,
  SlidersHorizontal,
  IndianRupee,
  LockKeyhole,
  LogOut,
  Save,
} from "lucide-react";
import { useStudio, useText } from "@/components/layout/provider";
import { Field, Numeric, Toggle } from "@/components/controls/fields";
import { Button } from "@/components/ui/button";
import { ApiError, request, saveLocal } from "@/lib/api/client";
import { settingsSchema, type Settings } from "@/lib/api/contract";
import { useEditor } from "@/store/editor";
export default function Preferences() {
  const l = useText(),
    { settings, toast, ready, connected } = useStudio(),
    qc = useQueryClient(),
    [draft, setDraft] = useState<Settings | null>(null),
    [busy, setBusy] = useState(false),
    [current, setCurrent] = useState(""),
    [password, setPassword] = useState("");
  const data = draft ?? settings;
  function update<K extends keyof Settings>(k: K, v: Settings[K]) {
    setDraft({ ...data, [k]: v });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = settingsSchema.safeParse(data);
    if (!parsed.success) {
      toast(l("Check the highlighted values.", "மதிப்புகளைச் சரிபார்க்கவும்."));
      return;
    }
    setBusy(true);
    try {
      const saved = await request("/settings", settingsSchema, {
        method: "PUT",
        body: JSON.stringify(parsed.data),
      });
      saveLocal("settings", saved);
      qc.setQueryData(["settings"], saved);
      setDraft(null);
      toast(l("Shop settings saved.", "கடை அமைப்புகள் சேமிக்கப்பட்டன."));
    } catch {
      toast(
        l(
          "Could not save. Reconnect and try again.",
          "இணைப்பைச் சரிபார்த்து மீண்டும் முயலவும்.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function change(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await request("/auth/change-password", z.void(), {
        method: "POST",
        body: JSON.stringify({
          currentPassword: current,
          newPassword: password,
        }),
      });
      setCurrent("");
      setPassword("");
      toast(l("Password updated.", "கடவுச்சொல் மாற்றப்பட்டது."));
    } catch (e) {
      toast(
        e instanceof ApiError && e.status === 401
          ? l(
              "Check your current password.",
              "தற்போதைய கடவுச்சொல்லைச் சரிபார்க்கவும்.",
            )
          : l("Could not change password.", "கடவுச்சொல்லை மாற்ற இயலவில்லை."),
      );
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      await request("/auth/logout", z.void(), { method: "POST" });
      saveLocal("signedOut", true);
      useEditor.getState().clear(["front", "back", "portrait"]);
      qc.clear();
      location.assign("/login");
    } catch {
      setBusy(false);
      toast(l("Reconnect to sign out.", "வெளியேற இணையத்தை இணைக்கவும்."));
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{l("Settings", "அமைப்புகள்")}</h1>
          <p>
            {l(
              "Set up your shop and default print preferences.",
              "கடை விவரங்களையும் அச்சு முன்னமைவுகளையும் அமைக்கவும்.",
            )}
          </p>
        </div>
        <Button onClick={logout} disabled={busy || !connected}>
          <LogOut />
          {l("Sign out", "வெளியேறு")}
        </Button>
      </div>
      <form className="settings-grid" onSubmit={save}>
        <section className="panel">
          <div className="panel-title">
            <h2>
              <Store />
              {l("Shop details", "கடை விவரங்கள்")}
            </h2>
          </div>
          <div className="panel-body controls">
            <Field label={l("Shop name", "கடை பெயர்")}>
              <input
                required
                maxLength={100}
                value={data.shopName}
                onChange={(e) => update("shopName", e.target.value)}
              />
            </Field>
            <Field label={l("Phone number", "தொலைபேசி எண்")}>
              <input
                type="tel"
                maxLength={40}
                value={data.shopPhone ?? ""}
                onChange={(e) => update("shopPhone", e.target.value || null)}
              />
            </Field>
          </div>
          <div className="panel-title">
            <h2>
              <IndianRupee />
              {l("Service prices", "சேவை விலை")}
            </h2>
          </div>
          <div className="panel-body controls">
            {(["priceAadhaar", "pricePassport"] as const).map((k) => (
              <Field
                key={k}
                label={
                  k === "priceAadhaar"
                    ? l("Aadhaar sheet (₹)", "ஆதார் தாள் (₹)")
                    : l("Passport sheet (₹)", "பாஸ்போர்ட் தாள் (₹)")
                }
              >
                <input
                  type="number"
                  min="0"
                  step=".01"
                  placeholder="—"
                  value={data[k] ?? ""}
                  onChange={(e) =>
                    update(
                      k,
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                />
              </Field>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-title">
            <h2>
              <SlidersHorizontal />
              {l("Print defaults", "அச்சு முன்னமைவுகள்")}
            </h2>
          </div>
          <div className="panel-body controls">
            <div className="two-fields">
              <Field label={l("Default paper", "இயல்புத் தாள்")}>
                <select
                  value={data.defaultPaper}
                  onChange={(e) =>
                    update(
                      "defaultPaper",
                      e.target.value as Settings["defaultPaper"],
                    )
                  }
                >
                  <option value="4X6">4 × 6″</option>
                  <option value="A4">A4</option>
                </select>
              </Field>
              <Numeric
                label={l("Passport copies", "பாஸ்போர்ட் பிரதிகள்")}
                min={1}
                max={8}
                value={data.passportCopies}
                onChange={(v) => update("passportCopies", Math.floor(v))}
              />
            </div>
            <Field label={l("Aadhaar layout", "ஆதார் அமைப்பு")}>
              <select
                value={data.aadhaarLayout}
                onChange={(e) =>
                  update(
                    "aadhaarLayout",
                    e.target.value as Settings["aadhaarLayout"],
                  )
                }
              >
                <option value="SIDE_BY_SIDE">
                  {l("Side by side", "அருகருகே")}
                </option>
                <option value="TOP_BOTTOM">
                  {l("Top and bottom", "மேல் மற்றும் கீழ்")}
                </option>
              </select>
            </Field>
            <div className="two-fields">
              <Numeric
                label={l("Margin (mm)", "ஓரம் (mm)")}
                value={data.marginMm}
                onChange={(v) => update("marginMm", v)}
              />
              <Numeric
                label={l("Gap (mm)", "இடைவெளி (mm)")}
                value={data.gapMm}
                onChange={(v) => update("gapMm", v)}
              />
            </div>
            {(
              [
                ["showCutLines", l("Cut lines", "வெட்டுக் குறிகள்")],
                ["whiteBackground", l("White background", "வெள்ளைப் பின்னணி")],
                [
                  "rotateForPortraitFeed",
                  l("Rotate for portrait feed", "செங்குத்து அச்சுக்கு சுழற்று"),
                ],
                [
                  "autoClearAfterExport",
                  l("Clear photos after export", "சேமித்த பின் படங்களை அழி"),
                ],
              ] as const
            ).map(([key, label]) => (
              <Toggle
                key={key}
                label={label}
                value={data[key]}
                onChange={(v) => update(key, v)}
              />
            ))}
          </div>
        </section>
        <div className="settings-save">
          <Button variant="primary" disabled={!ready || !connected || busy}>
            <Save />
            {l("Save settings", "அமைப்புகளைச் சேமி")}
          </Button>
        </div>
      </form>
      <section className="panel password-panel">
        <div className="panel-title">
          <h2>
            <LockKeyhole />
            {l("Change password", "கடவுச்சொல்லை மாற்று")}
          </h2>
        </div>
        <form className="panel-body controls" onSubmit={change}>
          <div className="two-fields">
            <Field label={l("Current password", "தற்போதைய கடவுச்சொல்")}>
              <input
                required
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            </Field>
            <Field
              label={l(
                "New password (8+ characters)",
                "புதிய கடவுச்சொல் (8+ எழுத்துகள்)",
              )}
            >
              <input
                required
                minLength={8}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          </div>
          <Button disabled={!connected || busy}>
            {l("Change password", "கடவுச்சொல்லை மாற்று")}
          </Button>
        </form>
      </section>
    </>
  );
}
