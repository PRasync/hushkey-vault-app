import { randomBelow, suggestPassphrase } from "./vaultKey";

const LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
const SETS = {
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  numbers: "0123456789",
  symbols: "!@#$%^&*()_+~`|}{[]:;?><,./-=",
};

const pick = (characters: string) => characters[randomBelow(characters.length)];

/** A random password with at least one character of every chosen kind */
export function generatePassword(
  length: number,
  options: { uppercase: boolean; numbers: boolean; symbols: boolean }
): string {
  const sets = [LOWERCASE, ...(["uppercase", "numbers", "symbols"] as const)
    .filter((kind) => options[kind])
    .map((kind) => SETS[kind])];
  if (length < sets.length) throw new Error(`Use at least ${sets.length} characters`);

  const all = sets.join("");
  const result = [...sets.map(pick), ...Array.from({ length: length - sets.length }, () => pick(all))];
  // Mix, so that the first characters do not always have the same kind
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result.join("");
}

/** Five random words: "shanty-polka-sierra-dried-richness" */
export const generateMemorablePassword = async () =>
  (await suggestPassphrase()).replaceAll(" ", "-");

export const generateTOTP = async (secret: string): Promise<string> => {
    if(!secret) return '';
    try {
        // Simple Base32 decode (RFC 4648)
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        let bits = "";
        
        const cleanedSecret = secret.replace(/\s/g, '').toUpperCase();
        
        for (let i = 0; i < cleanedSecret.length; i++) {
            const val = alphabet.indexOf(cleanedSecret[i]);
            if (val === -1) continue;
            bits += val.toString(2).padStart(5, '0');
        }

        const bytes = new Uint8Array(Math.ceil(bits.length / 8));
        for (let i = 0; i < bytes.length; i++) {
            bytes[i] = parseInt(bits.substr(i * 8, 8), 2) || 0;
        }

        const epoch = Math.round(new Date().getTime() / 1000.0);
        const time = Math.floor(epoch / 30); // 30 second step

        const buffer = new ArrayBuffer(8);
        const view = new DataView(buffer);
        view.setUint32(4, time, false); // Big-endian

        const key = await window.crypto.subtle.importKey(
            "raw",
            bytes,
            { name: "HMAC", hash: "SHA-1" },
            false,
            ["sign"]
        );

        const signature = await window.crypto.subtle.sign("HMAC", key, buffer);
        const sigBytes = new Uint8Array(signature);
        
        const offset = sigBytes[sigBytes.length - 1] & 0xf;
        const binary =
            ((sigBytes[offset] & 0x7f) << 24) |
            ((sigBytes[offset + 1] & 0xff) << 16) |
            ((sigBytes[offset + 2] & 0xff) << 8) |
            (sigBytes[offset + 3] & 0xff);
            
        const otp = binary % 1000000;
        return otp.toString().padStart(6, '0');
    } catch (e) {
        console.error("TOTP Error", e);
        return "ERROR";
    }
};