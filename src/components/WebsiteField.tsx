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
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}

/** A website address. https:// is a button next to it, never part of the text. */
export const WebsiteField: React.FC<WebsiteFieldProps> = ({
  label, value = "", onChange, isEditing, labelClass, half, inputProps,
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
      <div className={half ? "" : "sm:col-span-2"}>
        <dt className={labelClass}>{label}</dt>
        <dd className="mt-1 flex items-center gap-3 bg-gray-950 border border-gray-800 rounded-lg px-3 py-1.5">
          <span className="w-5 h-5 shrink-0 text-gray-400">
            <SiteIcon url={value} fallback={<Globe size={20} />} />
          </span>
          {link ? (
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              title={link.href}
              className="tap flex-1 min-w-0 flex items-center gap-2 text-primary-400 hover:text-primary-300"
            >
              <span className="truncate">{site.rest}</span>
              <ExternalLink size={16} className="shrink-0" />
            </a>
          ) : (
            <span className="truncate text-gray-300">{value}</span>
          )}
        </dd>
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
    <div className="space-y-1">
      <label htmlFor={id} className={labelClass}>{label}</label>
      <div className={`flex items-center bg-gray-950 border rounded-lg focus-within:border-primary-500 ${error ? "border-red-500" : "border-gray-700"}`}>
        <span className="w-5 h-5 ml-3 shrink-0 text-gray-400">
          <SiteIcon url={value} fallback={<Globe size={20} />} />
        </span>
        <button
          type="button"
          onClick={() => {
            const next = scheme === "https" ? "http" : "https";
            setEmptyScheme(next);
            onChange(toUrl({ scheme: next, rest: site.rest }));
          }}
          title={scheme === "https" ? "Change to http://, for devices at home" : "Change to https://"}
          className={`pl-2 pr-1 py-2 shrink-0 select-none hover:text-white ${scheme === "http" ? "text-amber-400" : "text-gray-400"}`}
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
          className="flex-1 min-w-0 bg-transparent border-none outline-none py-2 pr-2 text-white placeholder-gray-400"
        />
        {site.rest && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear website"
            className="tap px-3 py-2 shrink-0 text-gray-400 hover:text-white"
          >
            <X size={16} />
          </button>
        )}
      </div>
      {showEndings && (
        <div className="flex flex-wrap gap-2 pt-1">
          {ENDINGS.map((ending) => (
            <button
              key={ending}
              type="button"
              onMouseDown={(e) => e.preventDefault()} // keep the cursor in the field
              onClick={() => onChange(toUrl({ scheme, rest: `${name}.${ending}` }))}
              className="px-3 py-1.5 rounded-full bg-gray-800 hover:bg-gray-700 border border-gray-700 text-sm"
            >
              <span className="text-gray-400">{name}</span>
              <span className="text-primary-400">.{ending}</span>
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="flex items-center gap-1 mt-1.5 text-red-400 text-sm" role="alert">
          <AlertCircle size={12} /> {error}
        </p>
      )}
    </div>
  );
};
