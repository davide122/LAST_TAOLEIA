import type { Availability } from "./availability";
import type { Lang } from "./i18n";
import type { PlaceKind } from "./place-kinds";

/** Public shape of an activity card, as sent to the browser. */
export type ActivityCard = {
  id: number;
  name: string;
  category: string | null;
  kind?: PlaceKind | null;
  description: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  mapsUrl: string | null;
  menu: string | null;
  prices: string | null;
  openingHours: string | null;
  ticketInfo: string | null;
  offers: string | null;
  specialties: string | null;
  audioGuideText: string | null;
  images: { url: string; alt: string | null }[];
  lang: Lang;
  reservable: boolean;
  partner?: boolean;
  availability?: Availability;
  facts?: { label: string; value: string }[];
  /** Exclusive Taoleia offers: a code the visitor shows at the venue. */
  exclusiveOffers?: { title: string; description: string | null; code: string; validTo: string; discountLabel?: string; remaining?: number }[];
};

export type MapPoint = {
  id: number;
  name: string;
  category: string | null;
  kind?: PlaceKind | null;
  lat: number;
  lng: number;
  image?: string;
  sponsored?: boolean;
};

export type MapRoute = { id: number; title: string; stops: number[] };
export type MapData = { points: MapPoint[]; routes: MapRoute[] };

export type VisitorItinerary = {
  id: number;
  title: string;
  description: string | null;
  days: number;
  durationLabel?: string | null;
  stops: { title: string; day: number; start: string; end: string; activityId?: number; description?: string }[];
};

/** Events streamed from /api/chat to the browser (one JSON object per SSE `data:` line). */
export type ChatEvent =
  | { type: "session"; sessionId: string; responseId: string; note?: string }
  | { type: "language"; lang: Lang }
  | { type: "delta"; text: string }
  | { type: "card"; card: ActivityCard }
  | { type: "booking"; activityId: number; activityName: string }
  | { type: "itinerary"; itinerary: VisitorItinerary }
  | { type: "error"; code: "rate_limited" | "upstream" | "bad_request" }
  | { type: "done" };
