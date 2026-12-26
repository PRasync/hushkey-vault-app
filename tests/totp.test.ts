import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateTOTP } from "../src/services/passwordGenerator";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

const codeAt = (seconds: number, secret: string) => {
  vi.setSystemTime(seconds * 1000);
  return generateTOTP(secret);
};
/** "12345678901234567890", the key of the examples in RFC 6238 */
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

it("makes the codes of the standard (RFC 6238, last 6 digits)", async () => {
  const examples: [number, string][] = [
    [59, "287082"], [1111111109, "081804"], [1111111111, "050471"],
    [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"],
  ];
  for (const [seconds, code] of examples) expect(await codeAt(seconds, SECRET)).toBe(code);
});

it("changes every 30 seconds, not in between", async () => {
  const code = await codeAt(1111111110, SECRET);
  expect(await codeAt(1111111139, SECRET)).toBe(code);
  expect(await codeAt(1111111140, SECRET)).not.toBe(code);
  expect(await codeAt(1111111109, SECRET)).not.toBe(code);
});

it("takes secrets as websites show them: small letters and spaces", async () => {
  expect(await codeAt(59, "gezd gnbv gy3t qojq gezd gnbv gy3t qojq")).toBe("287082");
  expect(await codeAt(59, "")).toBe("");
});
