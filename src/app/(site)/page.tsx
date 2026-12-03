import { homeSocialMetadata } from "@/lib/social-metadata";
import { siteTitle, siteDescription } from "../root";
import { TaoleiaApp } from "@/features/chat/TaoleiaApp";

export const metadata = homeSocialMetadata(siteTitle, siteDescription);

export default function Home() {
  return <TaoleiaApp />;
}
