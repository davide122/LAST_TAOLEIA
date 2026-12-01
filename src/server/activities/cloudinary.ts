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

type Upload = { cloudinary_public_id: string; url: string };

export async function verifyActivityUploads(activityId: number, uploads: Upload[]) {
  if (!uploads.length) return true;
  const credentials = config();
  const prefix = `${assetFolder(activityId)}/`;
  const validIds = uploads.every(({ cloudinary_public_id: id }) =>
    id.startsWith(prefix) && z.uuid().safeParse(id.slice(prefix.length)).success);
  if (!credentials || !validIds) return false;

  const url = new URL(`https://api.cloudinary.com/v1_1/${credentials.cloud}/resources/image/upload`);
  url.searchParams.set("max_results", String(uploads.length));
  for (const id of new Set(uploads.map((image) => image.cloudinary_public_id))) url.searchParams.append("public_ids[]", id);
  const auth = Buffer.from(`${credentials.key}:${credentials.secret}`).toString("base64");
  const response = await fetch(url, {
    headers: { Authorization: `Basic ${auth}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return false;
  const results = z.object({ resources: z.array(Resource) }).safeParse(await response.json());
  if (!results.success) return false;
  const byId = new Map(results.data.resources.map((resource) => [resource.public_id, resource.secure_url]));
  return uploads.every((image) => byId.get(image.cloudinary_public_id) === image.url);
}
