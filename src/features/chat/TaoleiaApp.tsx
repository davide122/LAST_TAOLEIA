"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { BOOKING, DEFAULT_LANG, isLang, NEWSLETTER, STRINGS, type Lang } from "@/lib/i18n";
import { ServiceWorker, useOnline } from "../pwa/ServiceWorker";
import { useLocalSetting } from "@/lib/use-local-setting";
import { ActivityCardView } from "./ActivityCardView";
import { BookingForm } from "../booking/BookingForm";
import { KioskHandoff } from "../booking/KioskHandoff";
import { ItineraryCard } from "../itinerary/ItineraryCard";
import { Composer } from "./Composer";
import { LanguageGate } from "./LanguagePicker";
import { MessageText } from "./MessageText";
import { VoiceStage } from "./VoiceStage";
import { useChat } from "./useChat";
import { speakable, useVoice, VOICE_VERSION } from "./useVoice";
import { captureSource } from "./source";
import { textFingerprint } from "@/lib/hash";
import { publicId } from "@/lib/public-links";
import type { ActivityCard } from "@/lib/types";

// Leaflet touches `window`, so the map only ever renders in the browser.
const MapView = dynamic(() => import("../map/MapView"), {
  ssr: false,
  loading: () => <div className="h-full bg-sand-100" aria-busy="true" />,
});

const LANG_KEY = "taoleia.lang";
type Tab = "chat" | "map";

/** CDN-cached audio guide: the fingerprint changes when staff edit the text. */
function guideUrl(card: ActivityCard): string | undefined {
  if (!card.audioGuideText) return undefined;
  const text = speakable(card.audioGuideText).slice(0, 2500);
  return `/api/tts/guide?id=${card.id}&lang=${card.lang}&v=${textFingerprint(text)}&voice=${VOICE_VERSION}`;
}

/** Inactivity after which a totem starts over for the next guest. */
const KIOSK_IDLE_MS = 90_000;

/**
 * The visitor app. `kiosk`: a fixed tablet at a hotel desk or info point; it
 * starts over by itself after a while without touches, and keeps visitors
 * inside the experience. `source`: who placed the QR code or the totem.
 */
export function TaoleiaApp({ kiosk = false, source }: { kiosk?: boolean; source?: string } = {}) {
  const [storedLang, setStoredLang] = useLocalSetting(LANG_KEY);
  const lang: Lang = isLang(storedLang) ? storedLang : DEFAULT_LANG;
  // undefined = still hydrating; null = first visit, ask for a language.
  const needsLanguage = storedLang === null || (storedLang !== undefined && !isLang(storedLang));
  const [tab, setTab] = useState<Tab>("chat");
  const [mapRoute, setMapRoute] = useState<number>();
  const openItineraryMap = useCallback((id: number) => {
    setMapRoute(id);
    setTab("map");
  }, []);
  const voice = useVoice();
  const online = useOnline();

  const chat = useChat({
    lang,
    onLanguage: (l) => setStoredLang(l),
    onSpeechStart: (l) => voice.startStream(l),
  });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const pickLanguage = (l: Lang) => {
    setStoredLang(l);
    // The tap is a user gesture, so the browser lets the greeting play aloud.
    // Same greeting for everyone: served from the CDN, paid for once per language.
    const text = STRINGS[l].welcome;
    voice.speak(text, l, "reply", false, `/api/tts/welcome?lang=${l}&v=${textFingerprint(speakable(text))}&voice=${VOICE_VERSION}`);
  };

  // Attribute this visit to the QR code or totem that brought it.
  useEffect(() => captureSource(source), [source]);

  // Apply the link language before sending a question or opening a booking form.
  const linkLanguageApplied = useRef(false);
  const placeOpened = useRef(false);
  const { busy, send: sendChat, openCard } = chat;
  useEffect(() => {
    if (storedLang === undefined) return;

    const url = new URL(window.location.href);
    const linkLang = url.searchParams.get("lang");
    const bookingId = publicId(url.searchParams.get("book") ?? "");
    const placeId = bookingId ?? publicId(url.searchParams.get("place") ?? "");
    if (!linkLanguageApplied.current && (!kiosk || placeId) && isLang(linkLang)) {
      if (storedLang !== linkLang) {
        setStoredLang(linkLang);
        return;
      }
      linkLanguageApplied.current = true;
    }

    if (placeId && !placeOpened.current) {
      placeOpened.current = true;
      if (!isLang(storedLang)) setStoredLang(lang);
      void openCard(placeId, lang, bookingId !== null);
    }

    if (!kiosk && url.searchParams.has("itinerary")) {
      const itineraryId = publicId(url.searchParams.get("itinerary") ?? "");
      if (itineraryId) {
        if (!isLang(storedLang)) setStoredLang(lang);
        startTransition(() => openItineraryMap(itineraryId));
      }
      url.searchParams.delete("itinerary");
      window.history.replaceState(null, "", url);
    }
    if (url.searchParams.has("book")) {
      url.searchParams.delete("book");
      window.history.replaceState(null, "", url);
    }
    if (kiosk || !url.searchParams.has("q")) return;
    const question = url.searchParams.get("q")?.trim().slice(0, 1000);
    if (question) {
      if (!online || busy) return;
      if (!isLang(storedLang)) {
        setStoredLang(lang);
        return;
      }
      void sendChat(question);
    }
    // Replace the current history entry so refresh and Back cannot replay the question.
    url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }, [storedLang, lang, kiosk, online, busy, sendChat, openCard, openItineraryMap, setStoredLang]);

  // Totem: start over for the next guest after a period without touches.
  // Live state is read through refs so the timer is created once, not on every render.
  const live = useRef({ voice, chat });
  useEffect(() => {
    live.current = { voice, chat };
  });
  useEffect(() => {
    if (!kiosk) return;
    let lastTouch = Date.now();
    const touch = () => (lastTouch = Date.now());
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const timer = window.setInterval(() => {
      const { voice: v, chat: c } = live.current;
      if (v.speaking || c.busy) return touch();
      if (Date.now() - lastTouch < KIOSK_IDLE_MS) return;
      v.stop();
      c.reset();
      setTab("chat");
      setStoredLang(""); // back to the language choice, the totem's welcome screen
      touch();
    }, 5_000);
    return () => {
      window.clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, touch));
    };
  }, [kiosk, setStoredLang]);

  const changeLanguage = (l: Lang) => {
    if (l === lang) return;
    voice.stop();
    chat.reset();
    pickLanguage(l);
  };

  const send = useCallback(
    (text: string) => {
      voice.stop();
      setTab("chat");
      chat.send(text);
    },
    [chat, voice],
  );

  // Keep the newest message in view while leaving the first greeting at the top.
  const endRef = useRef<HTMLDivElement>(null);
  const bookingRef = useRef<HTMLDivElement>(null);
  const last = chat.messages[chat.messages.length - 1];
  const lastId = last?.id;
  const lastLength = last?.role === "assistant" ? last.text.length : 0;
  const showBooking = (card: ActivityCard) => {
    if (last?.role === "booking" && last.activityId === card.id && !last.done) {
      bookingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    chat.openBooking(card);
  };
  // A booking form or a long itinerary is read from its top, not from the end of the conversation.
  const lastUser = chat.messages.findLastIndex((m) => m.role === "user");
  const itineraryId = chat.messages.slice(lastUser + 1).find((m) => m.role === "itinerary")?.id;
  useEffect(() => {
    if (chat.messages.length === 0) return;
    const itinerary = itineraryId ? document.getElementById(`itinerary-${itineraryId}`) : null;
    if (bookingRef.current) bookingRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    else if (itinerary) itinerary.scrollIntoView({ behavior: "smooth", block: "start" });
    else endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.messages.length, lastId, lastLength, itineraryId]);

  const t = STRINGS[lang];
  const conversationStarted = chat.messages.length > 0;

  return (
    <div className="taoleia-visitor relative h-dvh overflow-hidden" data-tab={tab} data-conversation={conversationStarted}>
      {/* Background: Taormina, softly blurred under a lagoon gradient. */}
      <div aria-hidden className="absolute inset-0 -z-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/sfondo-blur.webp" alt="" className="size-full scale-105 object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-lagoon-950/60 via-lagoon-900/80 to-lagoon-950" />
      </div>

      <VoiceStage lang={lang} tab={tab} thinking={chat.busy} voice={voice} onLanguageChange={changeLanguage} />

      <div className={`flex min-h-0 min-w-0 flex-col ${tab === "chat" ? "lg:pt-6" : ""}`}>
      {!online && (
        <p role="status" className="mx-4 mt-2 rounded-full bg-amber-500/90 px-4 py-1.5 text-center text-sm text-lagoon-950">
          {t.offline}
        </p>
      )}

      <main className={`relative mx-auto flex min-h-0 w-full flex-1 flex-col ${tab === "chat" ? "max-w-2xl px-4 pt-3" : ""}`}>
        {tab === "chat" ? (
          <div className="scrollbar-none min-h-0 flex-1 space-y-3 overflow-y-auto pb-4" aria-live="polite">
            {storedLang !== undefined && !needsLanguage && (
              <div className="w-fit max-w-[90%] rounded-3xl rounded-bl-md bg-sand-50 px-4 py-3 text-[15px] leading-relaxed text-lagoon-900">
                {/* The greeting is local: instant, and it costs no API call. */}
                <MessageText text={t.welcome} onKeyword={chat.busy ? undefined : send} />
              </div>
            )}
            {chat.messages.map((m) => {
              if (m.role === "user") {
                return (
                  <p key={m.id} className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-terracotta-600 px-4 py-2.5 text-white">
                    {m.text}
                  </p>
                );
              }
              if (m.role === "card") {
                const key = `guide-${m.card.id}`;
                return (
                  <ActivityCardView
                    key={m.id}
                    card={m.card}
                    shareLang={lang}
                    onBook={() => showBooking(m.card)}
                    guidePlaying={voice.activeKey === key}
                    guideLoading={voice.loadingKey === key}
                    onToggleGuide={() =>
                      voice.activeKey === key
                        ? voice.stop()
                        : voice.speak(m.card.audioGuideText ?? "", m.card.lang, key, true, guideUrl(m.card))
                    }
                  />
                );
              }
              if (m.role === "booking") {
                return m.done ? (
                  <p key={m.id} role="status" className={`w-fit max-w-[90%] rounded-3xl rounded-bl-md px-4 py-3 text-[15px] ${m.done === "emailUnavailable" ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>
                    {m.done === "emailUnavailable" ? BOOKING[lang].emailUnavailable : STRINGS[lang].bookingSent(m.activityName)}
                  </p>
                ) : (
                  <div key={m.id} ref={lastId === m.id ? bookingRef : undefined} className="overflow-hidden rounded-3xl bg-sand-50 p-1 shadow-xl shadow-black/20 animate-[cardIn_.45s_cubic-bezier(.2,.8,.2,1)]">
                    {kiosk ? <KioskHandoff activityId={m.activityId} activityName={m.activityName} lang={lang} />
                    : <BookingForm activityId={m.activityId} activityName={m.activityName} lang={lang} onDone={(result) => chat.markBookingDone(m.id, result)} />}
                  </div>
                );
              }
              if (m.role === "itinerary") {
                return (
                  <div key={m.id} id={`itinerary-${m.id}`} className="scroll-mt-2 animate-[cardIn_.45s_cubic-bezier(.2,.8,.2,1)]">
                    <ItineraryCard itinerary={m.itinerary} lang={lang} onOpenPlace={(id) => void chat.openCard(id, lang)}
                      onOpenMap={openItineraryMap} />
                  </div>
                );
              }
              return (
                <div
                  key={m.id}
                  className={`w-fit max-w-[90%] rounded-3xl rounded-bl-md px-4 py-3 text-[15px] leading-relaxed ${
                    m.error ? "bg-red-50 text-red-900" : "bg-sand-50 text-lagoon-900"
                  }`}
                >
                  {m.pending && !m.text ? (
                    <span className="flex items-center gap-1 py-1" aria-label={t.thinking}>
                      {[0, 1, 2].map((i) => (
                        <span key={i} className="size-2 animate-bounce rounded-full bg-lagoon-700/50" style={{ animationDelay: `${i * 120}ms` }} />
                      ))}
                    </span>
                  ) : (
                    <MessageText text={m.text} onKeyword={chat.busy ? undefined : send} />
                  )}
                </div>
              );
            })}

            {storedLang !== undefined && !needsLanguage && !conversationStarted && (
              <div className="flex flex-wrap gap-2 pt-1">
                {t.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-full bg-sand-50/10 px-4 py-2 text-sm text-sand-50 ring-1 ring-sand-50/15 transition hover:bg-sand-50/20"
                  >
                    {s}
                  </button>
                ))}
                {!kiosk && (
                  <Link
                    href={`/newsletter?lang=${lang}`}
                    className="rounded-full px-4 py-2 text-sm text-sand-100/70 underline-offset-4 hover:text-sand-50 hover:underline"
                  >
                    {NEWSLETTER[lang].cta} →
                  </Link>
                )}
              </div>
            )}
            <div ref={endRef} />
          </div>
        ) : (
          <MapView lang={lang} onAsk={send} initialRouteId={mapRoute} />
        )}
      </main>

      <footer className={tab === "chat"
        ? "mx-auto w-full max-w-2xl space-y-3 px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-2"
        : "taoleia-map-footer px-3 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2"}>
        {tab === "chat" && <Composer lang={lang} busy={chat.busy} replying={chat.busy || voice.active} onSend={send} onListenStart={voice.stop} />}
        <nav className="mx-auto flex max-w-2xl justify-center gap-1 rounded-full bg-lagoon-950/60 p-1 ring-1 ring-sand-50/10" aria-label="Taoleia">
          {(["chat", "map"] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => { if (id !== tab) setMapRoute(undefined); setTab(id); }}
              aria-current={tab === id ? "page" : undefined}
              className={`flex-1 rounded-full py-2 text-sm font-medium transition ${
                tab === id ? "bg-sand-50 text-lagoon-900" : "text-sand-100/70 hover:text-sand-50"
              }`}
            >
              {id === "chat" ? t.chat : t.map}
            </button>
          ))}
        </nav>
      </footer>
      </div>

      {needsLanguage && <LanguageGate onPick={pickLanguage} />}
      <ServiceWorker />
    </div>
  );
}
