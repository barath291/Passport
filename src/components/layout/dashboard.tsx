"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ContactRound,
  ScanFace,
  Layers3,
  IndianRupee,
  History,
  ShieldCheck,
  Fingerprint,
  ScanLine,
} from "lucide-react";
import { useStudio, useText } from "./provider";
import { request } from "@/lib/api/client";
import {
  jobPageSchema,
  summarySchema,
  type Job,
  mockMode,
} from "@/lib/api/contract";
export function ServiceArt({ passport = false }: { passport?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={"service-art " + (passport ? "art-blue" : "art-green")}
    >
      <span className="reg tl">+</span>
      <span className="reg br">+</span>
      {passport ? (
        <div className="photo-sheet">
          {Array.from({ length: 8 }, (_, i) => (
            <img key={i} src="/sample-portrait.webp" alt="" />
          ))}
        </div>
      ) : (
        <div className="card-stack">
          <div className="mini-id id-back">
            <div className="tri" />
            <div className="back-content">
              <i />
              <i />
              <i />
              <i />
            </div>
            <Fingerprint size={22} />
            <div className="foot-stripe" />
          </div>
          <div className="mini-id id-front">
            <div className="tri" />
            <div className="front-head">
              <ShieldCheck size={10} />
              <span />
            </div>
            <div className="id-body">
              <img src="/sample-portrait.webp" alt="" />
              <div>
                <i />
                <i />
                <i />
              </div>
              <ScanLine size={16} />
            </div>
            <div className="foot-stripe" />
          </div>
        </div>
      )}
    </div>
  );
}
export function JobsTable({ jobs }: { jobs: Job[] }) {
  const l = useText(),
    { locale } = useStudio();
  return (
    <div className="table-scroll">
      <table className="jobs-table">
        <thead>
          <tr>
            {[
              l("Service", "சேவை"),
              l("Paper", "தாள்"),
              l("Output", "வெளியீடு"),
              l("Time", "நேரம்"),
              l("Amount", "தொகை"),
            ].map((v) => (
              <th key={v}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => {
            const aad = j.service === "AADHAAR";
            const Icon = aad ? ContactRound : ScanFace;
            return (
              <tr key={j.id}>
                <td>
                  <div className="job-service">
                    <span className={"job-icon " + (aad ? "green" : "blue")}>
                      <Icon size={18} />
                    </span>
                    <span>
                      {aad
                        ? l("Aadhaar front & back", "ஆதார் முன் & பின்")
                        : l("Passport photo", "பாஸ்போர்ட் படம்")}
                    </span>
                  </div>
                </td>
                <td>{j.paper === "4X6" ? "4 × 6″" : "A4"}</td>
                <td>
                  <span className="output-tag">
                    {j.action === "PRINT"
                      ? l("Print", "அச்சு")
                      : j.action === "SHARE"
                        ? l("Share", "பகிர்வு")
                        : j.action}
                  </span>
                </td>
                <td title={new Date(j.createdAt).toLocaleString(locale)}>
                  {new Intl.DateTimeFormat(
                    locale === "ta" ? "ta-IN" : "en-IN",
                    { hour: "numeric", minute: "2-digit" },
                  ).format(new Date(j.createdAt))}
                </td>
                <td>{j.amount == null ? "—" : "₹" + j.amount}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export function EmptyJobs() {
  const l = useText();
  return (
    <div className="empty">
      <History />
      <strong>{l("No jobs yet", "இதுவரை வேலைகள் இல்லை")}</strong>
      <span>
        {l(
          "Completed exports and prints appear here.",
          "சேமித்த அல்லது அச்சிட்ட வேலைகள் இங்கே தோன்றும்.",
        )}
      </span>
    </div>
  );
}
export function Dashboard() {
  const l = useText(),
    t = useTranslations(),
    { ready, online, locale } = useStudio();
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(new Date()), []);
  const summary = useQuery({
    queryKey: ["jobs", "summary", 1],
    queryFn: () => request("/jobs/summary?days=1", summarySchema),
    enabled: ready && online,
  });
  const recent = useQuery({
    queryKey: ["jobs", "recent"],
    queryFn: () => request("/jobs?limit=4", jobPageSchema),
    enabled: ready && online,
  });
  const s = summary.data?.totals;
  const stats = [
    {
      icon: Layers3,
      label: l("Total jobs", "மொத்த வேலைகள்"),
      val: s ? s.aadhaar + s.passport : "—",
      tone: "purple",
    },
    {
      icon: ContactRound,
      label: l("Aadhaar sheets", "ஆதார் தாள்கள்"),
      val: s?.aadhaar ?? "—",
      tone: "green",
    },
    {
      icon: ScanFace,
      label: l("Passport sheets", "பாஸ்போர்ட் தாள்கள்"),
      val: s?.passport ?? "—",
      tone: "blue",
    },
    {
      icon: IndianRupee,
      label: l("Revenue", "வருவாய்"),
      val: s ? "₹" + s.revenue : "—",
      tone: "amber",
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t("dashboard")}</h1>
          <p>
            {l(
              "Choose a service to prepare your next print sheet.",
              "அடுத்த அச்சுத் தாளைத் தயாரிக்க ஒரு சேவையைத் தேர்வுசெய்யவும்.",
            )}
          </p>
        </div>
        <div className="date-chip">
          <CalendarDays size={16} />
          {today?.toLocaleDateString(locale === "ta" ? "ta-IN" : "en-GB", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric",
          }) ?? "—"}
        </div>
      </div>
      <section>
        <div className="section-heading">
          <h2>{l("Print services", "அச்சுச் சேவைகள்")}</h2>
        </div>
        <div className="service-grid">
          {[false, true].map((pass) => (
            <Link
              prefetch={false}
              className="service-card"
              href={pass ? "/passport" : "/aadhaar"}
              key={String(pass)}
            >
              <ServiceArt passport={pass} />
              <div className="service-info">
                <div>
                  <h3>
                    {pass
                      ? l("Passport photo", "பாஸ்போர்ட் படம்")
                      : l("Aadhaar front & back", "ஆதார் முன் & பின்")}
                  </h3>
                  <p>
                    {pass
                      ? l("1 photo → 8 copies", "1 படம் → 8 பிரதிகள்")
                      : l("2 photos → 1 sheet", "2 படங்கள் → 1 தாள்")}
                  </p>
                </div>
                <span className="launch">
                  <ArrowUpRight size={21} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section>
        <div className="section-heading">
          <h2>{l("Today’s overview", "இன்றைய கண்ணோட்டம்")}</h2>
        </div>
        <div className="stats">
          {stats.map(({ icon: Icon, val, label, tone }) => (
            <div className="stat" key={label}>
              <span className={"stat-icon " + tone}>
                <Icon size={19} />
              </span>
              <div>
                <div className="stat-label">{label}</div>
                <strong>{val}</strong>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="history-panel">
        <div className="panel-title">
          <div className="title-group">
            <h2>{l("Recent jobs", "சமீபத்திய வேலைகள்")}</h2>
            {mockMode && (
              <span className="demo-label">
                {l("Demo workspace", "மாதிரிப் பணியிடம்")}
              </span>
            )}
          </div>
          <Link href="/history" className="text-link" prefetch={false}>
            {l("View history", "வரலாறு")}
            <ArrowRight size={16} />
          </Link>
        </div>
        {recent.data?.jobs.length ? (
          <JobsTable jobs={recent.data.jobs} />
        ) : recent.isPending && online ? (
          <div className="skeleton" aria-busy="true" />
        ) : recent.isError || !online ? (
          <div className="empty">
            {l(
              "Job history is unavailable offline.",
              "இணைப்பின்றி வேலை வரலாறு கிடைக்காது.",
            )}
          </div>
        ) : (
          <EmptyJobs />
        )}
      </section>
    </>
  );
}
