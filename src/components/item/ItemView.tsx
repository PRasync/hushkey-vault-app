import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Eye, EyeOff, QrCode, Shield, ShieldAlert, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { ItemType, type Item } from "../../../types";
import { ask, toastError } from "../../stores/feedback";
import { analyzePassword } from "../../services/passwordAnalyzer";
import { generateTOTP } from "../../services/passwordGenerator";
import { checkUrlSupports2FA } from "../../services/twoFactorChecker";
import { generateWifiQR } from "../../services/wifiDetector";
import { lastDigits } from "../../utils/itemSummary";
import { CopyButton } from "../ui/CopyButton";
import { IconButton } from "../ui/IconButton";
import { WebsiteField } from "../WebsiteField";
import { CardPicture } from "./CardPicture";
import { FIELDS, spaced, type Field, type ItemData } from "./fields";

const labelClass = "text-sm text-gray-400";

const STRENGTH = {
  weak: { icon: ShieldAlert, text: "Weak", className: "text-red-400" },
  medium: { icon: Shield, text: "Medium", className: "text-amber-400" },
  strong: { icon: ShieldCheck, text: "Strong", className: "text-green-400" },
};

/** One value, with buttons to show and copy it */
const Value: React.FC<{
  id: string;
  label: string;
  /** What is copied */
  value: string;
  /** How it looks, when that is not the same */
  text?: string;
  /** Hidden until it is asked for. This is shown instead. */
  hidden?: string;
  mono?: boolean;
  half?: boolean;
  note?: React.ReactNode;
}> = ({ id, label, value, text = value, hidden, mono, half, note }) => {
  const [show, setShow] = useState(false);
  const isHidden = hidden !== undefined && !show;
  return (
    <div className={half ? "" : "sm:col-span-2"}>
      <dt className={labelClass}>{label}</dt>
      <dd className="flex items-start gap-1">
        <span className={`flex-1 min-w-0 py-1.5 text-white whitespace-pre-wrap [overflow-wrap:anywhere] ${mono && !isHidden ? "font-mono" : ""}`}>
          {isHidden ? hidden : text}
          {note && <span className="ml-3 text-sm font-sans whitespace-nowrap">{note}</span>}
        </span>
        {hidden !== undefined && (
          <IconButton label={`${show ? "Hide" : "Show"} ${label.toLowerCase()}`} className="w-9 h-9" onClick={() => setShow(!show)}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </IconButton>
        )}
        <CopyButton id={id} name={label.toLowerCase()} value={value} />
      </dd>
    </div>
  );
};

/** The code of the second step, with the time that is left */
const TwoFactorCode: React.FC<{ id: string; secret: string }> = ({ id, secret }) => {
  const [code, setCode] = useState("");
  const [left, setLeft] = useState(30);

  useEffect(() => {
    let active = true;
    const update = async () => {
      const next = await generateTOTP(secret);
      if (!active) return;
      setCode(next);
      setLeft(30 - (Math.floor(Date.now() / 1000) % 30));
    };
    void update();
    const timer = setInterval(update, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [secret]);

  return (
    <div className="sm:col-span-2">
      <dt className={labelClass}>Two-factor code</dt>
      <dd className="mt-1 flex items-center gap-3 pl-4 pr-2 py-3 bg-gray-950 border border-gray-800 rounded-xl">
        <span className="flex-1 text-2xl font-mono font-bold text-primary-300 tabular-nums">
          {code ? `${code.slice(0, 3)} ${code.slice(3)}` : "…"}
        </span>
        <span className={`text-sm tabular-nums ${left < 10 ? "text-amber-400" : "text-gray-400"}`}>{left} s</span>
        <CopyButton id={id} name="two-factor code" value={code} />
      </dd>
    </div>
  );
};

const SCHEMES: Record<string, [scheme: string, port: string]> = {
  mysql: ["mysql", "3306"], postgres: ["postgresql", "5432"], oracle: ["oracle", "1521"], mongo: ["mongodb", "27017"],
};

/** The text that programs use to connect. `password` can be dots, to show it. */
function connectionText(data: ItemData, password: string): string | null {
  const { dbType, username = "", port, databaseName = "" } = data;
  const host = data.host || "localhost";
  if (dbType === "mssql") {
    return `Server=${host},${port || 1433};Database=${databaseName};User Id=${username};Password=${password};`;
  }
  if (dbType === "redis") return `redis://${password ? `:${password}@` : ""}${host}:${port || 6379}`;
  if (!SCHEMES[dbType]) return null;
  const [scheme, defaultPort] = SCHEMES[dbType];
  return `${scheme}://${username}${password ? `:${password}` : ""}@${host}:${port || defaultPort}/${databaseName}`;
}

export const ItemView: React.FC<{
  item: Item;
  /** Opened with a link, by someone who cannot edit it */
  isShared?: boolean;
}> = ({ item, isShared }) => {
  const data = (item.data ?? {}) as ItemData;
  const [showQr, setShowQr] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const picture = useRef<HTMLDivElement>(null);
  // The full number is only on the page while the picture is made
  const [isSaving, setIsSaving] = useState(false);

  const savePicture = async () => {
    const sure = await ask({
      title: "Save the card as a picture?",
      message: "The picture shows the full card number. It is not protected by HushKey.",
      confirmText: "Save picture",
      type: "warning",
    });
    if (!sure) return;
    flushSync(() => setIsSaving(true));
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(picture.current!, { backgroundColor: null });
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `${item.name || "card"}.png`;
      link.click();
    } catch (error) {
      console.error("Save card picture:", error);
      toastError("The picture was not saved.");
    } finally {
      setIsSaving(false);
    }
  };

  const show = (field: Field) => {
    const { key, label, kind, options, half, mono } = field;
    const raw = data[key];
    if (!raw) return null;
    const value = String(raw);
    const common = { id: `${item.id}-${key}`, label, value, half };

    switch (kind) {
      case "website":
        return (
          <div key={key} className="sm:col-span-2">
            <WebsiteField label={label} value={value} onChange={() => {}} isEditing={false} labelClass={labelClass} />
          </div>
        );
      case "password": {
        const { icon: Icon, text, className } = STRENGTH[analyzePassword(value).strength];
        return (
          <Value key={key} {...common} mono hidden="••••••••••"
            note={<span className={`inline-flex items-center gap-1 ${className}`}><Icon size={16} /> {text}</span>} />
        );
      }
      case "secret":
        return <Value key={key} {...common} mono hidden="••••" />;
      case "longSecret":
        return <Value key={key} {...common} mono hidden="••••••••••" />;
      case "number":
        return <Value key={key} {...common} text={spaced(value)} hidden={lastDigits(value) || "••••"} />;
      case "date":
        return <Value key={key} {...common} text={isNaN(Date.parse(value)) ? value : new Date(value).toLocaleDateString(undefined, { dateStyle: "long", timeZone: "UTC" })} />;
      case "select":
        return (
          <div key={key} className={half ? "" : "sm:col-span-2"}>
            <dt className={labelClass}>{label}</dt>
            <dd className="py-1.5 text-white">{options!.find(([option]) => option === value)?.[1] ?? value}</dd>
          </div>
        );
      case "expiry":
        return null; // shown above the fields when it matters
      default:
        return <Value key={key} {...common} mono={mono} />;
    }
  };

  const groups = (FIELDS[item.type] ?? []) // a link can hold a type from a newer version
    .map((group) => ({ ...group, values: group.fields.map(show).filter(Boolean) }))
    .filter(({ values }) => values.length > 0);
  const connection = item.type === ItemType.DATABASE ? connectionText(data, data.password ?? "") : null;

  return (
    <div className="space-y-6">
      {item.type === ItemType.CARD && data.number && (
        <div>
          <CardPicture name={item.name} data={data} />
          {isSaving && (
            <div className="fixed -left-[9999px] w-96" aria-hidden="true">
              <CardPicture ref={picture} name={item.name} data={data} full />
            </div>
          )}
        </div>
      )}

      {groups.map(({ title, values }, index) => (
        <section key={title ?? index}>
          {title && <h2 className="mb-3 font-bold text-white">{title}</h2>}
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-4">{values}</dl>
        </section>
      ))}

      {data.totp && (
        <dl><TwoFactorCode id={`${item.id}-totp`} secret={data.totp} /></dl>
      )}

      {connection && (
        <dl>
          <Value id={`${item.id}-connection`} label="Connection text" value={connection} mono
            hidden={connectionText(data, data.password ? "••••" : "") ?? undefined} />
        </dl>
      )}

      {!isShared && item.type === ItemType.LOGIN && !data.totp && checkUrlSupports2FA(data.url) && (
        <p className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 text-sm text-amber-200">
          This website offers two-factor sign-in. Turn it on there, then add the key here with Edit.
        </p>
      )}

      {item.type === ItemType.WIFI && data.ssid && (
        showQr ? (
          <div className="w-fit p-5 bg-white rounded-2xl text-center">
            <QRCodeSVG value={generateWifiQR(data.ssid, data.password ?? "", data.securityType || "WPA2")} size={200} level="M" />
            <p className="mt-3 text-sm font-medium text-gray-900">Scan to connect</p>
          </div>
        ) : (
          <button onClick={() => setShowQr(true)} className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white text-sm font-medium">
            <QrCode size={18} /> Show QR code to connect
          </button>
        )
      )}

      {item.type === ItemType.CARD && (
        <div className="flex flex-wrap gap-3 empty:hidden">
          {data.number && (
            <button onClick={savePicture} className="h-11 px-4 rounded-xl bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white text-sm font-medium">
              Save as picture
            </button>
          )}
          {data.cardImage && (
            <button onClick={() => setShowPhoto(!showPhoto)} className="h-11 px-4 rounded-xl bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white text-sm font-medium">
              {showPhoto ? "Hide photo" : "Show photo"}
            </button>
          )}
          {showPhoto && <img src={data.cardImage} alt="Photo of the card" className="w-full max-w-sm rounded-xl" />}
        </div>
      )}

      {item.notes && item.type !== ItemType.NOTE && (
        <section className="pt-5 border-t border-gray-800">
          <h2 className={labelClass}>Notes</h2>
          <p className="py-1.5 text-white whitespace-pre-wrap [overflow-wrap:anywhere]">{item.notes}</p>
        </section>
      )}
    </div>
  );
};
