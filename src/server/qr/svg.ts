import "server-only";
import { siteUrl } from "@/lib/site";
import qrcodegen from "./qrcodegen";

export function sourceUrl(slug: string, kiosk = false) {
  const url = new URL(kiosk ? "/totem" : "/", siteUrl());
  url.searchParams.set("src", slug);
  return url.href;
}

export function qrDrawing(url: string) {
  const qr = qrcodegen.QrCode.encodeText(url, qrcodegen.QrCode.Ecc.MEDIUM);
  const border = 4;
  const size = qr.size + 2 * border;
  const modules: string[] = [];
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.getModule(x, y)) modules.push(`M${x + border} ${y + border}h1v1h-1z`);
    }
  }
  return { size, path: modules.join("") };
}
