import React, { useId, useState } from "react";
import { AlertCircle, ExternalLink, Globe, X } from "lucide-react";
import { parseWebsite, toUrl, websiteUrl } from "../utils/website";
import { SiteIcon } from "./SiteIcon";

const ENDINGS = ["com", "in", "net", "org"];

interface WebsiteFieldProps {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  isEditing: boolean;
  labelClass: string;
  /** Takes half of the row, when it only shows the address */
  half?: boolean;
  pair?: boolean;
  top?: boolean;
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}

/** A website address. https:// is a button next to it, never part of the text. */
export const WebsiteField: React.FC<WebsiteFieldProps> = ({
  label, value = "", onChange, isEditing, labelClass: _labelClass, half, pair, top, inputProps,
}) => {
  const id = useId();
  const site = parseWebsite(value);
  // An empty field keeps the choice of http
  const [emptyScheme, setEmptyScheme] = useState<"https" | "http">("https");
  const [isFocused, setIsFocused] = useState(false);
  const scheme = site.rest ? site.scheme : emptyScheme;
  const link = websiteUrl(value);

  if (!isEditing) {
    return (
      <div className={`hk-field ${half ? "hk-field-half" : pair ? "hk-field-pair" : ""} ${top ? "hk-field-top" : ""}`}>
        <span>{label}</span>
        <div className="mt-0.5 flex items-center gap-2.5 min-h-[29px]">
          <span className="w-5 h-5 shrink-0 text-dim rounded-sm overflow-hidden flex items-center justify-center">
            <SiteIcon url={value} fallback={<Globe size={17} />} />
          </span>
          {link ? (
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              title={link.href}
              className="tap flex-1 min-w-0 inline-flex items-center gap-1.5 text-value text-acc hover:underline"
            >
              <span className="truncate">{site.rest}</span>
              <ExternalLink size={15} className="shrink-0" />
            </a>
          ) : (
            <span className="truncate text-value text-ink">{value}</span>
          )}
        </div>
      </div>
    );
  }

  /** Take https:// out of typed and pasted text, and remember which one it was */
  const change = (text: string) => {
    const typed = parseWebsite(text);
    const hasScheme = /^\s*https?:\/\//i.test(text);
    const next = hasScheme ? typed.scheme : scheme;
    if (!typed.rest) setEmptyScheme(next);
    onChange(toUrl({ scheme: next, rest: typed.rest }));
  };

  const name = site.rest.split(/[/.?#:]/)[0];
  const showEndings = isFocused && /^[a-z0-9-]+\.?$/i.test(site.rest) && site.rest !== "localhost";
  const error = !isFocused && site.rest && !link ? "This does not look like a website address" : "";

  return (
    <div className={`hk-field ${top ? "hk-field-top" : ""} ${error ? "hk-field-bad" : ""}`}>
      <label htmlFor={id} className="block text-label text-dim">
        {label}
      </label>
      <div className="flex items-center gap-1.5 min-h-[29px]">
        <span className="w-5 h-5 shrink-0 text-dim rounded-sm overflow-hidden flex items-center justify-center">
          <SiteIcon url={value} fallback={<Globe size={17} />} />
        </span>
        <button
          type="button"
          onClick={() => {
            const next = scheme === "https" ? "http" : "https";
            setEmptyScheme(next);
            onChange(toUrl({ scheme: next, rest: site.rest }));
          }}
          title={scheme === "https" ? "Change to http://, for devices at home" : "Change to https://"}
          className={`py-0.5 shrink-0 select-none text-value hover:text-ink transition-colors ${
            scheme === "http" ? "text-lamp" : "text-dim"
          }`}
        >
          {scheme}://
        </button>
        <input
          {...inputProps}
          id={id}
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={site.rest}
          onChange={(e) => change(e.target.value)}
          onPaste={(e) => {
            // A whole address replaces what is there. Text without one goes in as usual.
            const text = e.clipboardData.getData("text");
            if (!/^\s*https?:\/\//i.test(text)) return;
            e.preventDefault();
            change(text.trim().split(/\s/)[0]);
          }}
          onKeyDown={(e) => {
            if (showEndings && e.key === "Enter") {
              e.preventDefault();
              onChange(toUrl({ scheme, rest: `${name}.${ENDINGS[0]}` }));
            }
          }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder="example.com"
          aria-invalid={!!error}
          className="flex-1 min-w-0 focus-visible:!shadow-none"
        />
        {site.rest && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear website"
            className="tap p-1.5 shrink-0 text-dim hover:text-ink"
          >
            <X size={16} />
          </button>
        )}
      </div>
      {showEndings && (
        <div className="flex flex-wrap gap-2 pt-2">
          {ENDINGS.map((ending) => (
            <button
              key={ending}
              type="button"
              onMouseDown={(e) => e.preventDefault()} // keep the cursor in the field
              onClick={() => onChange(toUrl({ scheme, rest: `${name}.${ending}` }))}
              className="px-3 py-1 rounded-pill bg-soft hover:bg-hover border border-divider text-label transition-colors"
            >
              <span className="text-dim">{name}</span>
              <span className="text-acc">.{ending}</span>
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="flex items-center gap-1.5 mt-1.5 text-fix text-label" role="alert">
          <AlertCircle size={13} /> {error}
        </p>
      )}
    </div>
  );
};
