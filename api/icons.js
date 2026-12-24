/**
 * Website icons, for Vercel.
 *
 * The app asks this function, and this function asks the icon services. They
 * see only our server, not who wants to know. The names come in the body of a
 * POST, so they are not in any address or access log, and nothing is stored.
 */
import { isPublicHost } from "./_publicHost.js";

const SERVICES = [
  (host) => `https://www.google.com/s2/favicons?sz=64&domain=${host}`,
  (host) => `https://icons.duckduckgo.com/ip3/${host}.ico`,
];
const MAX_HOSTS = 20;
const MAX_BYTES = 100_000;
const TIME_LIMIT_MS = 8_000;

/** co.uk, com.au, org.in: nobody's website */
const isSuffix = (host) => /^(co|com|net|org|gov|edu|ac|ne|or|go|res|nic|mil)\.[a-z]{2}$/.test(host);

/** mail.shop.example.com, then shop.example.com, then example.com */
export function hostsToTry(host) {
  const parts = host.split(".");
  const hosts = [host];
  for (let i = 1; i <= parts.length - 2; i++) {
    const parent = parts.slice(i).join(".");
    if (!isSuffix(parent)) hosts.push(parent);
  }
  return hosts;
}

/** The icon as a data address, null when there is none, undefined when unsure */
async function findIcon(host, signal) {
  let unsure = false;
  for (const name of hostsToTry(host)) {
    for (const service of SERVICES) {
      try {
        const response = await fetch(service(name), { signal });
        const type = response.headers.get("content-type") ?? "";
        if (response.status >= 500 || response.status === 429) unsure = true;
        if (!response.ok || !type.startsWith("image/")) continue;
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length === 0 || bytes.length > MAX_BYTES) continue;
        return `data:${type.split(";")[0]};base64,${bytes.toString("base64")}`;
      } catch {
        unsure = true;
      }
    }
  }
  return unsure ? undefined : null;
}

const answer = (status, body) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export default {
  /** @param {Request} request */
  async fetch(request) {
    if (request.method !== "POST") return answer(405, { error: "Use POST" });
    // Only for our own pages
    const from = request.headers.get("sec-fetch-site");
    if (from && from !== "same-origin") return answer(403, { error: "Not allowed" });

    const body = await request.json().catch(() => null);
    const hosts = Array.isArray(body?.hosts) ? body.hosts : [];
    if (hosts.length === 0 || hosts.length > MAX_HOSTS || !hosts.every((h) => typeof h === "string")) {
      return answer(400, { error: `Send 1 to ${MAX_HOSTS} hosts` });
    }

    const signal = AbortSignal.timeout(TIME_LIMIT_MS);
    const icons = {};
    await Promise.all(
      [...new Set(hosts)].filter(isPublicHost).map(async (host) => {
        icons[host] = await findIcon(host, signal);
      })
    );
    return answer(200, { icons });
  },
};
