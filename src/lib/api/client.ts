import { z } from "zod";
import {
  defaults,
  mockMode,
  settingsSchema,
  jobInputSchema,
  jobSchema,
  type JobInput,
} from "./contract";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string")
    headers.set("Content-Type", "application/json");
  const response = await fetch("/api" + path, {
    ...init,
    headers,
    credentials: "same-origin",
    cache: "no-store",
    signal: init.signal ?? AbortSignal.timeout(6500),
  });
  if (!response.ok) {
    const json = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      json?.error?.message ?? "Service unavailable",
    );
  }
  return schema.parse(
    response.status === 204 ? undefined : await response.json(),
  );
}
const storagePrefix = mockMode ? "ps.demo." : "ps.shop.";
export function readLocal(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(storagePrefix + key) ?? "null");
  } catch {
    return null;
  }
}
export function saveLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(storagePrefix + key, JSON.stringify(value));
  } catch {
    /* Storage may be disabled. */
  }
}
export const savedSettings = () => {
  const parsed = settingsSchema.safeParse(readLocal("settings"));
  return parsed.success ? parsed.data : defaults;
};
const queued = z.array(
  z.object({
    job: jobInputSchema,
    at: z.number(),
    attempt: z.number(),
    retryAt: z.number(),
  }),
);
const readQueue = () => queued.safeParse(readLocal("queue")).data ?? [];
export function enqueue(job: JobInput) {
  const now = Date.now();
  saveLocal(
    "queue",
    [
      ...readQueue(),
      { job: jobInputSchema.parse(job), at: now, attempt: 0, retryAt: now },
    ].slice(-500),
  );
}
let draining = false;
export async function flushJobs() {
  if (draining || !navigator.onLine) return false;
  draining = true;
  let changed = false;
  try {
    for (const item of readQueue()) {
      const id = item.job.clientId;
      const remove = () =>
        saveLocal(
          "queue",
          readQueue().filter((i) => i.job.clientId !== id),
        );
      if (Date.now() - item.at > 7 * 86400000) {
        remove();
        continue;
      }
      if (item.retryAt > Date.now()) continue;
      try {
        await request("/jobs", jobSchema, {
          method: "POST",
          body: JSON.stringify(item.job),
        });
        remove();
        changed = true;
      } catch (error) {
        if (
          error instanceof ApiError &&
          [400, 403, 422].includes(error.status)
        ) {
          remove();
          continue;
        }
        saveLocal(
          "queue",
          readQueue().map((i) =>
            i.job.clientId === id
              ? {
                  ...i,
                  attempt: i.attempt + 1,
                  retryAt:
                    Date.now() +
                    Math.min(300000, 1000 * 2 ** Math.min(9, i.attempt)),
                }
              : i,
          ),
        );
        break;
      }
    }
  } finally {
    draining = false;
  }
  return changed;
}
