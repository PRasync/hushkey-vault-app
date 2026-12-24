/**
 * Spelling help for passphrases made of words from the public word list.
 * It knows only that list, never the passphrase of the user.
 */

export interface WordHelp {
  /** Which word of the text this is about */
  index: number;
  kind: "complete" | "correct";
  options: string[];
}

const MAX_OPTIONS = 4;

/** Number of letters to change, add or remove. Swapped neighbours count as one. */
function distance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

/** Help for the first misspelled word, or else for the word being typed */
export function getWordHelp(text: string, words: string[]): WordHelp | null {
  const known = new Set(words);
  const typed = text.toLowerCase().split(/\s+/).filter(Boolean);
  const stillTyping = !/\s$/.test(text);

  for (const [index, word] of typed.entries()) {
    if (known.has(word)) continue;
    const isLast = index === typed.length - 1;
    if (isLast && stillTyping) {
      if (word.length < 2) return null;
      const options = words.filter((other) => other.startsWith(word)).slice(0, MAX_OPTIONS);
      if (options.length > 0) return { index, kind: "complete", options };
      if (word.length < 4) return null;
    }
    const limit = word.length < 5 ? 1 : 2;
    const options = words
      .filter((other) => Math.abs(other.length - word.length) <= limit)
      .map((other) => ({ other, d: distance(word, other) }))
      .filter(({ d }) => d <= limit)
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_OPTIONS)
      .map(({ other }) => other);
    if (options.length > 0) return { index, kind: "correct", options };
  }
  return null;
}

export function replaceWord(text: string, index: number, word: string): string {
  const typed = text.split(/\s+/).filter(Boolean);
  typed[index] = word;
  return `${typed.join(" ")} `;
}
