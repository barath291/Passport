"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { NextIntlClientProvider, useLocale } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { messages } from "@/lib/i18n/messages";
import {
  ApiError,
  flushJobs,
  readLocal,
  request,
  saveLocal,
  savedSettings,
} from "@/lib/api/client";
import {
  defaults,
  mockMode,
  ownerSchema,
  settingsSchema,
  type Settings,
} from "@/lib/api/contract";
let boot: Promise<unknown> | undefined;
function start() {
  if (!boot)
    boot = mockMode
      ? import("@/mocks/browser").then((m) => m.startMocks())
      : "serviceWorker" in navigator && process.env.NODE_ENV === "production"
        ? navigator.serviceWorker.register("/studio-sw.js?live=1")
        : Promise.resolve();
  return boot;
}
type Context = {
  ready: boolean;
  online: boolean;
  connected: boolean;
  settings: Settings;
  locale: "en" | "ta";
  toggleLocale: () => void;
  dark: boolean;
  toggleDark: () => void;
  toast: (text: string) => void;
};
const Studio = createContext<Context | null>(null);
export function useStudio() {
  return useContext(Studio)!;
}
export function useText() {
  const lang = useLocale();
  return useCallback(
    (en: string, ta: string) => (lang === "ta" ? ta : en),
    [lang],
  );
}
function Client({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false),
    [online, setOnline] = useState(true),
    [locale, setLocale] = useState<"en" | "ta">("en"),
    [dark, setDark] = useState(false),
    [notice, setNotice] = useState("");
  const [cached, setCached] = useState(defaults);
  const qc = useQueryClient(),
    path = usePathname(),
    router = useRouter();
  useEffect(() => {
    setLocale(readLocal("lang") === "ta" ? "ta" : "en");
    setDark(readLocal("theme") === "dark");
    setCached(savedSettings());
    setOnline(navigator.onLine);
    start()
      .catch(() => {})
      .finally(() => setReady(true));
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.lang = locale;
  }, [locale, dark]);
  const guarded = path !== "/login" && !path.startsWith("/s/");
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => request("/auth/me", ownerSchema),
    enabled: ready && online && guarded,
    retry: false,
    refetchInterval: 60000,
  });
  const prefs = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const data = await request("/settings", settingsSchema);
      saveLocal("settings", data);
      return data;
    },
    enabled: ready && online && guarded,
    retry: false,
    refetchInterval: 60000,
  });
  useEffect(() => {
    if (
      me.data &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      void navigator.serviceWorker.ready.then((registration) =>
        registration.active?.postMessage("CACHE_SIGNED_IN_SHELLS"),
      );
    }
  }, [me.data]);
  useEffect(() => {
    if (
      guarded &&
      ready &&
      ((me.error instanceof ApiError && [401, 403].includes(me.error.status)) ||
        readLocal("signedOut") === true)
    )
      router.replace("/login");
  }, [guarded, ready, me.error, router]);
  useEffect(() => {
    if (!ready || !online || !guarded) return;
    let active = true;
    const run = async () => {
      if ((await flushJobs()) && active)
        await qc.invalidateQueries({ queryKey: ["jobs"] });
    };
    void run();
    const timer = setInterval(run, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [ready, online, guarded, qc]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 5200);
    return () => clearTimeout(t);
  }, [notice]);
  const value: Context = {
    ready,
    online,
    connected: online && !me.isError && !prefs.isError,
    settings: prefs.data ?? cached,
    locale,
    dark,
    toggleLocale: () => {
      const next = locale === "en" ? "ta" : "en";
      setLocale(next);
      saveLocal("lang", next);
    },
    toggleDark: () => {
      setDark(!dark);
      saveLocal("theme", dark ? "light" : "dark");
    },
    toast: setNotice,
  };
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages[locale]}
      timeZone="Asia/Kolkata"
    >
      <Studio.Provider value={value}>
        {children}
        {notice && (
          <div className="toast" role="status">
            <CheckCircle2 size={20} />
            {notice}
            <button
              onClick={() => setNotice("")}
              aria-label={locale === "en" ? "Dismiss" : "மூடு"}
            >
              <X size={17} />
            </button>
          </div>
        )}
      </Studio.Provider>
    </NextIntlClientProvider>
  );
}
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            staleTime: 15000,
            refetchOnWindowFocus: true,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Client>{children}</Client>
    </QueryClientProvider>
  );
}
