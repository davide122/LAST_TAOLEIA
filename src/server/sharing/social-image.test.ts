import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { expect, it } from "vitest";
import { homeImage, jpegResponse, renderSocialImage } from "./social-image";

it("renders a photo, brand fallback and the home preview as progressive 1200×630 JPEGs below 300 KB", async () => {
  const photo = await readFile("public/landings/costa-ionica.webp");
  const place = { kind: "place", lang: "en", title: "Teatro Antico di Taormina", subtitle: "Monument" } as const;
  const images = await Promise.all([
    renderSocialImage(place, photo),
    renderSocialImage(place, Buffer.from("invalid image")),
    renderSocialImage(homeImage),
  ]);

  for (const image of images) {
    expect([...image.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(image.byteLength).toBeLessThan(300_000);
    expect(await sharp(image).metadata()).toMatchObject({ width: 1200, height: 630, format: "jpeg", isProgressive: true });
    const response = jpegResponse(image);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=3600");
  }
  expect(images[0].equals(images[1])).toBe(false);
});
