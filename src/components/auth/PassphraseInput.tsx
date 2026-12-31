import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { getWordHelp, replaceWord } from "../../services/wordHelp";
import {  } from "./AuthCard";
import { inputClass } from "../ui/styles";

interface PassphraseInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  disabled?: boolean;
  /**
   * Suggest words from the word list and find typing mistakes. Only while the
   * passphrase is visible: otherwise the words would give it away.
   */
  wordHelp?: boolean;
}

export const PassphraseInput: React.FC<PassphraseInputProps> = ({
  value, onChange, placeholder, autoFocus, disabled, wordHelp = false,
}) => {
  const [show, setShow] = useState(false);
  const [words, setWords] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!wordHelp || !show) return;
    let active = true;
    import("../../services/wordlist").then(({ WORDS }) => active && setWords(WORDS), console.error);
    return () => { active = false; };
  }, [wordHelp, show]);

  const help = wordHelp && show && !disabled ? getWordHelp(value, words) : null;
  const choose = (word: string) => {
    onChange(replaceWord(value, help!.index, word));
    input.current?.focus();
  };

  return (
    <div>
      <div className="relative">
        <input
          ref={input}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={`${inputClass} pr-12`}
          autoFocus={autoFocus}
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <button
          type="button"
          onClick={() => setShow(!show)}
          aria-label={show ? "Hide passphrase" : "Show passphrase"}
          className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-dim hover:text-ink transition-colors"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {wordHelp && !show && (
        <button
          type="button"
          onClick={() => { setShow(true); input.current?.focus(); }}
          className="tap mt-2 text-label text-acc hover:underline"
        >
          Show it and get help with spelling
        </button>
      )}
      {help && (
        <div className="mt-2 flex flex-wrap items-center gap-2" aria-live="polite">
          {help.kind === "correct" && (
            <span className="text-label text-lamp">Did you mean</span>
          )}
          {help.options.map((word) => (
            <button
              key={word}
              type="button"
              onClick={() => choose(word)}
              className="px-3 py-1.5 rounded-pill bg-hi hover:bg-soft border border-line text-label text-ink transition-colors"
            >
              {word}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
