import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { siteUrl } from "@/lib/site";
import { LeadForm } from "@/app/(site)/per-le-attivita/LeadForm";
import styles from "./landing.module.css";

export function landingMetadata(
  path: string,
  title: string,
  description: string,
  language: "it" | "en" = "it",
): Metadata {
  const url = `${siteUrl()}${path}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "Taoleia",
      title,
      description,
      url,
      locale: language === "en" ? "en_GB" : "it_IT",
      images: [{ url: `${siteUrl()}/opengraph-image`, width: 1200, height: 630, alt: "Taoleia · That's Taormina" }],
    },
  };
}

export function Landing({ language = "it", children }: { language?: "it" | "en"; children: ReactNode }) {
  const english = language === "en";
  return (
    <div lang={language} className={styles.page}>
      <a className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-sand-50 focus:p-4" href="#contenuto">
        {english ? "Skip to content" : "Vai al contenuto"}
      </a>
      <header className={styles.header}>
        <div className={styles.wrap}>
          <Link className={styles.brand} href="/" prefetch={false} aria-label="Taoleia">
            Taoleia<span>.</span>
          </Link>
          <a className={styles.headerLink} href={english ? "#questions" : "/per-le-attivita"}>
            {english ? "What to ask" : "Per le attività"}
            <span aria-hidden="true">{english ? "↓" : "↗"}</span>
          </a>
        </div>
      </header>
      <main id="contenuto" tabIndex={-1}>{children}</main>
      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <p>Taoleia <span aria-hidden="true">·</span> That&apos;s Taormina</p>
          <nav aria-label={english ? "Footer" : "Link a piè di pagina"}>
            {english ? (
              <Link href="/" prefetch={false}>Open the chat</Link>
            ) : (
              <>
                <a href="/hotel">Hotel e ospitalità</a>
                <a href="/esperienze">Esperienze</a>
                <a href="/visit" lang="en">Taormina guide</a>
              </>
            )}
            <a href="/privacy">Privacy</a>
            <a href="https://davidemarchica.it/servizi/intelligenza-artificiale-agrigento/" target="_blank" rel="noopener">
              {english ? "Built by Davide Marchica" : "Realizzato da Davide Marchica"}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function LandingAction({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className={styles.action} href={href} prefetch={false}>
      {children} <span aria-hidden="true">↗</span>
    </Link>
  );
}

export function LandingContact({
  type, title, children,
}: { type: "hotel" | "tour"; title: string; children: ReactNode }) {
  return (
    <section id="contatto" className={styles.contact}>
      <div className={`${styles.wrap} ${styles.contactGrid}`}>
        <div>
          <h2 className={styles.heading}>{title}</h2>
          <p className={styles.intro}>{children}</p>
        </div>
        <LeadForm businessType={type} />
      </div>
    </section>
  );
}
