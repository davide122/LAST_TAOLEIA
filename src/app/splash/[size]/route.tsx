/* eslint-disable @next/next/no-img-element -- ImageResponse renders these to pixels at build time. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { SPLASH_DEVICES, splashSize } from "@/lib/splash";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return [...new Set(SPLASH_DEVICES.map(splashSize))].map((size) => ({ size }));
}

/** iPhone launch screen of the installed app: Taoleia's portrait and name on the lagoon night blue. */
export async function GET(_request: Request, { params }: RouteContext<"/splash/[size]">) {
  const [width, height] = (await params).size.split("x").map(Number) as [number, number];
  const s = width / 1170;
  const diameter = Math.round(width * 0.46);
  const [display, body, photo] = await Promise.all([
    readFile(join(process.cwd(), "src/app/fonts/fraunces-latin.ttf")),
    readFile(join(process.cwd(), "src/app/fonts/inter-latin.ttf")),
    (async () => {
      // Crop in 720 px units; the rest image may be stored larger.
      const rest = sharp(join(process.cwd(), "public/taoleia-rest-hd.webp"));
      const k = ((await rest.metadata()).width ?? 720) / 720;
      return rest.extract({ left: Math.round(110 * k), top: 0, width: Math.round(500 * k), height: Math.round(500 * k) })
        .resize(diameter, diameter).jpeg({ quality: 90 }).toBuffer();
    })(),
  ]);
  return new ImageResponse(
    (
      <div style={{
        width, height, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        background: "linear-gradient(180deg, #0a323a 0%, #061f24 55%, #04171b 100%)", fontFamily: "Inter",
      }}>
        <div style={{
          position: "absolute", top: height * 0.42 - width * 0.55, left: width * 0.5 - width * 0.55,
          width: width * 1.1, height: width * 1.1, borderRadius: width,
          background: "radial-gradient(circle, rgba(247,196,164,0.16) 0%, rgba(247,196,164,0.05) 40%, rgba(6,31,36,0) 70%)",
        }} />
        <div style={{
          display: "flex", padding: 10 * s, borderRadius: diameter, marginTop: -height * 0.06,
          border: `${3 * s}px solid rgba(247,196,164,0.85)`, boxShadow: "0 30px 80px rgba(0,0,0,0.45)",
        }}>
          <img src={`data:image/jpeg;base64,${photo.toString("base64")}`} width={diameter} height={diameter}
            style={{ borderRadius: diameter, objectFit: "cover" }} alt="" />
        </div>
        <div style={{ display: "flex", marginTop: 70 * s, fontFamily: "Fraunces", fontSize: 150 * s, color: "#fef9f0", letterSpacing: -3 * s, lineHeight: 1 }}>
          Taoleia<span style={{ color: "#e3742e" }}>.</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 34 * s, color: "#f7c4a4", fontSize: 34 * s, letterSpacing: 9 * s }}>
          <div style={{ width: 54 * s, height: 2 * s, background: "rgba(247,196,164,0.6)", marginRight: 22 * s }} />
          THAT&apos;S TAORMINA
          <div style={{ width: 54 * s, height: 2 * s, background: "rgba(247,196,164,0.6)", marginLeft: 22 * s }} />
        </div>
      </div>
    ),
    {
      width, height,
      fonts: [
        { name: "Fraunces", data: display, weight: 600, style: "normal" },
        { name: "Inter", data: body, weight: 500, style: "normal" },
      ],
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    },
  );
}
