import { setupWorker } from "msw/browser";
import { http, HttpResponse } from "msw";
import {
  jobInputSchema,
  jobSchema,
  localDate,
  settingsSchema,
  type Job,
} from "@/lib/api/contract";
import { readLocal, saveLocal, savedSettings } from "@/lib/api/client";
import { z } from "zod";
const credentialSchema = z.object({ salt: z.string(), verifier: z.string() });
async function passwordVerifier(value: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(value),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: new TextEncoder().encode(salt),
      iterations: 210000,
    },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
async function matchesPassword(value: string) {
  const credential = credentialSchema.safeParse(readLocal("ownerCredential"));
  return credential.success
    ? credential.data.verifier ===
        (await passwordVerifier(value, credential.data.salt))
    : value === "studio1234";
}
const shares = new Map<string, { file: Blob; expires: number }>();
const user = () => ({
  user: {
    id: "demo-owner",
    username: "owner",
    shopName: savedSettings().shopName,
  },
});
const empty = () => new HttpResponse(null, { status: 204 });
const error = (status: number, code: string, message: string) =>
  HttpResponse.json({ error: { code, message, details: [] } }, { status });
const denied = () =>
  error(401, "UNAUTHORIZED", "Check the owner name and password.");
const expired = () =>
  error(404, "NOT_FOUND", "This link has expired or is unavailable.");
const invalid = () =>
  error(422, "VALIDATION_ERROR", "Check the values and try again.");
const signedOut = () => document.cookie.split("; ").includes("ps_demo=out");
function getJobs(): Job[] {
  const saved = z.array(jobSchema).safeParse(readLocal("demo.jobs"));
  if (saved.success) return saved.data;
  const jobs: Job[] = Array.from({ length: 4 }, (_, i) => {
    const service = i % 2 === 0 ? "AADHAAR" : "PASSPORT";
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    const now = Date.now();
    const time = new Date(
      date.getTime() + (now - date.getTime()) * (0.9 - i * 0.18),
    );
    return {
      id: crypto.randomUUID(),
      clientId: crypto.randomUUID(),
      service,
      paper: "4X6",
      layout: service === "AADHAAR" ? "SIDE_BY_SIDE" : "GRID",
      copies: service === "AADHAAR" ? 1 : 8,
      action: i === 0 ? "PDF" : i === 1 ? "PRINT" : "JPEG",
      amount: service === "AADHAAR" ? 20 : 50,
      createdAt: time.toISOString(),
    };
  });
  saveLocal("demo.jobs", jobs);
  return jobs;
}
// The preview link is shared only between open tabs on this origin.
const channel =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("ps-demo-shares")
    : null;
channel?.addEventListener("message", ({ data }) => {
  if (data?.type !== "read") return;
  const item = shares.get(data.id);
  if (item && item.expires > Date.now())
    channel.postMessage({ type: "result", id: data.id, file: item.file });
});
async function sharedBlob(id: string) {
  const own = shares.get(id);
  if (own && own.expires > Date.now()) return own.file;
  if (!channel) return null;
  return new Promise<Blob | null>((resolve) => {
    const finish = (file: Blob | null) => {
      clearTimeout(timer);
      channel.removeEventListener("message", listen);
      resolve(file);
    };
    const listen = (e: MessageEvent) => {
      if (e.data?.type === "result" && e.data.id === id) finish(e.data.file);
    };
    const timer = setTimeout(() => finish(null), 650);
    channel.addEventListener("message", listen);
    channel.postMessage({ type: "read", id });
  });
}
const worker = setupWorker(
  http.all("/api/*", ({ request }) => {
    const path = new URL(request.url).pathname;
    if (signedOut() && path !== "/api/auth/login" && !path.endsWith("/image"))
      return denied();
  }),
  http.get("/api/auth/me", () => HttpResponse.json(user())),
  http.post("/api/auth/login", async ({ request }) => {
    const p = (await request.json()) as Record<string, string>;
    if (p.username !== "owner" || !(await matchesPassword(p.password)))
      return denied();
    document.cookie = "ps_demo=in; Path=/; SameSite=Lax";
    return HttpResponse.json(user());
  }),
  http.post("/api/auth/logout", () => {
    document.cookie = "ps_demo=out; Path=/; SameSite=Lax";
    return empty();
  }),
  http.post("/api/auth/change-password", async ({ request }) => {
    const p = (await request.json()) as Record<string, string>;
    if (!(await matchesPassword(p.currentPassword))) return denied();
    if (!p.newPassword || p.newPassword.length < 8) return invalid();
    const salt = crypto.randomUUID();
    saveLocal("ownerCredential", {
      salt,
      verifier: await passwordVerifier(p.newPassword, salt),
    });
    return empty();
  }),
  http.get("/api/settings", () => HttpResponse.json(savedSettings())),
  http.put("/api/settings", async ({ request }) => {
    const result = settingsSchema.safeParse({
      ...savedSettings(),
      ...((await request.json()) as object),
    });
    if (!result.success) return invalid();
    saveLocal("settings", result.data);
    return HttpResponse.json(result.data);
  }),
  http.get("/api/jobs/summary", ({ request }) => {
    const n = Math.max(
      1,
      Math.min(365, Number(new URL(request.url).searchParams.get("days") ?? 7)),
    );
    const jobs = getJobs();
    const days = Array.from({ length: n }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - n + 1 + i);
      const date = localDate(d);
      const rows = jobs.filter(
        (j) => localDate(new Date(j.createdAt)) === date,
      );
      return {
        date,
        aadhaar: rows.filter((j) => j.service === "AADHAAR").length,
        passport: rows.filter((j) => j.service === "PASSPORT").length,
        revenue: rows.reduce((a, j) => a + (j.amount ?? 0), 0),
      };
    });
    return HttpResponse.json({
      days,
      totals: days.reduce(
        (a, d) => ({
          aadhaar: a.aadhaar + d.aadhaar,
          passport: a.passport + d.passport,
          revenue: a.revenue + d.revenue,
        }),
        { aadhaar: 0, passport: 0, revenue: 0 },
      ),
    });
  }),
  http.get("/api/jobs", ({ request }) => {
    const q = new URL(request.url).searchParams;
    const rows = getJobs().filter(
      (j) =>
        (!q.get("from") || j.createdAt >= q.get("from")!) &&
        (!q.get("to") || j.createdAt <= q.get("to")!) &&
        (!q.get("service") || j.service === q.get("service")),
    );
    const start = q.get("cursor")
      ? rows.findIndex((j) => j.id === q.get("cursor")) + 1
      : 0;
    const limit = Math.max(1, Number(q.get("limit") ?? 30));
    const jobs = rows.slice(start, start + limit);
    return HttpResponse.json({
      jobs,
      nextCursor: start + limit < rows.length ? jobs.at(-1)?.id : null,
    });
  }),
  http.post("/api/jobs", async ({ request }) => {
    const p = jobInputSchema.safeParse(await request.json());
    if (!p.success) return invalid();
    const rows = getJobs();
    const existing = rows.find((j) => j.clientId === p.data.clientId);
    if (existing) return HttpResponse.json(existing);
    const job = {
      ...p.data,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    saveLocal("demo.jobs", [job, ...rows]);
    return HttpResponse.json(job, { status: 201 });
  }),
  http.delete("/api/jobs", () => {
    saveLocal("demo.jobs", []);
    return empty();
  }),
  http.delete("/api/jobs/:id", ({ params }) => {
    saveLocal(
      "demo.jobs",
      getJobs().filter((j) => j.id !== params.id),
    );
    return empty();
  }),
  http.post("/api/shares", async ({ request }) => {
    const form = await request.formData();
    const file = form.get("file"),
      ttl = Number(form.get("ttlHours") ?? 24);
    if (
      !(file instanceof Blob) ||
      !["image/jpeg", "image/png"].includes(file.type) ||
      !Number.isInteger(ttl) ||
      ttl < 1 ||
      ttl > 72
    )
      return invalid();
    if (file.size > 8 * 1024 * 1024)
      return error(413, "PAYLOAD_TOO_LARGE", "Image exceeds 8 MB.");
    const id = crypto.randomUUID(),
      expires = Date.now() + ttl * 3600000;
    shares.set(id, { file, expires });
    setTimeout(() => shares.delete(id), ttl * 3600000);
    return HttpResponse.json(
      {
        id,
        url: location.origin + "/s/" + id,
        expiresAt: new Date(expires).toISOString(),
      },
      { status: 201 },
    );
  }),
  http.get("/api/shares/:id/image", async ({ params }) => {
    const file = await sharedBlob(String(params.id));
    return file
      ? new HttpResponse(file, {
          headers: { "Content-Type": file.type, "Cache-Control": "no-store" },
        })
      : expired();
  }),
  http.delete("/api/shares/:id", ({ params }) => {
    shares.delete(String(params.id));
    return empty();
  }),
);
export const startMocks = () =>
  worker.start({
    serviceWorker: {
      url:
        process.env.NODE_ENV === "development"
          ? "/studio-sw.js?dev=1"
          : "/studio-sw.js",
    },
    onUnhandledRequest: "bypass",
    quiet: true,
  });
