"use client";
import { useState } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Mark, Tools } from "@/components/layout/shell";
import { useStudio, useText } from "@/components/layout/provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/controls/fields";
import { request, saveLocal, ApiError } from "@/lib/api/client";
import { mockMode, ownerSchema } from "@/lib/api/contract";
export default function Login() {
  const l = useText(),
    { ready } = useStudio(),
    [username, setUsername] = useState(mockMode ? "owner" : ""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request("/auth/login", ownerSchema, {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      saveLocal("signedOut", false);
      location.assign("/dashboard");
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 401
          ? l(
              "Check your username and password.",
              "பெயர் மற்றும் கடவுச்சொல்லைச் சரிபார்க்கவும்.",
            )
          : l("Reconnect to sign in.", "உள்நுழைய இணையத்தை இணைக்கவும்."),
      );
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <header>
        <span className="brand">
          <Mark />
          Print Studio
        </span>
        <Tools />
      </header>
      <div className="login-card">
        <span className="stat-icon green">
          <LockKeyhole />
        </span>
        <h1>{l("Owner sign in", "உரிமையாளர் உள்நுழைவு")}</h1>
        <p>
          {l(
            "Open your print workspace.",
            "உங்கள் அச்சுப் பணியிடத்தைத் திறக்கவும்.",
          )}
        </p>
        <form className="controls" onSubmit={login}>
          <Field label={l("Username", "பயனர் பெயர்")}>
            <input
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label={l("Password", "கடவுச்சொல்")}>
            <input
              autoComplete="current-password"
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && <p role="alert">{error}</p>}
          <Button variant="primary" disabled={!ready || busy}>
            {l("Sign in", "உள்நுழை")}
            <ArrowRight />
          </Button>
        </form>
        {mockMode && (
          <p className="demo-note">
            {l("Demo sign-in", "மாதிரி உள்நுழைவு")} · <b>owner</b> /{" "}
            <b>studio1234</b>
          </p>
        )}
      </div>
    </main>
  );
}
