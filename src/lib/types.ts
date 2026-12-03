import type { Availability } from "./availability";
import type { Lang } from "./i18n";
import type { Difficulty, Travel } from "./itinerary";
import type { PlaceKind } from "./place-kinds";

/** Public shape of an activity card, as sent to the browser. */
export type ActivityCard = {
  id: number;
  slug?: string;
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
  routeStop?: MapRouteStop;
};

export type MapRouteStop = { id: number; name: string; day: number; number: number; lat: number; lng: number; activityId?: number; image?: string; address?: string };
export type MapRoute = { id: number; title: string; stops: MapRouteStop[] };
export type MapData = { points: MapPoint[]; routes: MapRoute[] };

export type VisitorItineraryStop = {
  title: string;
  day: number;
  start: string | null;
  end: string | null;
  activityId?: number;
  activitySlug?: string;
  description?: string;
  duration: number | null;
  price: number | null;
  priceNote?: string;
  openingHours?: string;
  tip?: string;
  bookingRequired: boolean;
  travel?: Travel;
  image?: string;
  lat?: number;
  lng?: number;
  address?: string;
  link?: string;
};

export type VisitorItinerary = {
  id: number;
  /** Stable public slug, from the Italian title (same link in every language). */
  slug?: string;
  title: string;
  description: string | null;
  days: number;
  dayTitles?: (string | null)[];
  durationLabel?: string | null;
  bestTime?: string | null;
  difficulty?: Difficulty | null;
  notes?: string | null;
  cover?: string | null;
  totalPrice: number | null;
  stops: VisitorItineraryStop[];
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
