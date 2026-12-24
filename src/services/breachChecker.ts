/**
 * Breach Checker Service - Have I Been Pwned Integration
 * Only the first 5 characters of the hash leave the device.
 */

/** Undefined: could not be checked. That is not the same as safe. */
export type BreachCount = number | undefined;

const PAUSE_MS = 200;
/** After this many failures in a row, the service is taken as unreachable */
const MAX_FAILURES = 3;

async function sha1Hash(password: string): Promise<string> {
  const data = new TextEncoder().encode(password);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", data));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** How often the password was seen in known breaches. Throws when unknown. */
export async function checkPasswordBreach(password: string): Promise<number> {
  const hash = await sha1Hash(password);
  const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
  // An error page has no matches either, and would look like "safe"
  if (!response.ok) throw new Error(`Breach service answered ${response.status}`);

  for (const line of (await response.text()).split("\n")) {
    const [suffix, count] = line.trim().split(":");
    if (suffix === hash.slice(5)) return parseInt(count);
  }
  return 0;
}

export async function checkMultiplePasswords(
  passwords: string[],
  onProgress?: (current: number, total: number) => void
): Promise<Map<string, BreachCount>> {
  const unique = [...new Set(passwords)];
  const results = new Map<string, BreachCount>();
  let failures = 0;

  for (const [i, password] of unique.entries()) {
    if (failures >= MAX_FAILURES) break; // the rest stays unknown
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    try {
      results.set(password, await checkPasswordBreach(password));
      failures = 0;
    } catch (error) {
      console.error("Breach check failed:", error);
      failures++;
    }
    onProgress?.(i + 1, unique.length);
  }
  return results;
}
