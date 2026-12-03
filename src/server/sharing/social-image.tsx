/* eslint-disable @next/next/no-img-element -- ImageResponse renders these to pixels on the server. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { PUBLIC_PAGE, type Lang } from "@/lib/i18n";
import { socialSize, type SocialCard } from "@/lib/social-metadata";
import { fetchPhoto } from "./remote-photo";

const { width, height } = socialSize;
const maxBytes = 300_000;
const brand = { ink: "#061f24", lagoon: "#0e3740", sand: "#fef9f0", gold: "#f7c4a4" };
let assets: Promise<{ displayFont: Buffer; bodyFont: Buffer; portrait: string }> | undefined;

function imageAssets() {
  assets ??= Promise.all([
    // Satori needs SFNT. This is the same Fraunces subset used by the app, decompressed from WOFF2.
    readFile(join(process.cwd(), "src/app/fonts/fraunces-latin.ttf")),
    readFile(join(process.cwd(), "src/app/fonts/inter-latin.ttf")),
    readFile(join(process.cwd(), "src/assets/taoleia-portrait.jpg")),
  ]).then(([displayFont, bodyFont, portrait]) => ({ displayFont, bodyFont, portrait: asDataUrl(portrait) }));
  return assets;
}

function asDataUrl(bytes: Buffer) {
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

async function normalizePhoto(photo: Buffer | undefined) {
  if (!photo?.length) return;
  try {
    const image = sharp(photo, { limitInputPixels: 30_000_000, failOn: "warning" });
    const { format } = await image.metadata();
    if (!format || !["jpeg", "png", "webp", "heif", "gif", "tiff"].includes(format)) return;
    return asDataUrl(await image.autoOrient().resize(width, height, { fit: "cover" })
      .flatten({ background: brand.lagoon }).jpeg({ quality: 87 }).toBuffer());
  } catch {
    return;
  }
}

async function remoteBackground(photos: SocialCard["photos"]) {
  const urls = [...new Set(photos?.filter((photo): photo is string => Boolean(photo)))].slice(0, 3);
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(2100)]);
  try {
    const downloads = urls.map((url) => fetchPhoto(url, signal));
    for (const download of downloads) {
      const photo = await normalizePhoto(await download);
      if (photo) return photo;
    }
  } finally {
    controller.abort();
  }
}

function shorten(value: string, limit: number) {
  const characters = Array.from(value.trim());
  if (characters.length <= limit) return characters.join("");
  const cut = characters.slice(0, limit - 1).join("");
  return `${(cut.replace(/\s+\S*$/, "") || cut).trimEnd()}…`;
}

async function encode(image: ImageResponse) {
  const png = Buffer.from(await image.arrayBuffer());
  const source = sharp(png).flatten({ background: brand.ink });
  for (const quality of [82, 72, 60, 45, 28, 12]) {
    const output = await source.clone().jpeg({ quality, progressive: true, mozjpeg: true }).toBuffer();
    if (output.byteLength < maxBytes) return output;
  }
  throw new Error("Open Graph image exceeds the JPEG size limit");
}

type ImageCard = Pick<SocialCard, "title" | "lang" | "subtitle" | "photos"> & { kind: SocialCard["kind"] | "home" };

export async function renderSocialImage(card: ImageCard, fixturePhoto?: Buffer) {
  const { displayFont, bodyFont, portrait } = await imageAssets();
  const photo = card.kind === "home" ? undefined :
    fixturePhoto ? await normalizePhoto(fixturePhoto) : await remoteBackground(card.photos);
  const copy = PUBLIC_PAGE[card.lang];
  const home = card.kind === "home";
  const title = shorten(card.title, 116);
  const length = Array.from(title).length;
  const titleSize = home ? 126 : length > 84 ? 58 : length > 57 ? 68 : length > 33 ? 84 : 102;
  const location = card.kind === "place" ? [card.subtitle, copy.location].filter(Boolean).join("  /  ") : copy.location;
  const subtitle = card.kind === "place" ? "" : shorten(card.subtitle ?? "", 105);
  const background = { position: "absolute", top: 0, left: 0, width, height } as const;
  return encode(new ImageResponse(
    <div style={{ width, height, display: "flex", position: "relative", color: brand.sand, background: brand.ink, fontFamily: "Inter" }}>
      {photo ? <img src={photo} alt="" width={width} height={height} style={background} /> :
        <div style={{ ...background, display: "flex", backgroundImage: "linear-gradient(120deg, #061f24, #123d45 67%, #27636a)" }}>
          <div style={{ position: "absolute", right: -138, top: -240, width: 820, height: 820, borderRadius: 410, border: "2px solid #f7c4a459" }} />
          <div style={{ position: "absolute", right: -76, top: -179, width: 694, height: 694, borderRadius: 347, border: "2px solid #f7c4a445" }} />
          <div style={{ position: "absolute", right: -14, top: -116, width: 568, height: 568, borderRadius: 284, border: "2px solid #f7c4a436" }} />
          <div style={{ position: "absolute", right: 48, top: -54, width: 444, height: 444, borderRadius: 222, border: "2px solid #f7c4a42c" }} />
        </div>}
      {home && <>
        <img src={portrait} alt="" width={565} height={630} style={{ position: "absolute", top: 0, left: width - 565, width: 565, height, objectFit: "cover" }} />
        <div style={{ ...background, backgroundImage: "linear-gradient(90deg, #061f24 40%, #061f24f0 49%, #061f2400 72%)" }} />
      </>}
      {photo && <div style={{ ...background,
        backgroundImage: "linear-gradient(0deg, #061f24fa 3%, #061f24dc 28%, #061f2470 58%, #061f2422 78%, #061f2480 100%)" }} />}
      <div style={{
        width, height, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "45px 54px 49px",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 13, background: "#061f24ee", padding: "11px 20px", borderRadius: 36 }}>
            <div style={{ width: 9, height: 9, borderRadius: 5, background: brand.gold }} />
            <span style={{ fontSize: 20, letterSpacing: 4 }}>THAT&apos;S TAORMINA</span>
          </div>
          {!home && <div style={{ display: "flex", alignItems: "center", gap: 13, borderRadius: 42, border: "1px solid #fef9f067",
            background: "#061f24ee", padding: "6px 21px 6px 6px", fontSize: 22 }}>
            <img src={portrait} alt="" width={53} height={53} style={{ borderRadius: 27, objectFit: "cover", border: "1px solid #f7c4a4" }} />
            {copy.ask}
          </div>}
        </div>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: home ? 568 : 1088 }}>
          <span style={{ color: brand.gold, fontSize: 23, letterSpacing: 3, textTransform: "uppercase", marginBottom: 10 }}>
            {shorten(location, 65)}
          </span>
          <div style={{ fontSize: titleSize, fontFamily: "Fraunces", letterSpacing: -1.6, lineHeight: 1.03, wordBreak: "break-word" }}>
            {title}
          </div>
          {subtitle && <span style={{ fontSize: home ? 33 : 26, lineHeight: 1.24, marginTop: home ? 22 : 15 }}>{subtitle}</span>}
          <div style={{ width: 72, height: 4, borderRadius: 2, marginTop: 29, background: brand.gold }} />
        </div>
      </div>
    </div>,
    { ...socialSize, fonts: [
      { name: "Fraunces", data: displayFont, weight: 400, style: "normal" },
      { name: "Inter", data: bodyFont, weight: 400, style: "normal" },
    ] },
  ));
}

export function jpegResponse(image: Buffer, maxAge = 3600) {
  return new Response(Uint8Array.from(image), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(image.byteLength),
      "Cache-Control": maxAge > 0
        ? `public, max-age=${Math.min(maxAge, 300)}, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 6}`
        : "no-store",
    },
  });
}

export const homeImage = {
  kind: "home", lang: "en", title: "Taoleia", subtitle: "Your voice guide to Taormina. Ask where to go, what to see and where to eat.",
} satisfies ImageCard;
