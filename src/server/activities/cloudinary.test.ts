import { createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { imageUrl, MAX_IMAGE_BYTES } from "@/lib/image-url";
import { signActivityUpload, verifyActivityUploads } from "./cloudinary";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function credentials() {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "test");
  vi.stubEnv("CLOUDINARY_API_KEY", "example-key");
  vi.stubEnv("CLOUDINARY_API_SECRET", "example-secret");
}

it("signs a restricted path and never returns the Cloudinary secret", () => {
  credentials();
  const { endpoint, params } = signActivityUpload(42)!;
  const { api_key, signature, ...upload } = params;
  expect(endpoint).toBe("https://api.cloudinary.com/v1_1/test/image/upload");
  expect(api_key).toBe("example-key");
  expect(upload).toMatchObject({ allowed_formats: "jpg,jpeg,png,webp,heic", asset_folder: "taoleia/activities/42", overwrite: "false" });
  expect(upload.public_id).toMatch(/^taoleia\/activities\/42\/[a-f0-9-]+$/);
  const payload = Object.entries(upload).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&");
  expect(signature).toBe(createHash("sha1").update(payload + "example-secret").digest("hex"));
  expect(JSON.stringify(params)).not.toContain("example-secret");
});

it("checks actual Cloudinary size, format, URL and activity scope before storing", async () => {
  credentials();
  const publicId = signActivityUpload(42)!.params.public_id;
  const url = `https://res.cloudinary.com/test/image/upload/v123/${publicId}.heic`;
  const upload = { url, cloudinary_public_id: publicId };
  const fetch = vi.fn<(url: URL) => Promise<Response>>().mockImplementation(async () =>
    Response.json({ resources: [{ public_id: publicId, secure_url: url, format: "heic", bytes: MAX_IMAGE_BYTES }] }));
  vi.stubGlobal("fetch", fetch);

  expect(await verifyActivityUploads(23, [upload])).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
  expect(await verifyActivityUploads(42, [upload])).toBe(true);
  expect(fetch.mock.calls[0][0].searchParams.getAll("public_ids[]")).toEqual([publicId]);
  expect(await verifyActivityUploads(42, [{ ...upload, url: "https://example.test/other.jpg" }])).toBe(false);
  fetch.mockImplementation(async () =>
    Response.json({ resources: [{ public_id: publicId, secure_url: url, format: "heic", bytes: MAX_IMAGE_BYTES + 1 }] }));
  expect(await verifyActivityUploads(42, [upload])).toBe(false);
});

it("resizes Cloudinary delivery and leaves existing external URLs intact", () => {
  const original = "https://res.cloudinary.com/test/image/upload/v123/taoleia/photo.heic";
  const card = imageUrl(original, { w: 800, h: 450 });
  expect(card).toContain("/f_auto,q_auto,c_fill,w_800,h_450/v123/");
  expect(imageUrl(card, { w: 88, h: 88, dpr: true })).toBe(
    "https://res.cloudinary.com/test/image/upload/f_auto,q_auto,c_fill,w_88,h_88,dpr_auto/v123/taoleia/photo.heic",
  );
  expect(imageUrl("https://example.test/photo.jpg", { w: 88, h: 88 })).toBe("https://example.test/photo.jpg");
});
