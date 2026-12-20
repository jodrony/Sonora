// Zero-dependency offline phonetic transliteration (romanization) for Indic scripts.
// Supports Devanagari (Hindi/Urdu/Haryanvi/Marathi), Bengali, and Gurmukhi (Punjabi).
// Converts script to natural Latin/Hinglish spelling (not translation).

import { ROMANIZE_OVERRIDES } from "./romanizeDict";

const NON_LATIN_INDIC_RE = /[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F]/;

export function hasNonLatinIndic(text: string | null | undefined): boolean {
  if (!text) return false;
  return NON_LATIN_INDIC_RE.test(text);
}

// Bounded cache (FIFO eviction at 500 entries) so toggling/re-rendering stays instant.
const CACHE_LIMIT = 500;
const lineCache = new Map<string, string>();

function getCached(key: string): string | undefined {
  return lineCache.get(key);
}

function setCached(key: string, val: string) {
  if (lineCache.size >= CACHE_LIMIT) {
    const oldest = lineCache.keys().next().value;
    if (oldest !== undefined) lineCache.delete(oldest);
  }
  lineCache.set(key, val);
}

// ─── Devanagari (U+0900–U+097F) ───────────────────────────────────────────
const DEVA_VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo",
  ऋ: "ri", ॠ: "ri", ऌ: "li", ए: "e", ऐ: "ai",
  ओ: "o", औ: "au", ऑ: "o", ऍ: "e", ऎ: "e", ऒ: "o",
};

const DEVA_MATRAS: Record<string, string> = {
  "\u093E": "aa", // ा (shortened to 'a' word-finally below)
  "\u093F": "i",  // ि
  "\u0940": "ee", // ी (shortened to 'i' word-finally below)
  "\u0941": "u",  // ु
  "\u0942": "oo", // ू (shortened to 'u' word-finally below)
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
  ਅ: "a", ਆ: "aa", ਇ: "i", ਈ: "ee", ਉ: "u", ਊ: "oo",
  ਏ: "e", ਐ: "ai", ਓ: "o", ਔ: "au",
};

const GURM_MATRAS: Record<string, string> = {
  "\u0A3E": "aa", // ਾ (shortened to 'a' word-finally below)
  "\u0A3F": "i",  // ਿ
  "\u0A40": "ee", // ੀ (shortened to 'i' word-finally below)
  "\u0A41": "u",  // ੁ
  "\u0A42": "oo", // ੂ (shortened to 'u' word-finally below)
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

type ScriptId = "deva" | "beng" | "gurm";

type ScriptSpec = {
  id: ScriptId;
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
  labialBase: Set<string>;
  velarBase: Set<string>;
};

const DEVA_SPEC: ScriptSpec = {
  id: "deva",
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
  labialBase: new Set(["प", "फ", "ब", "भ", "म", "फ़"]),
  velarBase: new Set(["क", "ख", "ग", "घ", "क़", "ख़", "ग़"]),
};

const BENG_SPEC: ScriptSpec = {
  id: "beng",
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
  labialBase: new Set(["প", "ফ", "ব", "ভ", "ম"]),
  velarBase: new Set(["ক", "খ", "গ", "ঘ"]),
};

const GURM_SPEC: ScriptSpec = {
  id: "gurm",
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
  labialBase: new Set(["ਪ", "ਫ", "ਬ", "ਭ", "ਮ", "ਫ਼"]),
  velarBase: new Set(["ਕ", "ਖ", "ਗ", "ਘ", "ਖ਼", "ਗ਼"]),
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
  /** Inherent schwa/o that may be dropped by script rules */
  hasInherent: boolean;
  /** True if followed by an explicit vowel/matra or nasal/visarga */
  explicitVowel: boolean;
  /** True if emitted by Gurmukhi addak (geminator, not a blocking onset cluster) */
  isAddak?: boolean;
  /** Raw vowel matra text if present (for final-vowel shortening) */
  matra?: string;
  raw?: string;
};

function nasalForContext(
  nextRaw: string | undefined,
  isWordFinal: boolean,
  isChandrabindu: boolean,
  spec: ScriptSpec,
): string {
  if (spec.id === "beng") {
    if (!isChandrabindu) return "ng"; // Bengali anusvara ং is consistently 'ng'
    return "n";
  }
  if (isChandrabindu) return "n";
  if (isWordFinal || !nextRaw) return "n";
  // Match both precomposed and base forms (e.g. फ followed by decomposed nukta)
  if (spec.labialBase.has(nextRaw)) return "m";
  if (spec.velarBase.has(nextRaw)) {
    // 'ng' before g/gh reads naturally (रंग → rang, संग → sang); 'n' before k/kh (शंका → shanka)
    if (nextRaw === "ग" || nextRaw === "घ" || nextRaw === "ग़" || nextRaw === "ਗ" || nextRaw === "ਘ" || nextRaw === "ਗ਼") {
      return "ng";
    }
    return "n";
  }
  return "n";
}

function addakDoublePrefix(mapped: string): string {
  // Clean doubling for Gurmukhi aspirated stops/affricates (avoid ugly 'cchh' or 'gg' quirks)
  if (mapped === "chh" || mapped === "ch") return "c";
  if (mapped === "kh") return "k";
  if (mapped === "gh") return "g";
  if (mapped === "jh") return "j";
  if (mapped === "th") return "t";
  if (mapped === "dh") return "d";
  if (mapped === "ph") return "p";
  if (mapped === "bh") return "b";
  return mapped[0] ?? "";
}

function shortenFinalLongVowel(v: string): string {
  if (v === "aa") return "a";
  if (v === "ee") return "i";
  if (v === "oo") return "u";
  return v;
}

function transliterateWord(rawWord: string): string {
  // Whole-word curated override check (NFC-normalized so decomposed nuqta matches)
  const nfc = rawWord.normalize("NFC");
  const override = ROMANIZE_OVERRIDES.get(nfc);
  if (override !== undefined) return override;

  const firstIndic = [...nfc].find((ch) => getSpecForChar(ch) !== null);
  if (!firstIndic) return rawWord;

  const chars = [...nfc];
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
        const prefix = addakDoublePrefix(mapped);
        // Avoid doubling if previous already ends with same prefix
        const prevTxt = tokens[tokens.length - 1]?.text ?? "";
        if (prefix && !prevTxt.endsWith(prefix)) {
          tokens.push({ text: prefix, isConsonant: true, hasInherent: false, explicitVowel: false, isAddak: true, raw: next });
        }
      }
      i++;
      continue;
    }

    // Bengali special conjuncts: ক্ষ (ksha / kkha) & জ্ঞ (gy)
    if (spec.id === "beng" && chars[i + 1] === spec.virama) {
      if (ch === "ক" && chars[i + 2] === "ষ") {
        const isInitial = tokens.length === 0;
        const base = isInitial ? "kh" : "kkh";
        const j = i + 3;
        if (chars[j] && chars[j] in spec.matras) {
          tokens.push({ text: base + spec.matras[chars[j]], isConsonant: true, hasInherent: false, explicitVowel: true, matra: spec.matras[chars[j]], raw: ch });
          i = j + 1;
        } else {
          tokens.push({ text: base, isConsonant: true, hasInherent: true, explicitVowel: false, raw: ch });
          i = j;
        }
        continue;
      }
      if (ch === "জ" && chars[i + 2] === "ঞ") {
        const base = "gy";
        const j = i + 3;
        if (chars[j] && chars[j] in spec.matras) {
          tokens.push({ text: base + spec.matras[chars[j]], isConsonant: true, hasInherent: false, explicitVowel: true, matra: spec.matras[chars[j]], raw: ch });
          i = j + 1;
        } else {
          tokens.push({ text: base, isConsonant: true, hasInherent: true, explicitVowel: false, raw: ch });
          i = j;
        }
        continue;
      }
    }

    // Independent vowel
    if (ch in spec.vowels) {
      const v = spec.vowels[ch];
      tokens.push({ text: v, isConsonant: false, hasInherent: false, explicitVowel: true, matra: v });
      i++;
      continue;
    }

    // Consonant (with optional decomposed nukta, virama, phala, or matra)
    if (ch in spec.consonants) {
      let base = spec.consonants[ch];
      const rawCons = ch;
      let j = i + 1;

      if (chars[j] === spec.nukta) {
        if (ch in spec.nuktaPairs) base = spec.nuktaPairs[ch];
        j++;
      }

      if (chars[j] === spec.virama) {
        const afterVirama = chars[j + 1];

        // Bengali ja-phala (্য) & ba-phala (্ব)
        if (spec.id === "beng" && afterVirama === "য") {
          const isInitial = tokens.length === 0;
          const outBase = isInitial ? `${base}y` : base === "n" || base === "t" ? `${base}y` : `${base}y`;
          const k = j + 2;
          if (chars[k] && chars[k] in spec.matras) {
            tokens.push({ text: outBase + spec.matras[chars[k]], isConsonant: true, hasInherent: false, explicitVowel: true, matra: spec.matras[chars[k]], raw: rawCons });
            i = k + 1;
          } else {
            tokens.push({ text: outBase, isConsonant: true, hasInherent: true, explicitVowel: false, raw: rawCons });
            i = k;
          }
          continue;
        }
        if (spec.id === "beng" && afterVirama === "ব") {
          // Word-initial ba-phala is silent (স্বপ্ন → shopno), medial tends to sound like w/double
          const outBase = tokens.length === 0 ? base : `${base}w`;
          const k = j + 2;
          if (chars[k] && chars[k] in spec.matras) {
            tokens.push({ text: outBase + spec.matras[chars[k]], isConsonant: true, hasInherent: false, explicitVowel: true, matra: spec.matras[chars[k]], raw: rawCons });
            i = k + 1;
          } else {
            tokens.push({ text: outBase, isConsonant: true, hasInherent: true, explicitVowel: false, raw: rawCons });
            i = k;
          }
          continue;
        }

        // Gurmukhi subjoined ਰ/ਹ/ਵ (pairin)
        if (spec.id === "gurm" && (afterVirama === "ਰ" || afterVirama === "ਹ" || afterVirama === "ਵ")) {
          const sub = afterVirama === "ਰ" ? "r" : afterVirama === "ਹ" ? "h" : "w";
          const k = j + 2;
          if (chars[k] && chars[k] in spec.matras) {
            tokens.push({ text: base + sub + spec.matras[chars[k]], isConsonant: true, hasInherent: false, explicitVowel: true, matra: spec.matras[chars[k]], raw: rawCons });
            i = k + 1;
          } else {
            tokens.push({ text: base + sub, isConsonant: true, hasInherent: true, explicitVowel: false, raw: rawCons });
            i = k;
          }
          continue;
        }

        // Standard virama conjunct — no inherent vowel
        tokens.push({ text: base, isConsonant: true, hasInherent: false, explicitVowel: false, raw: rawCons });
        i = j + 1;
        continue;
      }

      if (chars[j] && chars[j] in spec.matras) {
        const m = spec.matras[chars[j]];
        tokens.push({ text: base + m, isConsonant: true, hasInherent: false, explicitVowel: true, matra: m, raw: rawCons });
        i = j + 1;
        continue;
      }

      // Consonant with inherent vowel (candidate for schwa/o deletion)
      tokens.push({ text: base, isConsonant: true, hasInherent: true, explicitVowel: false, raw: rawCons });
      i = j;
      continue;
    }

    // Anusvara / Tippi / Chandrabindu
    if (ch === spec.anusvara || (spec.tippi && ch === spec.tippi) || ch === spec.chandrabindu) {
      const next = chars[i + 1];
      const isFinal = next === undefined;
      const nasal = nasalForContext(next, isFinal, ch === spec.chandrabindu, spec);
      // Avoid emitting 'ngg' when velar nasal already precedes 'g'
      const prev = tokens[tokens.length - 1];
      if (nasal === "ng" && (next === "ग" || next === "घ" || next === "ग़" || next === "ਗ" || next === "ਘ" || next === "ਗ਼")) {
        tokens.push({ text: "n", isConsonant: false, hasInherent: false, explicitVowel: false });
      } else if (!(prev && !prev.isConsonant && prev.text === nasal)) {
        tokens.push({ text: nasal, isConsonant: false, hasInherent: false, explicitVowel: false });
      }
      i++;
      continue;
    }

    // Visarga
    if (ch === spec.visarga) {
      tokens.push({ text: "h", isConsonant: false, hasInherent: false, explicitVowel: false });
      i++;
      continue;
    }

    // Stray matra / nukta / virama
    if (ch in spec.matras) {
      const m = spec.matras[ch];
      tokens.push({ text: m, isConsonant: false, hasInherent: false, explicitVowel: true, matra: m });
    }
    i++;
  }

  const spec = getSpecForChar(firstIndic) ?? DEVA_SPEC;
  const keepSchwa = new Array<boolean>(tokens.length).fill(false);

  const consonantTokens = tokens
    .map((t, idx) => (t.isConsonant ? idx : -1))
    .filter((idx) => idx >= 0);

  if (spec.id === "beng") {
    // Bengali keeps inherent 'o' much more generously than Hindi/Punjabi.
    // Drop word-final 'o' in multisyllabic words unless preceded by a conjunct.
    for (let k = 0; k < tokens.length; k++) {
      const tok = tokens[k];
      if (!tok.isConsonant || !tok.hasInherent) continue;
      if (k === tokens.length - 1 && tokens.length > 1) {
        const prev = tokens[k - 1];
        const afterConjunct = prev && prev.isConsonant && !prev.hasInherent && !prev.explicitVowel;
        keepSchwa[k] = afterConjunct;
      } else {
        keepSchwa[k] = true;
      }
    }
  } else if (consonantTokens.length === 1 && tokens[consonantTokens[0]].hasInherent) {
    // Single-consonant word keeps its vowel (e.g. न → na)
    keepSchwa[consonantTokens[0]] = true;
  } else if (tokens.length > 0) {
    // Devanagari & Gurmukhi context-aware schwa deletion (right-to-left)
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

      // Last token in word: drop inherent vowel (राख → rakh), except after bare conjunct
      if (k === tokens.length - 1) {
        const afterConjunct = prev && prev.isConsonant && !prev.hasInherent && !prev.explicitVowel;
        keepSchwa[k] = Boolean(afterConjunct && consonantTokens.length === 2);
        seenVowelAfter = keepSchwa[k];
        continue;
      }

      // Immediately followed by anusvara/nasal/visarga (रंग → rang, पंछी → panchhi)
      if (next && !next.isConsonant && (next.text === "n" || next.text === "m" || next.text === "ng" || next.text === "h")) {
        keepSchwa[k] = true;
        seenVowelAfter = true;
        continue;
      }

      // Preceded by a true conjunct consonant (not Gurmukhi addak geminator) → keep schwa
      if (prev && prev.isConsonant && !prev.hasInherent && !prev.explicitVowel && !prev.isAddak) {
        keepSchwa[k] = true;
        seenVowelAfter = true;
        continue;
      }

      // Standard medial VCaCV deletion when followed by a vowel,
      // but keep schwa if next syllable is also a bare CVC consonant (e.g. चमकता → chamakta)
      if (seenVowelAfter && k > 0) {
        const nextIsFinalBare = k + 1 === tokens.length - 1 && next?.isConsonant && next.hasInherent;
        if (nextIsFinalBare) {
          keepSchwa[k] = true;
          seenVowelAfter = true;
        } else {
          keepSchwa[k] = false;
          seenVowelAfter = false;
        }
      } else {
        keepSchwa[k] = true;
        seenVowelAfter = true;
      }
    }

    // First bare consonant of a word always retains its vowel
    const firstIdx = consonantTokens[0];
    if (firstIdx !== undefined && tokens[firstIdx].hasInherent) {
      keepSchwa[firstIdx] = true;
    }
  }

  let out = "";
  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k];
    let chunk = tok.text;
    // Keep final long vowels natural (e.g. मेरा → mera, ज़िंदगी → zindagi, नशा → nasha)
    // while keeping medial long vowels clear (e.g. रात → raat, नींद → neend, दूर → door)
    if (k === tokens.length - 1 && tok.explicitVowel && tok.matra && tokens.length > 1) {
      const shortened = shortenFinalLongVowel(tok.matra);
      if (shortened !== tok.matra && chunk.endsWith(tok.matra)) {
        chunk = chunk.slice(0, -tok.matra.length) + shortened;
      }
    }
    out += chunk;
    if (tok.hasInherent && keepSchwa[k]) {
      out += spec.inherent;
    }
  }

  // Collapse awkward triple repeats or stray ii/uu
  return out.replace(/ii/g, "i").replace(/uu/g, "u").replace(/aaa/g, "aa");
}

/**
 * Romanize a full lyric line into natural Latin/Hinglish letters while
 * preserving whitespace, punctuation, token count, and existing Latin segments.
 * Cached up to 500 unique lines for instant toggling on low-spec GPUs.
 */
export function romanizeLine(line: string): string {
  if (!line || !hasNonLatinIndic(line)) return line;

  const cached = getCached(line);
  if (cached !== undefined) return cached;

  // Split preserving whitespace and punctuation so spacing/dashes/sync stay 1:1
  const parts = line.split(/([\s,.;:!?"'()\[\]{}\-—–/।॥]+)/);
  const converted = parts
    .map((part) => (hasNonLatinIndic(part) ? transliterateWord(part) : part))
    .join("");

  // Capitalize first letter of the line and after sentence-ending punctuation
  const result = converted.replace(
    /(^|[.!?]\s+)([a-z])/g,
    (_, prefix: string, ch: string) => prefix + ch.toUpperCase(),
  );

  setCached(line, result);
  return result;
}
