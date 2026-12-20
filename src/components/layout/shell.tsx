"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Printer,
  PanelsTopLeft,
  ContactRound,
  ScanFace,
  History,
  Settings2,
  Languages,
  Sun,
  Moon,
  ChevronRight,
  ShieldCheck,
  WifiOff,
  LayoutGrid,
  ArrowUpRight,
} from "lucide-react";
import { useStudio, useText } from "./provider";
export const navigation = [
  ["dashboard", PanelsTopLeft],
  ["aadhaar", ContactRound],
  ["passport", ScanFace],
  ["history", History],
  ["settings", Settings2],
] as const;
export function Mark() {
  return (
    <span className="brand-mark">
      <Printer strokeWidth={2.2} size={25} />
    </span>
  );
}
export function Tools() {
  const { toggleLocale, toggleDark, dark } = useStudio(),
    t = useTranslations(),
    l = useText();
  return (
    <div className="header-tools">
      <button
        className="language"
        onClick={toggleLocale}
        aria-label={l("Switch to Tamil", "Switch to English")}
      >
        <Languages size={17} />
        {t("language")}
      </button>
      <span className="divider" />
      <button
        className="icon-button"
        onClick={toggleDark}
        aria-label={l("Toggle color theme", "நிறத் தோற்றத்தை மாற்று")}
      >
        {dark ? <Sun size={19} /> : <Moon size={19} />}
      </button>
    </div>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    t = useTranslations(),
    l = useText(),
    { settings, connected } = useStudio();
  const key =
    navigation.find(([name]) => path === "/" + name)?.[0] ?? "dashboard";
  const nav = (mobile = false) =>
    navigation.map(([name, Icon], i) => (
      <Link
        prefetch={false}
        className={"nav-link " + (key === name ? "active" : "")}
        aria-current={key === name ? "page" : undefined}
        href={"/" + name}
        key={name}
      >
        <Icon size={19} />
        <span>
          {mobile && i === 1
            ? l("Aadhaar", "ஆதார்")
            : mobile && i === 2
              ? l("Passport", "பாஸ்போர்ட்")
              : mobile && i === 3
                ? l("History", "வரலாறு")
                : t(name)}
        </span>
      </Link>
    ));
  return (
    <div className="app-frame">
      <a className="skip" href="#content">
        {l("Skip to content", "உள்ளடக்கத்திற்குச் செல்ல")}
      </a>
      <aside className="sidebar">
        <Link className="brand" href="/dashboard" prefetch={false}>
          <Mark />
          <span>Print Studio</span>
        </Link>
        <div className="nav-title">{t("workspace")}</div>
        <nav aria-label={t("workspace")}>{nav()}</nav>
        <div className="side-footer">
          <div className="privacy">
            <ShieldCheck size={19} />
            <div>
              <strong>{l("Private workspace", "தனிப்பட்ட பணியிடம்")}</strong>
              <small>
                {l("Photos stay on this device", "படங்கள் இச்சாதனத்திலேயே")}
              </small>
            </div>
          </div>
          <Link href="/settings" className="profile" prefetch={false}>
            <span className="avatar">PS</span>
            <span>
              <strong>{settings.shopName}</strong>
              <small>{l("Shop owner", "கடை உரிமையாளர்")}</small>
            </span>
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </aside>
      <div className="stage">
        <header className="topbar">
          <div className="crumb">
            <LayoutGrid size={16} />
            <span>{t("workspace")}</span>
            <ChevronRight size={14} />
            <b>{t(key)}</b>
          </div>
          <div className="mobile-brand">
            <Mark />
            {settings.shopName}
          </div>
          <div className="top-right">
            <span className="shop-title">{settings.shopName}</span>
            <Tools />
          </div>
        </header>
        <main id="content" className="page">
          {!connected && (
            <div role="status" className="offline">
              <WifiOff size={18} />
              {l(
                "Offline mode · You can still compose, download and print.",
                "இணையமில்லா முறை · தாள்களை உருவாக்கவும் சேமிக்கவும் அச்சிடவும் முடியும்.",
              )}
            </div>
          )}
          {children}
        </main>
      </div>
      <nav
        className="bottom-nav"
        aria-label={l("Mobile navigation", "கைபேசி வழிசெலுத்தல்")}
      >
        {nav(true)}
      </nav>
    </div>
  );
}
