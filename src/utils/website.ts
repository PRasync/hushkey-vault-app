export interface Website {
  scheme: "https" | "http";
  /** Everything after :// */
  rest: string;
}

/** Take a typed, pasted or saved address apart. https unless it says http. */
export function parseWebsite(text: string): Website {
  let rest = text.trim();
  let scheme: Website["scheme"] = "https";
  // Pasted into the field after a typed one: https://https://example.com
  for (let match; (match = rest.match(/^(https?):\/{1,2}/i)); ) {
    scheme = match[1].toLowerCase() as Website["scheme"];
    rest = rest.slice(match[0].length).trim();
  }
  return { scheme, rest };
}

export const toUrl = ({ scheme, rest }: Website) => (rest ? `${scheme}://${rest}` : "");

/** A full address for a link, or null. Only websites: never javascript: or data: */
export function websiteUrl(text?: string): URL | null {
  if (!text?.trim()) return null;
  const site = parseWebsite(text);
  if (/\s/.test(site.rest) || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(site.rest)) return null;
  try {
    const url = new URL(toUrl(site));
    return url.hostname ? url : null;
  } catch {
    return null;
  }
}
