export const IMAGE_FORMATS = ["jpg", "jpeg", "png", "webp", "heic"] as const;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function imageUrl(url: string, { w, h, dpr = false }: { w: number; h: number; dpr?: boolean }) {
  const match = /^(https?:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/)(.*)$/i.exec(url);
  if (!match || match[2].startsWith("s--")) return url;
  // Replace our own sizing when reusing an already sized card in a smaller view.
  const path = match[2].replace(/^f_auto,q_auto,c_fill,w_\d+,h_\d+(?:,dpr_auto)?\//, "");
  return `${match[1]}f_auto,q_auto,c_fill,w_${w},h_${h}${dpr ? ",dpr_auto" : ""}/${path}`;
}
