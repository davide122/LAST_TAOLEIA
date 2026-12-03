import { lookup } from "node:dns";
import { get } from "node:https";
import { BlockList, isIP } from "node:net";
import { imageUrl } from "@/lib/image-url";
import { safeHttpUrl } from "@/lib/itinerary";

const maxPhotoBytes = 5_000_000;
const privateNetworks = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  privateNetworks.addSubnet(network, bits, "ipv4");
}

export async function fetchPhoto(value: string, signal: AbortSignal, redirects = 2): Promise<Buffer | undefined> {
  const safe = safeHttpUrl(value);
  if (!safe || signal.aborted) return;
  const url = new URL(imageUrl(safe, { w: 1200, h: 630 }));
  if (url.protocol !== "https:" || url.port || isIP(url.hostname.replace(/[\[\]]/g, ""))) return;

  try {
    const response = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
      // Pin the validated address to the connection. Validate every redirect the same way.
      get(url, {
        signal, agent: false, family: 4,
        headers: { Accept: "image/jpeg,image/webp,image/png,image/avif,image/gif" },
        lookup(host, _options, callback) {
          lookup(host, { family: 4 }, (error, address, family) => {
            if (error || privateNetworks.check(address, "ipv4")) {
              callback(error ?? Object.assign(new Error("Non-public photo host"), { code: "EACCES" }), "", 4);
              return;
            }
            callback(null, address, family);
          });
        },
      }, resolve).on("error", reject);
    });
    if ([301, 302, 303, 307, 308].includes(response.statusCode ?? 0) && response.headers.location && redirects > 0) {
      response.destroy();
      return fetchPhoto(new URL(response.headers.location, url).href, signal, redirects - 1);
    }
    const type = response.headers["content-type"] ?? "";
    if (response.statusCode !== 200 || !/^image\/(?:jpeg|png|webp|avif|gif|heif|tiff)\b/i.test(type) ||
      Number(response.headers["content-length"]) > maxPhotoBytes) {
      response.destroy();
      return;
    }
    let bytes = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of response) {
      bytes += chunk.length;
      if (bytes > maxPhotoBytes) return;
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, bytes);
  } catch {
    return;
  }
}
