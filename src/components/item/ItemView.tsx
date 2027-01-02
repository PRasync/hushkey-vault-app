import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Eye, EyeOff, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { ItemType, type Item } from "../../../types";
import { ask, toastError } from "../../stores/feedback";
import { analyzePassword } from "../../services/passwordAnalyzer";
import { generateTOTP } from "../../services/passwordGenerator";
import { checkUrlSupports2FA } from "../../services/twoFactorChecker";
import { generateWifiQR } from "../../services/wifiDetector";
import { lastDigits } from "../../utils/itemSummary";
import { readOwnFields } from "../../utils/ownFields";
import { CopyButton } from "../ui/CopyButton";
import { FieldGroup } from "../ui/FieldGroup";
import { IconButton } from "../ui/IconButton";
import { Notice } from "../ui/Notice";
import { SecretText } from "../ui/SecretBox";
import { StrengthMeter } from "../ui/StrengthMeter";
import { Button } from "../ui/Button";
import { WebsiteField } from "../WebsiteField";
import { CardPicture } from "./CardPicture";
import { FIELDS, spaced, type Field, type ItemData } from "./fields";

const STRENGTH = {
  weak: { level: 1 as const, text: "Weak", className: "text-fix" },
  medium: { level: 2 as const, text: "Fair", className: "text-lamp" },
  strong: { level: 3 as const, text: "Strong", className: "text-ok" },
};

const longDate = (value: string) =>
  isNaN(Date.parse(value)) ? value : new Date(value).toLocaleDateString(undefined, { dateStyle: "long", timeZone: "UTC" });

/** One value inside a FieldGroup, with buttons to show and copy it */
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
  /** Coloured digits and symbols when revealed */
  secretColors?: boolean;
  half?: boolean;
  pair?: boolean;
  top?: boolean;
  note?: React.ReactNode;
}> = ({ id, label, value, text = value, hidden, mono, secretColors, half, pair, top, note }) => {
  const [show, setShow] = useState(false);
  const isHidden = hidden !== undefined && !show;
  return (
    <div className={`hk-field ${half ? "hk-field-half" : pair ? "hk-field-pair" : ""} ${top ? "hk-field-top" : ""}`}>
      <span>{label}</span>
      <div className="mt-0.5 flex items-center gap-1 min-h-[29px]">
        <span
          className={`flex-1 min-w-0 py-0.5 text-value text-ink whitespace-pre-wrap [overflow-wrap:anywhere] ${
            mono && !isHidden ? "font-mono text-secret" : ""
          }`}
        >
          {isHidden ? (
            <span className="tracking-widest text-dim">{hidden}</span>
          ) : secretColors ? (
            <SecretText value={text} />
          ) : (
            text
          )}
          {note && <span className="ml-3 inline-flex items-center gap-2 font-sans whitespace-nowrap">{note}</span>}
        </span>
        {hidden !== undefined && (
          <IconButton
            label={`${show ? "Hide" : "Show"} ${label.toLowerCase()}`}
            className="w-8 h-8"
            onClick={() => setShow(!show)}
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </IconButton>
        )}
        <CopyButton id={id} name={label.toLowerCase()} value={value} />
      </div>
    </div>
  );
};

/** The code of the second step, with the time ring that counts down */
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
    <div className="hk-field">
      <span>Two-factor code</span>
      <div className="mt-1 flex items-center gap-2.5">
        <span className="flex-1 text-code font-mono text-ink tabular-nums">
          {code ? `${code.slice(0, 3)} ${code.slice(3)}` : "…"}
        </span>
        <svg className="hk-ring" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <circle
            cx="12"
            cy="12"
            r="9"
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={1 - left / 30}
          />
        </svg>
        <span className="sr-only">{left} seconds left</span>
        <CopyButton id={id} name="two-factor code" value={code} />
      </div>
    </div>
  );
};

const SCHEMES: Record<string, [scheme: string, port: string]> = {
  mysql: ["mysql", "3306"],
  postgres: ["postgresql", "5432"],
  oracle: ["oracle", "1521"],
  mongo: ["mongodb", "27017"],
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
  const ownFields = readOwnFields(data).filter(({ value }) => value.trim());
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

  const renderField = (field: Field, top: boolean) => {
    const { key, label, kind, options, mono, half, pair } = field;
    const raw = data[key];
    if (!raw) return null;
    const value = String(raw);
    const common = { id: `${item.id}-${key}`, label, value, half, pair, top };

    switch (kind) {
      case "website":
        return (
          <WebsiteField
            key={key}
            half={half}
            pair={pair}
            top={top}
            label={label}
            value={value}
            onChange={() => {}}
            isEditing={false}
            labelClass=""
          />
        );
      case "password": {
        const { level, text, className } = STRENGTH[analyzePassword(value).strength];
        return (
          <Value
            key={key}
            {...common}
            mono
            secretColors
            hidden="••••••••••••"
            note={
              <>
                <StrengthMeter level={level} />
                <span className={`text-label ${className}`}>{text}</span>
              </>
            }
          />
        );
      }
      case "secret":
        return <Value key={key} {...common} mono secretColors hidden="••••" />;
      case "longSecret":
        return <Value key={key} {...common} mono secretColors hidden="••••••••••" />;
      case "number":
        return <Value key={key} {...common} mono text={spaced(value)} hidden={lastDigits(value) || "••••"} />;
      case "date":
        return (
          <Value
            key={key}
            {...common}
            text={
              isNaN(Date.parse(value))
                ? value
                : new Date(value).toLocaleDateString(undefined, { dateStyle: "long", timeZone: "UTC" })
            }
          />
        );
      case "select":
        return (
          <div key={key} className={`hk-field ${half ? "hk-field-half" : pair ? "hk-field-pair" : ""} ${top ? "hk-field-top" : ""}`}>
            <span>{label}</span>
            <div className="py-0.5 text-value text-ink">
              {options!.find(([option]) => option === value)?.[1] ?? value}
            </div>
          </div>
        );
      case "expiry":
        return null; // shown above the fields when it matters
      default:
        return <Value key={key} {...common} mono={mono} />;
    }
  };

  const groups = (FIELDS[item.type] ?? []) // a link can hold a type from a newer version
    .map((group) => {
      const visible = group.fields.filter((f) => f.kind !== "expiry" && !!data[f.key]);
      const values = visible.map((field, idx) =>
        renderField(field, idx === 1 && !!(visible[0].half || visible[0].pair) && !!(field.half || field.pair))
      );
      return { ...group, values };
    })
    .filter(({ values }) => values.length > 0);

  const connection = item.type === ItemType.DATABASE ? connectionText(data, data.password ?? "") : null;

  return (
    <div className="space-y-5">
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
          {title && <h2 className="mb-2 text-body-strong text-ink">{title}</h2>}
          <FieldGroup>
            {values}
            {index === 0 && data.totp && <TwoFactorCode id={`${item.id}-totp`} secret={data.totp} />}
          </FieldGroup>
        </section>
      ))}

      {groups.length === 0 && data.totp && (
        <FieldGroup>
          <TwoFactorCode id={`${item.id}-totp`} secret={data.totp} />
        </FieldGroup>
      )}

      {connection && (
        <FieldGroup>
          <Value
            id={`${item.id}-connection`}
            label="Connection text"
            value={connection}
            mono
            hidden={connectionText(data, data.password ? "••••" : "") ?? undefined}
          />
        </FieldGroup>
      )}

      {!isShared && item.type === ItemType.LOGIN && !data.totp && checkUrlSupports2FA(data.url) && (
        <Notice>
          This website offers two-factor sign-in. Turn it on there, then add the key here with Edit.
        </Notice>
      )}

      {item.type === ItemType.WIFI && data.ssid && (
        showQr ? (
          <div className="w-fit p-5 bg-white rounded-card text-center shadow-card">
            <QRCodeSVG
              value={generateWifiQR(data.ssid, data.password ?? "", data.securityType || "WPA2")}
              size={200}
              level="M"
            />
            <p className="mt-3 text-button text-black">Scan to connect</p>
          </div>
        ) : (
          <Button onClick={() => setShowQr(true)}>
            <QrCode size={18} /> Show QR code to connect
          </Button>
        )
      )}

      {item.type === ItemType.CARD && (
        <div className="flex flex-wrap gap-3 empty:hidden">
          {data.number && (
            <Button onClick={savePicture}>
              Save as picture
            </Button>
          )}
          {data.cardImage && (
            <Button onClick={() => setShowPhoto(!showPhoto)}>
              {showPhoto ? "Hide photo" : "Show photo"}
            </Button>
          )}
          {showPhoto && <img src={data.cardImage} alt="Photo of the card" className="w-full max-w-sm rounded-card" />}
        </div>
      )}

      {ownFields.length > 0 && (
        <section>
          <h2 className="mb-2 text-body-strong text-ink">Your own fields</h2>
          <FieldGroup>
            {ownFields.map(({ id, label, kind, value }, index) => {
              const common = { id: `${item.id}-own-${id}`, label: label || "No name", value };
              switch (kind) {
                case "hidden":
                  return <Value key={`${id}-${index}`} {...common} mono hidden="••••••••••" />;
                case "date":
                  return <Value key={`${id}-${index}`} {...common} text={longDate(value)} />;
                case "link":
                  return <WebsiteField key={`${id}-${index}`} label={common.label} value={value} onChange={() => {}} isEditing={false} labelClass="" />;
                default:
                  return <Value key={`${id}-${index}`} {...common} />;
              }
            })}
          </FieldGroup>
        </section>
      )}

      {item.notes && item.type !== ItemType.NOTE && (
        <FieldGroup>
          <div className="hk-field">
            <span>Notes</span>
            <p className="py-1 text-value text-ink whitespace-pre-wrap [overflow-wrap:anywhere]">{item.notes}</p>
          </div>
        </FieldGroup>
      )}
    </div>
  );
};
