import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { generateMemorablePassword, generatePassword } from "../../services/passwordGenerator";
import { CopyButton } from "../ui/CopyButton";
import { IconButton } from "../ui/IconButton";
import { SecretText } from "../ui/SecretBox";
import { Tabs } from "../ui/Tabs";
import { cardClass } from "../ui/styles";

const OPTIONS = { uppercase: "Capital letters", numbers: "Numbers", symbols: "Symbols" };

const choiceClass = (chosen: boolean) =>
  `tap min-h-[36px] px-4 rounded-pill border text-button transition-colors ${
    chosen
      ? "bg-acc text-onacc border-acc"
      : "bg-soft border-divider text-dim hover:text-ink hover:bg-hover"
  }`;

export const PasswordGenerator: React.FC = () => {
  const [words, setWords] = useState(false);
  const [length, setLength] = useState(20);
  const [options, setOptions] = useState({ uppercase: true, numbers: true, symbols: true });
  const [password, setPassword] = useState("");
  const [round, setRound] = useState(0);

  // A new password after every change, so that it always fits what is chosen
  useEffect(() => {
    let active = true;
    const make = async () => {
      const next = words ? await generateMemorablePassword() : generatePassword(length, options);
      if (active) setPassword(next);
    };
    make().catch((error) => console.error("No password was made:", error));
    return () => { active = false; };
  }, [words, length, options, round]);

  return (
    <div className={`${cardClass} max-w-2xl p-4 md:p-6 space-y-6`}>
      <div className="flex items-center gap-2 bg-well shadow-well rounded-card px-5 py-4">
        <output
          aria-label="New password"
          className="flex-1 min-h-[3.5rem] flex items-center text-item-title font-mono text-ink break-all"
        >
          <span>
            <SecretText value={password} />
          </span>
        </output>
        <IconButton label="Make another password" onClick={() => setRound(round + 1)}>
          <RefreshCw size={20} />
        </IconButton>
        <CopyButton id="generator" name="password" value={password} />
      </div>

      <Tabs
        label="Kind of password"
        full
        value={words ? "words" : "random"}
        onChange={(next) => setWords(next === "words")}
        tabs={[
          { value: "random", label: "Random" },
          { value: "words", label: "Easy to type" },
        ]}
      />

      {words ? (
        <p className="text-label text-dim">Five random words. Good for passwords that you type yourself.</p>
      ) : (
        <>
          <div>
            <div className="flex justify-between mb-2">
              <label htmlFor="password-length" className="text-body text-dim">Length</label>
              <span className="text-body-strong text-ink tabular-nums">{length}</span>
            </div>
            <input
              id="password-length"
              type="range"
              min="8"
              max="64"
              value={length}
              onChange={(event) => setLength(Number(event.target.value))}
              className="w-full h-6 accent-acc cursor-pointer"
            />
          </div>
          <div className="flex flex-wrap gap-2.5" role="group" aria-label="Characters">
            {(Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={options[key]}
                onClick={() => setOptions({ ...options, [key]: !options[key] })}
                className={choiceClass(options[key])}
              >
                {OPTIONS[key]}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
