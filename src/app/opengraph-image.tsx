import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The preview shown when someone shares a Taoleia link (WhatsApp, Instagram, email...).
export const alt = "Taoleia, la tua concierge a Taormina";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const portrait = await readFile(join(process.cwd(), "src/assets/taoleia-portrait.jpg"));

export default async function Image() {
  const src = `data:image/jpeg;base64,${portrait.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#082c33", color: "#fef9f0" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- rendered to PNG by Satori, not HTML */}
        <img src={src} width={560} height={630} style={{ objectFit: "cover" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 64px", flex: 1 }}>
          <div style={{ fontSize: 26, letterSpacing: 6, color: "#f08a4d", textTransform: "uppercase" }}>That&apos;s Taormina</div>
          <div style={{ fontSize: 96, fontWeight: 700, lineHeight: 1, marginTop: 12 }}>Taoleia</div>
          <div style={{ fontSize: 36, lineHeight: 1.3, marginTop: 28, color: "#f5efe0" }}>
            La tua concierge a Taormina. Chiedile a voce dove andare, cosa vedere, dove mangiare.
          </div>
          <div style={{ display: "flex", marginTop: 40, fontSize: 24, color: "#ebe0c8" }}>IT · EN · FR · ES · DE</div>
        </div>
      </div>
    ),
    size,
  );
}
