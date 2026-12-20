import type { Metadata } from "next";
import { SharedView } from "./view";
export const metadata: Metadata = {
  title: "Shared print sheet",
  robots: { index: false, follow: false },
};
export default async function Shared({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <SharedView id={(await params).id} />;
}
