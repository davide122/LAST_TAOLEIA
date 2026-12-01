import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { IMAGE_FORMATS, MAX_IMAGE_BYTES } from "@/lib/image-url";

function config() {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  return cloud && /^[\w-]+$/.test(cloud) && key && secret ? { cloud, key, secret } : null;
}

export function cloudinaryConfigured() {
  return config() !== null;
}

function assetFolder(activityId: number) {
  return `taoleia/activities/${activityId}`;
}

export function signActivityUpload(activityId: number) {
  const credentials = config();
  if (!credentials) return null;
  const folder = assetFolder(activityId);
  const params = {
    allowed_formats: IMAGE_FORMATS.join(","),
    asset_folder: folder,
    overwrite: "false",
    public_id: `${folder}/${randomUUID()}`,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const joined = Object.keys(params).sort().map((key) => `${key}=${params[key as keyof typeof params]}`).join("&");
  const signature = createHash("sha1").update(joined + credentials.secret).digest("hex");
  return { endpoint: `https://api.cloudinary.com/v1_1/${credentials.cloud}/image/upload`, params: { ...params, signature, api_key: credentials.key } };
}

const Resource = z.object({
  public_id: z.string(),
  secure_url: z.url({ protocol: /^https$/ }),
  bytes: z.number().int().positive().max(MAX_IMAGE_BYTES),
  format: z.enum(IMAGE_FORMATS),
});

export async function verifyActivityUpload(activityId: number, publicId: string, url: string) {
  const credentials = config();
  const prefix = `${assetFolder(activityId)}/`;
  if (!credentials || !publicId.startsWith(prefix) || !z.uuid().safeParse(publicId.slice(prefix.length)).success) return false;
  const auth = Buffer.from(`${credentials.key}:${credentials.secret}`).toString("base64");
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${credentials.cloud}/resources/image/upload/${encodeURIComponent(publicId)}`,
    { headers: { Authorization: `Basic ${auth}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) },
  );
  if (!response.ok) return false;
  const resource = Resource.safeParse(await response.json());
  return resource.success && resource.data.public_id === publicId && resource.data.secure_url === url;
}
