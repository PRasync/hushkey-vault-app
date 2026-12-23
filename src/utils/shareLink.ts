/**
 * Share links look like https://host/#/share/{token}#{key}.
 * Some QR scanners and chat apps encode the second "#" and parts of the key,
 * so read both forms.
 */
export function parseShareLink(href: string): {
  token: string | null;
  key: string | null;
} {
  const route = href.slice(href.indexOf("#") + 1);
  const match = route.match(/^\/share\/([^#%/?]+)(?:(?:#|%23)(.+))?$/i);
  if (!match) return { token: null, key: null };

  const [, token, rawKey] = match;
  if (!rawKey) return { token, key: null };
  try {
    return { token, key: decodeURIComponent(rawKey) };
  } catch {
    return { token, key: rawKey };
  }
}
