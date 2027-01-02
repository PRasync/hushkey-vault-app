import React, { useRef, useState } from "react";
import { AlertCircle, Camera, Eye, EyeOff, Key, RefreshCw } from "lucide-react";
import { ItemType, type Item } from "../../../types";
import { analyzePassword } from "../../services/passwordAnalyzer";
import { generatePassword } from "../../services/passwordGenerator";
import { detectCardType } from "../../utils/cardType";
import TotpSetupModal from "../TotpSetupModal";
import { WebsiteField } from "../WebsiteField";
import { Button } from "../ui/Button";
import { FieldGroup } from "../ui/FieldGroup";
import { IconButton } from "../ui/IconButton";
import { StrengthMeter } from "../ui/StrengthMeter";
import { readOwnFields } from "../../utils/ownFields";
import { brandName, CARD_BRANDS, CardBrand } from "./CardPicture";
import { FIELDS, fieldId, spaced, type Field, type ItemData } from "./fields";
import { OwnFieldsForm } from "./OwnFieldsForm";

/** HushKey keeps these itself, so other password managers stay out */
export const NO_AUTOFILL = {
  autoComplete: "off",
  "data-form-type": "other",
  "data-lpignore": "true",
  "data-1p-ignore": "true",
} as const;

export const FieldError: React.FC<{ id: string; text?: string }> = ({ id, text }) =>
  text ? (
    <p id={`${id}-error`} className="mt-1.5 flex items-center gap-1.5 text-label text-fix" role="alert">
      <AlertCircle size={13} className="shrink-0" /> {text}
    </p>
  ) : null;

export const errorProps = (id: string, text?: string) => ({
  id,
  "aria-invalid": !!text,
  "aria-describedby": text ? `${id}-error` : undefined,
});

const STRENGTH = {
  weak: { level: 1 as const, text: "Weak", color: "text-fix" },
  medium: { level: 2 as const, text: "Fair", color: "text-lamp" },
  strong: { level: 3 as const, text: "Strong", color: "text-ok" },
};

const Strength: React.FC<{ password: string }> = ({ password }) => {
  const { level, text, color } = STRENGTH[analyzePassword(password).strength];
  return (
    <div className="mt-1.5 flex items-center gap-2.5" role="status">
      <StrengthMeter level={level} />
      <span className={`text-label ${color}`}>{text}</span>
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

  const renderField = (field: Field, top: boolean) => {
    const { key, label, kind = "text", options, placeholder, half, mono, numeric, maxLength, clean } = field;
    const id = fieldId(key);
    const value = String(data[key] ?? "");
    const error = errors[key];

    if (kind === "website") {
      return (
        <WebsiteField
          key={key}
          top={top}
          label={label}
          value={value}
          onChange={(next) => onChange(key, next)}
          isEditing
          labelClass=""
          inputProps={NO_AUTOFILL}
        />
      );
    }

    const common = {
      ...NO_AUTOFILL,
      ...errorProps(id, error),
      name: id,
      placeholder,
      className: `focus-visible:!shadow-none ${mono || kind === "secret" || kind === "password" ? "font-mono text-secret" : ""}`,
    };

    const rowClass = `hk-field ${half ? "hk-field-half" : ""} ${top ? "hk-field-top" : ""} ${error ? "hk-field-bad" : ""}`;

    if (kind === "select") {
      return (
        <label key={key} htmlFor={id} className={rowClass}>
          <span>{label}</span>
          <select {...common} value={value || options![0][0]} onChange={(event) => onChange(key, event.target.value)}>
            {options!.map(([option, name]) => (
              <option key={option} value={option}>{name}</option>
            ))}
          </select>
          <FieldError id={id} text={error} />
        </label>
      );
    }

    if (kind === "expiry") {
      return (
        <label key={key} htmlFor={id} className={rowClass}>
          <span>{label}</span>
          <select {...common} value={data[key] || 0} onChange={(event) => onChange(key, Number(event.target.value))}>
            <option value={0}>Never</option>
            <option value={30}>After 1 month</option>
            <option value={90}>After 3 months</option>
            <option value={180}>After 6 months</option>
          </select>
          <FieldError id={id} text={error} />
        </label>
      );
    }

    if (kind === "long" || kind === "longSecret") {
      return (
        <label key={key} htmlFor={id} className={rowClass}>
          <span>{label}</span>
          <textarea
            {...common}
            rows={key === "content" ? 12 : mono ? 5 : 3}
            maxLength={maxLength}
            spellCheck={!mono}
            value={value}
            onChange={(event) => onChange(key, event.target.value)}
          />
          {maxLength && value.length > maxLength * 0.8 && (
            <p className="mt-1 text-label text-dim">{value.length} of {maxLength} characters</p>
          )}
          <FieldError id={id} text={error} />
        </label>
      );
    }

    if (kind === "password") {
      return (
        <div key={key} className={rowClass}>
          <label htmlFor={id} className="block text-label text-dim">
            {label}
          </label>
          <div className="flex items-center gap-1">
            <input
              {...common}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              value={value}
              onChange={(event) => onChange(key, event.target.value)}
            />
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
          <FieldError id={id} text={error} />
        </div>
      );
    }

    return (
      <label key={key} htmlFor={id} className={rowClass}>
        <span>{label}</span>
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
        <FieldError id={id} text={error} />
      </label>
    );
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
          {title && <legend className="mb-2 text-body-strong text-ink">{title}</legend>}
          <FieldGroup>
            {fields.map((field, idx) =>
              renderField(field, idx === 1 && !!fields[0].half && !!field.half)
            )}
          </FieldGroup>
        </fieldset>
      ))}

      {item.type === ItemType.CARD && (
        <>
          <fieldset>
            <legend className="mb-2 text-label text-dim">Card company</legend>
            <div className="flex flex-wrap gap-2">
              {CARD_BRANDS.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  aria-label={brandName(brand)}
                  aria-pressed={data.provider === brand}
                  onClick={() => onChange("provider", data.provider === brand ? "" : brand)}
                  className={`tap h-9 px-3 rounded-control border transition-colors ${
                    data.provider === brand
                      ? "bg-soft border-acc"
                      : "bg-panel border-divider hover:border-line"
                  }`}
                >
                  <CardBrand brand={brand} />
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <span className="block mb-2 text-label text-dim">Photo (optional)</span>
            {data.cardImage && <img src={data.cardImage} alt="Photo of the card" className="mb-3 w-full max-w-xs rounded-card" />}
            <div className="flex gap-3">
              <Button onClick={() => photo.current?.click()}>
                <Camera size={18} /> {data.cardImage ? "Change photo" : "Add photo"}
              </Button>
              {data.cardImage && (
                <Button onClick={() => onChange("cardImage", undefined)}>Remove</Button>
              )}
            </div>
            <input ref={photo} type="file" accept="image/*" className="hidden" onChange={(event) => readPhoto(event.target.files?.[0])} />
          </div>
        </>
      )}

      {(item.type === ItemType.LOGIN || item.type === ItemType.SSH_KEY) && (
        <div>
          <span className="block mb-2 text-label text-dim">Two-factor code</span>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => setSettingTotp(true)}>
              <Key size={18} /> {data.totp ? "Change key" : "Add key"}
            </Button>
            {data.totp && (
              <Button onClick={() => onChange("totp", "")}>Remove</Button>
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

      <OwnFieldsForm fields={readOwnFields(data)} errors={errors} onChange={(next) => onChange("ownFields", next)} />
    </div>
  );
};
