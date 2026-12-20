"use client";
import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Trash2, Filter } from "lucide-react";
import { JobsTable, EmptyJobs } from "@/components/layout/dashboard";
import { useStudio, useText } from "@/components/layout/provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/controls/fields";
import { jobPageSchema, localDate } from "@/lib/api/contract";
import { request, saveLocal } from "@/lib/api/client";
export default function History() {
  const l = useText(),
    { toast, ready, connected } = useStudio(),
    qc = useQueryClient(),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [service, setService] = useState(""),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false);
  const query = useInfiniteQuery({
    queryKey: ["jobs", "history", from, to, service],
    initialPageParam: "",
    enabled: ready && connected,
    queryFn: ({ pageParam }) => {
      const q = new URLSearchParams({ limit: "30" });
      if (from) q.set("from", new Date(from + "T00:00:00").toISOString());
      if (to) q.set("to", new Date(to + "T23:59:59.999").toISOString());
      if (service) q.set("service", service);
      if (pageParam) q.set("cursor", pageParam);
      return request("/jobs?" + q, jobPageSchema);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((p) => p.jobs) ?? [],
    dates = Array.from(
      new Set(rows.map((j) => localDate(new Date(j.createdAt)))),
    );
  async function clear() {
    setBusy(true);
    try {
      await request("/jobs", z.void(), { method: "DELETE" });
      saveLocal("queue", []);
      await qc.invalidateQueries({ queryKey: ["jobs"] });
      setConfirm(false);
      toast(l("Job history cleared.", "வேலை வரலாறு அழிக்கப்பட்டது."));
    } catch {
      toast(
        l("Could not clear history. Try again.", "வரலாற்றை அழிக்க இயலவில்லை."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{l("Job history", "வேலை வரலாறு")}</h1>
          <p>
            {l(
              "Review past exports, shares and print jobs.",
              "முந்தைய சேமிப்புகள், பகிர்வுகள் மற்றும் அச்சு வேலைகளைப் பார்க்கவும்.",
            )}
          </p>
        </div>
        <Button disabled={!connected} onClick={() => setConfirm(true)}>
          <Trash2 />
          {l("Clear all", "அனைத்தையும் அழி")}
        </Button>
      </div>
      <section className="panel">
        <div className="panel-title">
          <h2>
            <Filter />
            {l("Filter jobs", "வேலைகளை வடிகட்டு")}
          </h2>
        </div>
        <div className="panel-body filters">
          <Field label={l("From", "தொடக்கம்")}>
            <input
              type="date"
              max={to || undefined}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label={l("To", "முடிவு")}>
            <input
              type="date"
              min={from || undefined}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
          <Field label={l("Service", "சேவை")}>
            <select
              value={service}
              onChange={(e) => setService(e.target.value)}
            >
              <option value="">{l("All services", "அனைத்து சேவைகள்")}</option>
              <option value="AADHAAR">{l("Aadhaar", "ஆதார்")}</option>
              <option value="PASSPORT">{l("Passport", "பாஸ்போர்ட்")}</option>
            </select>
          </Field>
        </div>
      </section>
      {dates.map((date) => (
        <section className="history-panel" key={date}>
          <div className="panel-title">
            <h2>{date}</h2>
          </div>
          <JobsTable
            jobs={rows.filter((j) => localDate(new Date(j.createdAt)) === date)}
          />
        </section>
      ))}
      {!rows.length && (
        <section className="panel">
          {!connected || query.isError ? (
            <div className="empty">
              {l("Job history is unavailable.", "வரலாறு கிடைக்கவில்லை.")}
            </div>
          ) : query.isPending ? (
            <div className="skeleton" />
          ) : (
            <EmptyJobs />
          )}
        </section>
      )}
      {query.hasNextPage && (
        <Button
          disabled={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
        >
          {l("Load more jobs", "மேலும் பார்க்க")}
        </Button>
      )}
      {confirm && (
        <Dialog
          title={l(
            "Clear all job history?",
            "வேலை வரலாற்றை முழுதும் அழிக்கவா?",
          )}
          onClose={() => !busy && setConfirm(false)}
        >
          <p>
            {l(
              "This permanently removes all job records, including records outside the current filter.",
              "வடிகட்டிக்கு வெளியே உள்ளவை உட்பட அனைத்து வேலைப் பதிவுகளும் நிரந்தரமாக அழிக்கப்படும்.",
            )}
          </p>
          <div className="button-row">
            <Button disabled={busy} onClick={() => setConfirm(false)}>
              {l("Cancel", "ரத்து")}
            </Button>
            <Button variant="danger" disabled={busy} onClick={clear}>
              {l("Clear history", "வரலாற்றை அழி")}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
