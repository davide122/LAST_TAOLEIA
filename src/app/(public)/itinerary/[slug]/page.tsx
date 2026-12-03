import { notFound } from "next/navigation";
import { ItineraryCard } from "@/features/itinerary/ItineraryCard";
import { PublicActions, PublicPage } from "@/features/sharing/PublicPage";
import { PUBLIC_PAGE } from "@/lib/i18n";
import { publicMetadata } from "@/lib/social-metadata";
import { pageParams, publicItinerary, requireCanonical } from "@/server/sharing/public-pages";

type Props = PageProps<"/itinerary/[slug]">;

export async function generateMetadata(props: Props) {
  const { slug, lang } = await pageParams(props);
  const itinerary = await publicItinerary(slug, lang);
  return itinerary ? publicMetadata(itinerary.social) : { robots: { index: false, follow: false } };
}

export default async function ItineraryPage(props: Props) {
  const params = await pageParams(props);
  const { lang } = params;
  const result = await publicItinerary(params.slug, lang);
  if (!result) notFound();
  const { itinerary, social } = result;
  requireCanonical("itinerary", params, social.slug);

  const copy = PUBLIC_PAGE[lang];
  return (
    <PublicPage lang={lang} kind="itinerary" slug={social.slug}>
      <ItineraryCard itinerary={itinerary} lang={lang}
        actions={<PublicActions lang={lang} action={copy.planItinerary} question={copy.planQuestion(itinerary.title)} />} />
    </PublicPage>
  );
}
