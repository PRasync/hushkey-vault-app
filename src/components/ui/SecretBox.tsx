import React from "react";

/** Coloured characters so digits (`acc`) and signs (`fix`) never mix with letters. */
export const SecretText: React.FC<{ value: string }> = ({ value }) => (
  <>
    {[...value].map((char, index) => (
      <span
        key={index}
        className={/\d/.test(char) ? "text-acc" : /[a-z]/i.test(char) ? undefined : "text-fix"}
      >
        {char}
      </span>
    ))}
  </>
);

/** A secret large enough to read out loud. */
export const SecretBox: React.FC<{ value: string; className?: string }> = ({ value, className = "" }) => (
  <div className={`hk-secret ${className}`}>
    <SecretText value={value} />
  </div>
);
