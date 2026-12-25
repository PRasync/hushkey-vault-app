/**
 * Security alert emails.
 *
 * The app only says what happened ({ kind }). The address, the text, the
 * device and the time come from here, so this cannot be used to send anything
 * else, or to anyone else.
 *
 * Secrets (Supabase -> Edge Functions -> Secrets):
 *   RESEND_API_KEY  required
 *   EMAIL_FROM      "HushKey Vault <alerts@your-domain.com>". Without it,
 *                   Resend's test sender is used. That one reaches only the
 *                   address of your own Resend account.
 *   APP_URL         address of the app, for the button
 */
// @ts-ignore: resolved by Supabase Edge Functions
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (name: string) => Deno.env.get(name) || undefined;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

interface Alert {
  subject: string;
  title: string;
  text: string;
  advice: string;
}

const NOT_YOU = "Change your sign-in password in the Settings of HushKey right away. That also signs out all other devices.";

const ALERTS: Record<string, Alert> = {
  new_device: {
    subject: "New sign-in to your HushKey account",
    title: "New sign-in",
    text: "Someone signed in to your account on a device or browser we have not seen before. Your vault stays locked until the passphrase is entered.",
    advice: NOT_YOU,
  },
  failed_unlock: {
    subject: "Several failed tries to unlock your HushKey vault",
    title: "Failed unlock tries",
    text: "Someone tried to unlock your vault several times and failed. The vault is still locked.",
    advice: NOT_YOU,
  },
  passphrase_changed: {
    subject: "Your HushKey passphrase or recovery code was changed",
    title: "Passphrase or recovery code changed",
    text: "A new passphrase or recovery code was set for your vault. The old one no longer works.",
    advice: "Unlock your vault with your PIN on a device you trust, and set a new passphrase and recovery code in Settings, Unlock Methods. Then change your sign-in password.",
  },
  recovery_used: {
    subject: "Your HushKey recovery code was used",
    title: "Recovery code used",
    text: "Your vault was opened with the recovery code.",
    advice: "Unlock your vault with your PIN on a device you trust, and set a new passphrase and recovery code in Settings, Unlock Methods. Then change your sign-in password.",
  },
  test: {
    subject: "Test email from HushKey",
    title: "Your alert emails work",
    text: "You asked for this test. We write to you when something important happens with your account.",
    advice: "",
  },
};

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** "Chrome on Windows" */
function describeDevice(userAgent: string): string {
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

function describeTime(timeZone: unknown): string {
  const format = (zone: string) =>
    `${new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: zone }).format(new Date())} (${zone})`;
  try {
    return format(String(timeZone));
  } catch {
    return format("UTC");
  }
}

export function buildEmail(alert: Alert, facts: [string, string][], appUrl?: string) {
  const rows = facts
    .map(([name, value]) => `<tr><td style="padding:6px 16px 6px 0;color:#6b7280;font-size:14px;white-space:nowrap">${name}</td><td style="padding:6px 0;color:#111827;font-size:14px">${escape(value)}</td></tr>`)
    .join("");
  const advice = alert.advice
    ? `<p style="margin:0 0 6px;color:#111827;font-size:15px"><strong>Was this you?</strong> Then you need not do anything.</p>
       <p style="margin:0 0 24px;color:#374151;font-size:15px;line-height:22px"><strong>Not you?</strong> ${escape(alert.advice)}</p>`
    : "";
  const button = appUrl
    ? `<a href="${escape(appUrl)}" style="display:inline-block;background:#7c3aed;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 24px;border-radius:8px">Open HushKey</a>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${escape(alert.subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${escape(alert.text)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#6d28d9;padding:20px 32px;color:#ffffff;font-size:18px;font-weight:700">HushKey Vault</td></tr>
<tr><td style="padding:32px">
<h1 style="margin:0 0 12px;color:#111827;font-size:22px">${escape(alert.title)}</h1>
<p style="margin:0 0 20px;color:#374151;font-size:15px;line-height:22px">${escape(alert.text)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;width:100%">${rows}</table>
${advice}${button}
</td></tr>
<tr><td style="padding:20px 32px;background:#f9fafb;color:#6b7280;font-size:12px;line-height:18px">HushKey never asks for your PIN, passphrase or recovery code by email.<br>You can turn these emails off in Settings, Notifications.</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    alert.title, alert.text,
    facts.map(([name, value]) => `${name}: ${value}`).join("\n"),
    alert.advice && `Was this you? Then you need not do anything.\nNot you? ${alert.advice}`,
    appUrl,
    "HushKey never asks for your PIN, passphrase or recovery code by email.",
  ].filter(Boolean).join("\n\n");
  return { html, text };
}

// @ts-ignore: Deno is there on Supabase
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  // The anon key is public, so only the login of a user counts
  const authorization = req.headers.get("Authorization");
  if (!authorization) return answer(401, { error: "unauthorized" });
  const url = env("SUPABASE_URL")!;
  const asUser = createClient(url, env("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user?.email) return answer(401, { error: "unauthorized" });

  const { kind, timeZone } = await req.json().catch(() => ({}));
  const alert = Object.hasOwn(ALERTS, kind) ? ALERTS[kind] : undefined;
  if (!alert) return answer(400, { error: "unknown_kind" });

  const apiKey = env("RESEND_API_KEY");
  if (!apiKey) return answer(503, { error: "not_configured" });

  const asServer = createClient(url, env("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: claimId, error: claimError } = await asServer.rpc("claim_security_email", {
    p_user_id: user.id,
    p_kind: kind,
  });
  if (claimError) {
    console.error("claim_security_email:", claimError.message);
    return answer(503, { error: "database_not_ready" });
  }
  if (!claimId) return answer(429, { error: "too_many" });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim();
  const facts: [string, string][] = [
    ["Account", user.email],
    ["Time", describeTime(timeZone)],
    ["Device", describeDevice(req.headers.get("user-agent") ?? "")],
  ];
  if (ip) facts.push(["IP address", ip]);

  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      from: env("EMAIL_FROM") ?? "HushKey Vault <onboarding@resend.dev>",
      to: [user.email],
      subject: alert.subject,
      ...buildEmail(alert, facts, env("APP_URL")),
    }),
  }).catch((error) => new Response(String(error), { status: 502 }));

  if (!result.ok) {
    const reason = await result.text();
    console.error(`Resend answered ${result.status}: ${reason}`);
    // Not sent, so it does not count
    await asServer.from("security_emails").delete().eq("id", claimId);
    // 403: the sender domain is not verified yet
    return answer(502, { error: result.status === 403 ? "sender_not_verified" : "not_sent" });
  }
  return answer(200, { sent: true });
});
