/**
 * Singlish (Sinhala typed in English letters) helpers:
 *  - toSinhala("thakkaali")  -> "තක්කාලි"   (phonetic typing, like common Sinhala keyboards)
 *  - toSinglish("තක්කාලි")   -> "thakkaali" (used to search Sinhala text with English letters)
 *  - soundKey("Thakkali")    -> "takali"    (loose key, so different spellings still match)
 *
 * Typing rules: th = ත, t = ට, dh / d = ද, D = ඩ, N = ණ, L = ළ, sh = ශ, Sh = ෂ,
 * aa = ා, ae = ැ, aae = ෑ, ii = ී, uu = ූ, ee = ේ, oo = ෝ. A consonant with no
 * vowel after it gets a hal kirima (්). "kr" + vowel = ක්‍ර, "ky" + vowel = ක්‍ය.
 */

type Rule = [string, string];

// Longest first. Upper-case letters inside a word pick the "other" letter (D = ඩ, N = ණ, L = ළ, ...).
const CONSONANTS: Rule[] = [
  ["chh", "ඡ"],
  ["Sh", "ෂ"],
  ["Th", "ථ"],
  ["Dh", "ධ"],
  ["kh", "ඛ"],
  ["gh", "ඝ"],
  ["ch", "ච"],
  ["jh", "ඣ"],
  ["ny", "ඤ"],
  ["th", "ත"],
  ["dh", "ද"],
  ["ph", "ඵ"],
  ["bh", "භ"],
  ["sh", "ශ"],
  ["T", "ඨ"],
  ["D", "ඩ"],
  ["N", "ණ"],
  ["L", "ළ"],
  ["k", "ක"],
  ["g", "ග"],
  ["c", "ච"],
  ["j", "ජ"],
  ["t", "ට"],
  ["d", "ද"],
  ["n", "න"],
  ["p", "ප"],
  ["f", "ෆ"],
  ["b", "බ"],
  ["m", "ම"],
  ["y", "ය"],
  ["r", "ර"],
  ["l", "ල"],
  ["w", "ව"],
  ["v", "ව"],
  ["s", "ස"],
  ["h", "හ"],
  ["q", "ක"],
  ["x", "ක්ෂ"],
  ["z", "ස"],
];

// [typed, vowel sign after a consonant, independent vowel]
const VOWELS: [string, string, string][] = [
  ["aae", "ෑ", "ඈ"],
  ["aee", "ෑ", "ඈ"],
  ["aa", "ා", "ආ"],
  ["ae", "ැ", "ඇ"],
  ["ai", "ෛ", "ඓ"],
  ["au", "ෞ", "ඖ"],
  ["ii", "ී", "ඊ"],
  ["uu", "ූ", "ඌ"],
  ["ee", "ේ", "ඒ"],
  ["oo", "ෝ", "ඕ"],
  ["a", "", "අ"],
  ["i", "ි", "ඉ"],
  ["u", "ු", "උ"],
  ["e", "ෙ", "එ"],
  ["o", "ො", "ඔ"],
];

const HAL = "්";
const ZWJ = "‍";

function matchAt(word: string, i: number, rules: Rule[]): Rule | undefined {
  return rules.find(([typed]) => {
    const part = word.slice(i, i + typed.length);
    // Upper-case rules only match upper-case typing (and never the first letter of a word).
    const hasUpper = /[A-Z]/.test(typed);
    if (hasUpper) return i > 0 && part === typed;
    return part.toLowerCase() === typed && !(i > 0 && /[A-Z]/.test(part[0]) && rules.some(([t]) => t === part.slice(0, t.length) && /[A-Z]/.test(t)));
  });
}

function vowelAt(word: string, i: number) {
  const lower = word.toLowerCase();
  return VOWELS.find(([typed]) => lower.startsWith(typed, i));
}

const isLetter = (ch: string | undefined) => !!ch && /[a-z]/i.test(ch);

function wordToSinhala(word: string): string {
  let out = "";
  let i = 0;
  while (i < word.length) {
    const lower = word.toLowerCase();
    // "n" before k / g (or a final "ng") is the anusvara: lanka -> ලංක, rang -> රං
    if (lower[i] === "n" && (lower[i + 1] === "k" || (lower[i + 1] === "g" && !vowelAt(word, i + 2)))) {
      out += "ං";
      i += lower[i + 1] === "g" ? 2 : 1;
      continue;
    }
    // "ng" before a vowel is the sanyaka ඟ: langa -> ලඟ
    if (lower.startsWith("ng", i) && vowelAt(word, i + 2)) {
      out += "ඟ";
      i += 2;
    } else {
      const consonant = matchAt(word, i, CONSONANTS);
      if (!consonant) {
        const v = vowelAt(word, i);
        if (v) {
          out += v[2];
          i += v[0].length;
        } else {
          out += word[i];
          i += 1;
        }
        continue;
      }
      out += consonant[1];
      i += consonant[0].length;
    }

    // After a consonant: r / y + vowel join as rakaransaya / yansaya (pra -> ප්‍ර, vya -> ව්‍ය)
    const next = lower[i];
    if ((next === "r" || next === "y") && vowelAt(word, i + 1) && !lower.startsWith(next + next, i)) {
      out += HAL + ZWJ + (next === "r" ? "ර" : "ය");
      i += 1;
    }
    const v = vowelAt(word, i);
    if (v) {
      out += v[1];
      i += v[0].length;
    } else if (isLetter(word[i]) || i >= word.length || !isLetter(word[i])) {
      out += HAL;
    }
  }
  return out;
}

/** Converts Singlish typing to Sinhala letters. Numbers, spaces and punctuation are kept. */
export function toSinhala(text: string): string {
  return text.replace(/[A-Za-z]+/g, (word) => wordToSinhala(word));
}

// ---------------------------------------------------------------------------
// Sinhala -> Latin letters (for searching)

const SI_CONSONANTS: Record<string, string> = {
  ක: "k", ඛ: "kh", ග: "g", ඝ: "gh", ඞ: "ng", ඟ: "ng", ච: "ch", ඡ: "chh", ජ: "j", ඣ: "jh", ඤ: "ny", ඥ: "gny",
  ට: "t", ඨ: "th", ඩ: "d", ඪ: "dh", ණ: "n", ඬ: "nd", ත: "th", ථ: "th", ද: "d", ධ: "dh", න: "n", ඳ: "nd",
  ප: "p", ඵ: "ph", බ: "b", භ: "bh", ම: "m", ඹ: "mb", ය: "y", ර: "r", ල: "l", ව: "w", ශ: "sh", ෂ: "sh",
  ස: "s", හ: "h", ළ: "l", ෆ: "f",
};
const SI_VOWELS: Record<string, string> = {
  අ: "a", ආ: "aa", ඇ: "ae", ඈ: "aae", ඉ: "i", ඊ: "ii", උ: "u", ඌ: "uu", ඍ: "ru", එ: "e", ඒ: "ee", ඓ: "ai",
  ඔ: "o", ඕ: "oo", ඖ: "au",
};
const SI_SIGNS: Record<string, string> = {
  "ා": "aa", "ැ": "ae", "ෑ": "aae", "ි": "i", "ී": "ii", "ු": "u", "ූ": "uu", "ෘ": "ru", "ෲ": "ruu",
  "ෙ": "e", "ේ": "ee", "ෛ": "ai", "ො": "o", "ෝ": "oo", "ෞ": "au",
};

/** Converts Sinhala letters to Latin letters (e.g. "ලූනු කොළ" -> "luunu kola"). */
export function toSinglish(text: string): string {
  let out = "";
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === ZWJ) continue;
    if (SI_CONSONANTS[ch]) {
      out += SI_CONSONANTS[ch];
      const next = chars[i + 1];
      if (next === HAL) {
        i++;
      } else if (next && SI_SIGNS[next]) {
        out += SI_SIGNS[next];
        i++;
      } else {
        out += "a";
      }
    } else if (SI_VOWELS[ch]) {
      out += SI_VOWELS[ch];
    } else if (ch === "ං") {
      out += "n";
    } else if (ch === "ඃ") {
      out += "h";
    } else if (!SI_SIGNS[ch] && ch !== HAL) {
      out += ch;
    }
  }
  return out;
}

export const hasSinhala = (text: string) => /[඀-෿]/.test(text);
export const hasLatin = (text: string) => /[A-Za-z]/.test(text);

/**
 * Loose "sound" key: lower case, aspirated letters and long vowels folded,
 * double letters collapsed. "Thakkaali", "thakkali" and "තක්කාලි" all give "takali".
 */
export function soundKey(text: string): string {
  const latin = hasSinhala(text) ? toSinglish(text) : text;
  return latin
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/chh|ch/g, "c")
    .replace(/([kgtdpbjs])h/g, "$1")
    .replace(/w/g, "v")
    .replace(/ny|nj|gn/g, "n")
    .replace(/ae/g, "e")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when Latin-letter text looks like Singlish rather than English: at least
 * half of its words are not in the English word list.
 */
export function looksLikeSinglish(text: string, english: Set<string>): boolean {
  if (!hasLatin(text) || hasSinhala(text)) return false;
  const words = (text.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => w.length >= 2);
  if (words.length === 0) return false;
  const known = (w: string) =>
    english.has(w) || english.has(w.replace(/(es|s)$/, "")) || english.has(w.replace(/(ed|ing)$/, ""));
  const unknown = words.filter((w) => !known(w));
  return unknown.length > 0 && unknown.length / words.length >= 0.5;
}
