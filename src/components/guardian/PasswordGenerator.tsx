import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { generateMemorablePassword, generatePassword } from "../../services/passwordGenerator";
import { CopyButton } from "../ui/CopyButton";
import { IconButton } from "../ui/IconButton";
import { cardClass } from "../ui/styles";

const OPTIONS = { uppercase: "Capital letters", numbers: "Numbers", symbols: "Symbols" };

const choiceClass = (chosen: boolean) =>
  `tap min-h-[36px] px-4 rounded-lg border font-medium transition-colors ${
    chosen
      ? "bg-primary-900/40 border-primary-500 text-white"
      : "bg-gray-800 border-gray-700 text-gray-300 hover:text-white"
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
      <div className="flex items-center gap-1 bg-gray-950 border border-gray-800 rounded-xl p-4">
        <output aria-label="New password" className="flex-1 min-h-[3.5rem] flex items-center text-lg md:text-lg font-mono text-white break-all">
          {password}
        </output>
        <IconButton label="Make another password" onClick={() => setRound(round + 1)}>
          <RefreshCw size={20} />
        </IconButton>
        <CopyButton id="generator" name="password" value={password} />
      </div>

      <div className="grid grid-cols-2 gap-3" role="group" aria-label="Kind of password">
        <button aria-pressed={!words} onClick={() => setWords(false)} className={choiceClass(!words)}>
          Random
        </button>
        <button aria-pressed={words} onClick={() => setWords(true)} className={choiceClass(words)}>
          Easy to type
        </button>
      </div>

      {words ? (
        <p className="text-xs text-gray-400">Five random words. Good for passwords that you type yourself.</p>
      ) : (
        <>
          <div>
            <div className="flex justify-between mb-2">
              <label htmlFor="password-length" className="text-gray-300">Length</label>
              <span className="text-white font-medium tabular-nums">{length}</span>
            </div>
            <input
              id="password-length"
              type="range"
              min="8"
              max="64"
              value={length}
              onChange={(event) => setLength(Number(event.target.value))}
              className="w-full h-6 accent-primary-500 cursor-pointer"
            />
          </div>
          <div className="flex flex-wrap gap-3" role="group" aria-label="Characters">
            {(Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]).map((key) => (
              <button
                key={key}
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
