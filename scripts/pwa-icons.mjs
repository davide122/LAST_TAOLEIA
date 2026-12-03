// Regenerates the PWA / home-screen icons from Taoleia's portrait.
//   node scripts/pwa-icons.mjs
import sharp from "sharp";

const source = "public/taoleia-rest-hd.webp"; // square; crops below are in 720 px units
const ink = "#061f24";

// "any": head and shoulders, full bleed (launchers and iOS round the corners themselves).
const head = { left: 128, top: 4, width: 464, height: 464 };
// "maskable": wider, so the face stays inside Android's central safe circle (80%).
const wide = { left: 100, top: 0, width: 520, height: 520 };

const k = (await sharp(source).metadata()).width / 720;
const scaled = (r) => Object.fromEntries(Object.entries(r).map(([key, v]) => [key, Math.round(v * k)]));

async function icon(region, size, file) {
  await sharp(source).extract(scaled(region)).resize(size, size, { kernel: "lanczos3" })
    .flatten({ background: ink }).sharpen({ sigma: 0.6 })
    .png({ compressionLevel: 9, palette: true, quality: 92, effort: 10, dither: 0.6 }).toFile(`public/${file}`);
  console.log(file);
}

await icon(head, 512, "android-chrome-512x512.png");
await icon(head, 192, "android-chrome-192x192.png");
await icon(head, 180, "apple-touch-icon.png");
await icon(wide, 512, "maskable-512x512.png");
