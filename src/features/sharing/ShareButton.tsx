"use client";

import { useEffect, useId, useRef, useState } from "react";
import { SHARE, STRINGS, type Lang } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";

export function ShareButton({ path, title, lang }: { path: string; title: string; lang: Lang }) {
  const copy = SHARE[lang];
  const labelId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  // The page the visitor is on is the right origin (production, preview or local).
  const url = new URL(path, typeof window === "undefined" ? siteUrl() : window.location.origin).href;
  const text = copy.text(title);
  const message = encodeURIComponent(`${text}\n${url}`);
  const encoded = encodeURIComponent(url);
  const channels = [
    { name: "WhatsApp", href: `https://wa.me/?text=${message}`, web: true },
    { name: "Messenger", href: `fb-messenger://share/?link=${encoded}`, web: false },
    { name: "Telegram", href: `https://t.me/share/url?url=${encoded}&text=${encodeURIComponent(text)}`, web: true },
    { name: copy.email, href: `mailto:?subject=${encodeURIComponent(title)}&body=${message}`, web: false },
  ];

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 3500);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function share() {
    setManual(false);
    setCopied(false);
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    dialog.current?.showModal();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      dialog.current?.close();
      setCopied(true);
    } catch {
      setManual(true);
      input.current?.focus();
      input.current?.select();
    }
  }

  return (
    <>
      <button type="button" onClick={share}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sand-50 px-4 text-sm font-semibold text-lagoon-900 ring-1 ring-lagoon-900/20 hover:bg-sand-100">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V3m-4 4 4-4 4 4M5 11H4v10h16V11h-1" />
        </svg>
        {copy.share}
      </button>
      <dialog ref={dialog} aria-labelledby={labelId}
        className="fixed inset-x-0 top-auto bottom-0 mx-auto w-full max-w-md rounded-t-3xl bg-sand-50 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-lagoon-900 shadow-2xl backdrop:bg-lagoon-950/65 sm:inset-y-0 sm:my-auto sm:rounded-3xl">
        <div className="flex items-start justify-between gap-4">
          <h2 id={labelId} className="font-display text-2xl">{copy.share}</h2>
          <button type="button" aria-label={STRINGS[lang].close} onClick={() => dialog.current?.close()}
            className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full text-2xl hover:bg-sand-200">
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <p className="mb-4 wrap-break-word text-sm text-lagoon-700">{title}</p>
        <div className="grid grid-cols-2 gap-2">
          {channels.map(({ name, href, web }) => <a key={name} href={href}
            target={web ? "_blank" : undefined} rel={web ? "noopener noreferrer" : undefined}
            className="grid min-h-11 place-items-center rounded-xl bg-sand-100 px-2 text-sm font-semibold hover:bg-sand-200">{name}</a>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <input ref={input} aria-label={copy.copy} readOnly value={url}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-lagoon-700/40 bg-white px-3 text-sm" />
          <button type="button" onClick={copyLink}
            className="min-h-11 rounded-xl bg-lagoon-900 px-4 text-sm font-semibold text-sand-50 hover:bg-lagoon-800">{copy.copy}</button>
        </div>
        {manual && <p role="status" className="mt-2 text-sm">{copy.manual}</p>}
      </dialog>
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] mx-auto w-fit">
        {copied && <p className="rounded-full bg-lagoon-950 px-5 py-3 text-sm font-semibold text-sand-50 shadow-lg">{copy.copied}</p>}
      </div>
    </>
  );
}
