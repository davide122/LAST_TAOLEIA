import { headers } from "next/headers";
import { PUBLIC_LANG_HEADER, publicLanguage } from "@/lib/public-links";
import { Document, siteMetadata, siteViewport } from "../root";

export const metadata = siteMetadata;
export const viewport = siteViewport;

export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const lang = publicLanguage((await headers()).get(PUBLIC_LANG_HEADER));
  return <Document lang={lang}>{children}</Document>;
}
