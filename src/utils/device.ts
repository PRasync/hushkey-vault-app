/** "Chrome on Windows", instead of the long technical text of the browser */
export function describeDevice(userAgent = navigator.userAgent): string {
  const find = (list: [RegExp, string][]) => list.find(([test]) => test.test(userAgent))?.[1];
  const browser = find([
    [/SamsungBrowser/, "Samsung Internet"], [/Edg/, "Edge"], [/OPR|Opera/, "Opera"],
    [/Firefox|FxiOS/, "Firefox"], [/Chrome|CriOS/, "Chrome"], [/Safari/, "Safari"],
  ]);
  const system = find([
    [/iPhone/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows"],
    [/CrOS/, "ChromeOS"], [/Mac OS X/, "Mac"], [/Linux/, "Linux"],
  ]);
  return browser && system ? `${browser} on ${system}` : browser ?? system ?? "Unknown device";
}
