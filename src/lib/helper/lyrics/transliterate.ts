// Zero-dependency offline phonetic transliteration (romanization) for Indic scripts.
// Supports Devanagari (Hindi/Haryanvi/Marathi), Bengali, and Gurmukhi (Punjabi).
// Converts script to natural Latin/Hinglish spelling (not translation).

const NON_LATIN_INDIC_RE = /[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F]/;

export function hasNonLatinIndic(text: string | null | undefined): boolean {
  if (!text) return false;
  return NON_LATIN_INDIC_RE.test(text);
}

// ─── Devanagari (U+0900–U+097F) ───────────────────────────────────────────
const DEVA_VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u",
  ऋ: "ri", ॠ: "ri", ऌ: "li", ए: "e", ऐ: "ai",
  ओ: "o", औ: "au", ऑ: "o", ऍ: "e", ऎ: "e", ऒ: "o",
};

const DEVA_MATRAS: Record<string, string> = {
  "\u093E": "a",  // ा
  "\u093F": "i",  // ि
  "\u0940": "i",  // ी
  "\u0941": "u",  // ु
  "\u0942": "u",  // ू
  "\u0943": "ri", // ृ
  "\u0944": "ri", // ॄ
  "\u0945": "e",  // ॅ
  "\u0946": "e",  // े (short)
  "\u0947": "e",  // े
  "\u0948": "ai", // ै
  "\u0949": "o",  // ॉ
  "\u094A": "o",  // ो (short)
  "\u094B": "o",  // ो
  "\u094C": "au", // ौ
};

const DEVA_CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ng",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "ny",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", ळ: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
  // Precomposed nukta forms
  क़: "q", ख़: "kh", ग़: "gh", ज़: "z",
  ड़: "r", ढ़: "rh", फ़: "f", य़: "y", ऩ: "n", ऱ: "r", ऴ: "zh",
};

const DEVA_NUKTA_PAIRS: Record<string, string> = {
  क: "q", ख: "kh", ग: "gh", ज: "z", ड: "r", ढ: "rh", फ: "f", य: "y",
};

const DEVA_DIGITS: Record<string, string> = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};

// ─── Bengali (U+0980–U+09FF) ──────────────────────────────────────────────
const BENG_VOWELS: Record<string, string> = {
  অ: "o", আ: "a", ই: "i", ঈ: "i", উ: "u", ঊ: "u",
  ঋ: "ri", এ: "e", ঐ: "oi", ও: "o", ঔ: "ou",
};

const BENG_MATRAS: Record<string, string> = {
  "\u09BE": "a",  // া
  "\u09BF": "i",  // ি
  "\u09C0": "i",  // ী
  "\u09C1": "u",  // ু
  "\u09C2": "u",  // ূ
  "\u09C3": "ri", // ৃ
  "\u09C7": "e",  // ে
  "\u09C8": "oi", // ৈ
  "\u09CB": "o",  // ো
  "\u09CC": "ou", // ৌ
};

const BENG_CONSONANTS: Record<string, string> = {
  ক: "k", খ: "kh", গ: "g", ঘ: "gh", ঙ: "ng",
  চ: "ch", ছ: "chh", জ: "j", ঝ: "jh", ঞ: "n",
  ট: "t", ঠ: "th", ড: "d", ঢ: "dh", ণ: "n",
  ত: "t", থ: "th", দ: "d", ধ: "dh", ন: "n",
  প: "p", ফ: "ph", ব: "b", ভ: "bh", ম: "m",
  য: "j", র: "r", ল: "l", শ: "sh", ষ: "sh", স: "s", হ: "h",
  ড়: "r", ঢ়: "rh", য়: "y", ৎ: "t",
};

const BENG_NUKTA_PAIRS: Record<string, string> = {
  ড: "r", ঢ: "rh", য: "y",
};

const BENG_DIGITS: Record<string, string> = {
  "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
  "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
};

// ─── Gurmukhi / Punjabi (U+0A00–U+0A7F) ───────────────────────────────────
const GURM_VOWELS: Record<string, string> = {
  ਅ: "a", ਆ: "a", ਇ: "i", ਈ: "i", ਉ: "u", ਊ: "u",
  ਏ: "e", ਐ: "ai", ਓ: "o", ਔ: "au",
};

const GURM_MATRAS: Record<string, string> = {
  "\u0A3E": "a",  // ਾ
  "\u0A3F": "i",  // ਿ
  "\u0A40": "i",  // ੀ
  "\u0A41": "u",  // ੁ
  "\u0A42": "u",  // ੂ
  "\u0A47": "e",  // ੇ
  "\u0A48": "ai", // ੈ
  "\u0A4B": "o",  // ੋ
  "\u0A4C": "au", // ੌ
};

const GURM_CONSONANTS: Record<string, string> = {
  ਕ: "k", ਖ: "kh", ਗ: "g", ਘ: "gh", ਙ: "ng",
  ਚ: "ch", ਛ: "chh", ਜ: "j", ਝ: "jh", ਞ: "n",
  ਟ: "t", ਠ: "th", ਡ: "d", ਢ: "dh", ਣ: "n",
  ਤ: "t", ਥ: "th", ਦ: "d", ਧ: "dh", ਨ: "n",
  ਪ: "p", ਫ: "ph", ਬ: "b", ਭ: "bh", ਮ: "m",
  ਯ: "y", ਰ: "r", ਲ: "l", ਲ਼: "l", ਵ: "v",
  ਸ਼: "sh", ਸ: "s", ਹ: "h",
  ਖ਼: "kh", ਗ਼: "gh", ਜ਼: "z", ਫ਼: "f", ੜ: "r",
};

const GURM_NUKTA_PAIRS: Record<string, string> = {
  ਸ: "sh", ਖ: "kh", ਗ: "gh", ਜ: "z", ਫ: "f", ਲ: "l",
};

const GURM_DIGITS: Record<string, string> = {
  "੦": "0", "੧": "1", "੨": "2", "੩": "3", "੪": "4",
  "੫": "5", "੬": "6", "੭": "7", "੮": "8", "੯": "9",
};

type ScriptSpec = {
  vowels: Record<string, string>;
  matras: Record<string, string>;
  consonants: Record<string, string>;
  nuktaPairs: Record<string, string>;
  digits: Record<string, string>;
  nukta: string;
  virama: string;
  anusvara: string;
  chandrabindu: string;
  visarga: string;
  inherent: string;
  addak?: string;
  tippi?: string;
  labialConsonants: Set<string>;
};

const DEVA_SPEC: ScriptSpec = {
  vowels: DEVA_VOWELS,
  matras: DEVA_MATRAS,
  consonants: DEVA_CONSONANTS,
  nuktaPairs: DEVA_NUKTA_PAIRS,
  digits: DEVA_DIGITS,
  nukta: "\u093C",
  virama: "\u094D",
  anusvara: "\u0902",
  chandrabindu: "\u0901",
  visarga: "\u0903",
  inherent: "a",
  labialConsonants: new Set(["प", "फ", "ब", "भ", "म", "फ़"]),
};

const BENG_SPEC: ScriptSpec = {
  vowels: BENG_VOWELS,
  matras: BENG_MATRAS,
  consonants: BENG_CONSONANTS,
  nuktaPairs: BENG_NUKTA_PAIRS,
  digits: BENG_DIGITS,
  nukta: "\u09BC",
  virama: "\u09CD",
  anusvara: "\u0982",
  chandrabindu: "\u0981",
  visarga: "\u0983",
  inherent: "o",
  labialConsonants: new Set(["প", "ফ", "ব", "ভ", "ম"]),
};

const GURM_SPEC: ScriptSpec = {
  vowels: GURM_VOWELS,
  matras: GURM_MATRAS,
  consonants: GURM_CONSONANTS,
  nuktaPairs: GURM_NUKTA_PAIRS,
  digits: GURM_DIGITS,
  nukta: "\u0A3C",
  virama: "\u0A4D",
  anusvara: "\u0A02",
  chandrabindu: "\u0A01",
  visarga: "\u0A03",
  inherent: "a",
  addak: "\u0A71",
  tippi: "\u0A70",
  labialConsonants: new Set(["ਪ", "ਫ", "ਬ", "ਭ", "ਮ", "ਫ਼"]),
};

function getSpecForChar(ch: string): ScriptSpec | null {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 0x0900 && code <= 0x097f) return DEVA_SPEC;
  if (code >= 0x0980 && code <= 0x09ff) return BENG_SPEC;
  if (code >= 0x0a00 && code <= 0x0a7f) return GURM_SPEC;
  return null;
}

type Token = {
  text: string;
  isConsonant: boolean;
  /** Inherent schwa that may be dropped by Hindi/Punjabi schwa deletion */
  hasInherent: boolean;
  /** True if followed by an explicit vowel/matra or nasal/visarga */
  explicitVowel: boolean;
  raw?: string;
};

function nasalForNext(nextRaw: string | undefined, spec: ScriptSpec): string {
  if (!nextRaw) return "n";
  if (spec.labialConsonants.has(nextRaw)) return "m";
  return "n";
}

function transliterateWord(word: string): string {
  // Determine dominant script for this word segment
  const firstIndic = [...word].find((ch) => getSpecForChar(ch) !== null);
  if (!firstIndic) return word;

  const chars = [...word];
  const tokens: Token[] = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    const spec = getSpecForChar(ch);

    if (!spec) {
      tokens.push({ text: ch, isConsonant: false, hasInherent: false, explicitVowel: false });
      i++;
      continue;
    }

    // Devanagari danda punctuation
    if (ch === "।" || ch === "॥") {
      tokens.push({ text: ".", isConsonant: false, hasInherent: false, explicitVowel: false });
      i++;
      continue;
    }

    // Digits
    if (ch in spec.digits) {
      tokens.push({ text: spec.digits[ch], isConsonant: false, hasInherent: false, explicitVowel: false });
      i++;
      continue;
    }

    // Gurmukhi addak (doubles following consonant)
    if (spec.addak && ch === spec.addak) {
      const next = chars[i + 1];
      if (next && next in spec.consonants) {
        const mapped = spec.consonants[next];
        // Double the base stop (first char of kh/gh/ch/etc.)
        tokens.push({ text: mapped[0], isConsonant: true, hasInherent: false, explicitVowel: false, raw: next });
      }
      i++;
      continue;
    }

    // Independent vowel
    if (ch in spec.vowels) {
      tokens.push({ text: spec.vowels[ch], isConsonant: false, hasInherent: false, explicitVowel: true });
      i++;
      continue;
    }

    // Consonant (with optional nukta, matra, or virama)
    if (ch in spec.consonants) {
      let base = spec.consonants[ch];
      let rawCons = ch;
      let j = i + 1;

      if (chars[j] === spec.nukta) {
        if (ch in spec.nuktaPairs) base = spec.nuktaPairs[ch];
        j++;
      }

      if (chars[j] === spec.virama) {
        // Conjunct consonant — no inherent vowel
        tokens.push({ text: base, isConsonant: true, hasInherent: false, explicitVowel: false, raw: rawCons });
        i = j + 1;
        continue;
      }

      if (chars[j] && chars[j] in spec.matras) {
        tokens.push({ text: base + spec.matras[chars[j]], isConsonant: true, hasInherent: false, explicitVowel: true, raw: rawCons });
        i = j + 1;
        continue;
      }

      // Consonant with inherent vowel (candidate for schwa deletion)
      tokens.push({ text: base, isConsonant: true, hasInherent: true, explicitVowel: false, raw: rawCons });
      i = j;
      continue;
    }

    // Anusvara / Tippi / Chandrabindu
    if (ch === spec.anusvara || (spec.tippi && ch === spec.tippi) || ch === spec.chandrabindu) {
      const next = chars[i + 1];
      const nasal = ch === spec.chandrabindu ? "n" : nasalForNext(next, spec);
      // Avoid emitting 'nn' if previous already ended in a nasal after bare vowel
      tokens.push({ text: nasal, isConsonant: false, hasInherent: false, explicitVowel: false });
      i++;
      continue;
    }

    // Visarga
    if (ch === spec.visarga) {
      tokens.push({ text: "h", isConsonant: false, hasInherent: false, explicitVowel: false });
      i++;
      continue;
    }

    // Stray matra / nukta / virama — skip cleanly
    if (ch in spec.matras) {
      tokens.push({ text: spec.matras[ch], isConsonant: false, hasInherent: false, explicitVowel: true });
    }
    i++;
  }

  // Apply natural schwa deletion (right-to-left) for Devanagari & Gurmukhi.
  // Bengali preserves more final/medial vowels so we only drop final inherent vowel
  // when preceded by another syllable with a vowel.
  const spec = getSpecForChar(firstIndic) ?? DEVA_SPEC;
  const keepSchwa = new Array<boolean>(tokens.length).fill(false);

  const consonantTokens = tokens
    .map((t, idx) => (t.isConsonant ? idx : -1))
    .filter((idx) => idx >= 0);

  if (consonantTokens.length === 1 && tokens[consonantTokens[0]].hasInherent) {
    // Single-consonant word keeps its vowel (e.g. न → na, कि → ki)
    keepSchwa[consonantTokens[0]] = true;
  } else if (tokens.length > 0) {
    let seenVowelAfter = false;
    for (let k = tokens.length - 1; k >= 0; k--) {
      const tok = tokens[k];
      if (!tok.isConsonant) {
        if (tok.explicitVowel) seenVowelAfter = true;
        continue;
      }

      if (tok.explicitVowel) {
        seenVowelAfter = true;
        continue;
      }

      if (!tok.hasInherent) {
        // Virama conjunct blocks vowel propagation
        seenVowelAfter = false;
        continue;
      }

      const prev = tokens[k - 1];
      const next = tokens[k + 1];

      // Last token in word: drop inherent vowel naturally (राख → rakh, सांभ → sambh)
      if (k === tokens.length - 1) {
        keepSchwa[k] = false;
        seenVowelAfter = false;
        continue;
      }

      // Immediately followed by anusvara/nasal (e.g., रंग → rang, पंछी → panchhi)
      if (next && !next.isConsonant && (next.text === "n" || next.text === "m" || next.text === "h")) {
        keepSchwa[k] = true;
        seenVowelAfter = true;
        continue;
      }

      // Preceded by a conjunct consonant (no vowel) → keep schwa for pronounceability
      if (prev && prev.isConsonant && !prev.hasInherent && !prev.explicitVowel) {
        keepSchwa[k] = true;
        seenVowelAfter = true;
        continue;
      }

      // Standard medial schwa deletion: VC_a_CV drops schwa when a vowel follows
      if (seenVowelAfter && k > 0) {
        keepSchwa[k] = false;
        seenVowelAfter = false;
      } else {
        keepSchwa[k] = true;
        seenVowelAfter = true;
      }
    }

    // Ensure the very first consonant of a word starting with a bare consonant keeps its vowel
    const firstIdx = consonantTokens[0];
    if (firstIdx !== undefined && tokens[firstIdx].hasInherent) {
      keepSchwa[firstIdx] = true;
    }
  }

  let out = "";
  for (let k = 0; k < tokens.length; k++) {
    out += tokens[k].text;
    if (tokens[k].hasInherent && keepSchwa[k]) {
      out += spec.inherent;
    }
  }

  return out;
}

/**
 * Romanize a full lyric line into natural Latin/Hinglish letters while
 * preserving whitespace, punctuation, and existing Latin segments.
 */
export function romanizeLine(line: string): string {
  if (!line || !hasNonLatinIndic(line)) return line;

  // Split preserving whitespace and punctuation so spacing/dashes stay identical
  const parts = line.split(/([\s,.;:!?"'()\[\]{}\-—–/]+)/);
  const converted = parts.map((part) => (hasNonLatinIndic(part) ? transliterateWord(part) : part)).join("");

  // Capitalize the first letter of the line and after sentence-ending punctuation
  return converted.replace(/(^|[.!?]\s+)([a-z])/g, (_, prefix: string, ch: string) => prefix + ch.toUpperCase());
}
