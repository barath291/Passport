import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/layout/provider";
import "./globals.css";
export const metadata: Metadata = {
  title: { default: "Print Studio", template: "%s · Print Studio" },
  description: "Private print preparation for your shop counter.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#192637",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
