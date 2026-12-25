import React, { useRef, useState } from "react";
import { AlertCircle, Camera, Eye, EyeOff, Key, RefreshCw } from "lucide-react";
import { ItemType, type Item } from "../../../types";
import { analyzePassword } from "../../services/passwordAnalyzer";
import { generatePassword } from "../../services/passwordGenerator";
import { detectCardType } from "../../utils/cardType";
import TotpSetupModal from "../TotpSetupModal";
import { IconButton } from "../ui/IconButton";
import { WebsiteField } from "../WebsiteField";
import { brandName, CARD_BRANDS, CardBrand } from "./CardPicture";
import { FIELDS, fieldId, spaced, type Field, type ItemData } from "./fields";

export const labelClass = "block text-sm font-medium text-gray-200";
export const inputClass =
  "w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white placeholder-gray-400 focus:border-primary-500 outline-none transition-colors aria-[invalid=true]:border-red-500";
const plainButtonClass =
  "tap inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white text-sm font-medium transition-colors";

/** HushKey keeps these itself, so other password managers stay out */
const NO_AUTOFILL = {
  autoComplete: "off",
  "data-form-type": "other",
  "data-lpignore": "true",
  "data-1p-ignore": "true",
} as const;

export const FieldError: React.FC<{ id: string; text?: string }> = ({ id, text }) =>
  text ? (
    <p id={`${id}-error`} className="mt-1.5 flex items-center gap-1.5 text-sm text-red-400">
      <AlertCircle size={14} className="shrink-0" /> {text}
    </p>
  ) : null;

export const errorProps = (id: string, text?: string) => ({
  id,
  "aria-invalid": !!text,
  "aria-describedby": text ? `${id}-error` : undefined,
});

const STRENGTH = {
  weak: { width: "33%", bar: "bg-red-500", text: "Weak", color: "text-red-400" },
  medium: { width: "66%", bar: "bg-amber-500", text: "Medium", color: "text-amber-400" },
  strong: { width: "100%", bar: "bg-green-500", text: "Strong", color: "text-green-400" },
};

const Strength: React.FC<{ password: string }> = ({ password }) => {
  const { width, bar, text, color } = STRENGTH[analyzePassword(password).strength];
  return (
    <div className="mt-2 flex items-center gap-3" role="status">
      <div className="flex-1 h-1.5 rounded-full bg-gray-800 overflow-hidden">
        <div className={`h-full rounded-full ${bar}`} style={{ width }} />
      </div>
      <span className={`text-sm ${color}`}>{text}</span>
    </div>
  );
};

export const ItemForm: React.FC<{
  item: Partial<Item>;
  errors: Record<string, string>;
  onChange: (key: string, value: unknown) => void;
}> = ({ item, errors, onChange }) => {
  const data = (item.data ?? {}) as ItemData;
  const [showPassword, setShowPassword] = useState(false);
  const [settingTotp, setSettingTotp] = useState(false);
  const photo = useRef<HTMLInputElement>(null);

  const input = (field: Field) => {
    const { key, label, kind = "text", options, placeholder, mono, numeric, maxLength, clean } = field;
    const id = fieldId(key);
    const value = String(data[key] ?? "");
    const common = {
      ...NO_AUTOFILL,
      ...errorProps(id, errors[key]),
      name: id,
      placeholder,
      className: `${inputClass} ${mono || kind === "secret" || kind === "password" ? "font-mono" : ""}`,
    };

    switch (kind) {
      case "website":
        return <WebsiteField label={label} value={value} onChange={(next) => onChange(key, next)} isEditing labelClass={labelClass} inputProps={NO_AUTOFILL} />;
      case "select":
        return (
          <select {...common} value={value || options![0][0]} onChange={(event) => onChange(key, event.target.value)}>
            {options!.map(([option, name]) => <option key={option} value={option}>{name}</option>)}
          </select>
        );
      case "expiry":
        return (
          <select {...common} value={data[key] || 0} onChange={(event) => onChange(key, Number(event.target.value))}>
            <option value={0}>Never</option>
            <option value={30}>After 1 month</option>
            <option value={90}>After 3 months</option>
            <option value={180}>After 6 months</option>
          </select>
        );
      case "long":
      case "longSecret":
        return (
          <>
            <textarea {...common} rows={key === "content" ? 12 : mono ? 5 : 3} maxLength={maxLength} spellCheck={!mono}
              value={value} onChange={(event) => onChange(key, event.target.value)} />
            {maxLength && value.length > maxLength * 0.8 && (
              <p className="mt-1 text-sm text-gray-400">{value.length} of {maxLength} characters</p>
            )}
          </>
        );
      case "password":
        return (
          <>
            <div className="flex items-center gap-1">
              <input {...common} type={showPassword ? "text" : "password"} autoComplete="new-password" autoCapitalize="none" spellCheck={false}
                value={value} onChange={(event) => onChange(key, event.target.value)} />
              <IconButton label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </IconButton>
              <IconButton
                label="Make a strong password"
                onClick={() => {
                  onChange(key, generatePassword(20, { uppercase: true, numbers: true, symbols: true }));
                  setShowPassword(true);
                }}
              >
                <RefreshCw size={18} />
              </IconButton>
            </div>
            {value && <Strength password={value} />}
          </>
        );
      default:
        return (
          <input
            {...common}
            type={kind === "date" ? "date" : "text"}
            inputMode={numeric ? "numeric" : undefined}
            maxLength={maxLength}
            autoCapitalize={kind === "text" && !mono && key !== "username" ? undefined : "none"}
            spellCheck={false}
            value={kind === "number" && numeric ? spaced(value) : value}
            onChange={(event) => {
              const text = event.target.value;
              onChange(key, clean ? clean(text) : text);
              if (key === "number" && item.type === ItemType.CARD) {
                onChange("provider", detectCardType(text.replace(/\D/g, "")) ?? "");
              }
            }}
          />
        );
    }
  };

  const readPhoto = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => onChange("cardImage", reader.result as string);
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      {FIELDS[item.type!].map(({ title, fields }, index) => (
        <fieldset key={title ?? index}>
          {title && <legend className="mb-3 font-bold text-white">{title}</legend>}
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            {fields.map((field) => (
              <div key={field.key} className={field.half ? "" : field.pair ? "col-span-2 sm:col-span-1" : "col-span-2"}>
                {field.kind !== "website" && (
                  <label htmlFor={fieldId(field.key)} className={`mb-1.5 ${labelClass}`}>{field.label}</label>
                )}
                {input(field)}
                {field.kind !== "website" && <FieldError id={fieldId(field.key)} text={errors[field.key]} />}
              </div>
            ))}
          </div>
        </fieldset>
      ))}

      {item.type === ItemType.CARD && (
        <>
          <fieldset>
            <legend className={`mb-2 ${labelClass}`}>Card company</legend>
            <div className="flex flex-wrap gap-2">
              {CARD_BRANDS.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  aria-label={brandName(brand)}
                  aria-pressed={data.provider === brand}
                  onClick={() => onChange("provider", data.provider === brand ? "" : brand)}
                  className={`tap h-9 px-3 rounded-lg border transition-colors ${
                    data.provider === brand ? "bg-primary-900/50 border-primary-500" : "bg-gray-800 border-gray-700 hover:border-gray-500"
                  }`}
                >
                  <CardBrand brand={brand} />
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <span className={`mb-2 ${labelClass}`}>Photo (optional)</span>
            {data.cardImage && <img src={data.cardImage} alt="Photo of the card" className="mb-3 w-full max-w-xs rounded-xl" />}
            <div className="flex gap-3">
              <button type="button" onClick={() => photo.current?.click()} className={plainButtonClass}>
                <Camera size={18} /> {data.cardImage ? "Change photo" : "Add photo"}
              </button>
              {data.cardImage && (
                <button type="button" onClick={() => onChange("cardImage", undefined)} className={plainButtonClass}>Remove</button>
              )}
            </div>
            <input ref={photo} type="file" accept="image/*" className="hidden" onChange={(event) => readPhoto(event.target.files?.[0])} />
          </div>
        </>
      )}

      {(item.type === ItemType.LOGIN || item.type === ItemType.SSH_KEY) && (
        <div>
          <span className={`mb-2 ${labelClass}`}>Two-factor code</span>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setSettingTotp(true)} className={plainButtonClass}>
              <Key size={18} /> {data.totp ? "Change key" : "Add key"}
            </button>
            {data.totp && (
              <button type="button" onClick={() => onChange("totp", "")} className={plainButtonClass}>Remove</button>
            )}
          </div>
          <TotpSetupModal
            isOpen={settingTotp}
            onClose={() => setSettingTotp(false)}
            onSave={(secret) => onChange("totp", secret)}
            currentSecret={data.totp}
          />
        </div>
      )}
    </div>
  );
};
