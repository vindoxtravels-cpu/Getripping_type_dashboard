/* Writes Indian scripts in English letters, for Hinglish captions and the "English letters" option.
 * Hindi, Telugu, Kannada and Malayalam are laid out in parallel in Unicode, so one table indexed by the position
 * inside the script's block reads all four. Tamil has its own small table. The result is a readable, approximate
 * romanisation (how people type these languages), not a scholarly transliteration.
 */
(() => {
  "use strict";
  const BASES = { deva: 0x900, telu: 0xc00, knda: 0xc80, mlym: 0xd00 };
  const IND_VOWEL = {
    5: "a",
    6: "aa",
    7: "i",
    8: "ee",
    9: "u",
    10: "oo",
    11: "ri",
    12: "li",
    14: "e",
    15: "e",
    16: "ai",
    17: "o",
    18: "o",
    19: "o",
    20: "au",
  };
  const MATRA = {
    62: "aa",
    63: "i",
    64: "ee",
    65: "u",
    66: "oo",
    67: "ri",
    69: "e",
    70: "e",
    71: "e",
    72: "ai",
    73: "o",
    74: "o",
    75: "o",
    76: "au",
  };
  const CONS = {
    21: "k",
    22: "kh",
    23: "g",
    24: "gh",
    25: "ng",
    26: "ch",
    27: "chh",
    28: "j",
    29: "jh",
    30: "ny",
    31: "t",
    32: "th",
    33: "d",
    34: "dh",
    35: "n",
    36: "t",
    37: "th",
    38: "d",
    39: "dh",
    40: "n",
    41: "n",
    42: "p",
    43: "ph",
    44: "b",
    45: "bh",
    46: "m",
    47: "y",
    48: "r",
    49: "r",
    50: "l",
    51: "l",
    52: "zh",
    53: "v",
    54: "sh",
    55: "sh",
    56: "s",
    57: "h",
    88: "q",
    89: "kh",
    90: "g",
    91: "z",
    92: "r",
    93: "rh",
    94: "f",
    95: "y",
  };
  const NUKTA_OF = {
    k: "q",
    g: "g",
    j: "z",
    d: "r",
    dh: "rh",
    ph: "f",
    kh: "kh",
  };
  const CHILLU = {
    0xd7a: "n",
    0xd7b: "n",
    0xd7c: "r",
    0xd7d: "l",
    0xd7e: "l",
    0xd7f: "k",
  };
  const TA_V = {
    0xb85: "a",
    0xb86: "aa",
    0xb87: "i",
    0xb88: "ee",
    0xb89: "u",
    0xb8a: "oo",
    0xb8e: "e",
    0xb8f: "e",
    0xb90: "ai",
    0xb92: "o",
    0xb93: "o",
    0xb94: "au",
  };
  const TA_M = {
    0xbbe: "aa",
    0xbbf: "i",
    0xbc0: "ee",
    0xbc1: "u",
    0xbc2: "oo",
    0xbc6: "e",
    0xbc7: "e",
    0xbc8: "ai",
    0xbca: "o",
    0xbcb: "o",
    0xbcc: "au",
  };
  const TA_C = {
    0xb95: "k",
    0xb99: "ng",
    0xb9a: "ch",
    0xb9c: "j",
    0xb9e: "ny",
    0xb9f: "t",
    0xba3: "n",
    0xba4: "th",
    0xba8: "n",
    0xba9: "n",
    0xbaa: "p",
    0xbae: "m",
    0xbaf: "y",
    0xbb0: "r",
    0xbb1: "r",
    0xbb2: "l",
    0xbb3: "l",
    0xbb4: "zh",
    0xbb5: "v",
    0xbb7: "sh",
    0xbb8: "s",
    0xbb9: "h",
  };
  const scriptOf = (cp) =>
    cp >= 0x900 && cp < 0x980
      ? "deva"
      : cp >= 0xb80 && cp < 0xc00
        ? "taml"
        : cp >= 0xc00 && cp < 0xc80
          ? "telu"
          : cp >= 0xc80 && cp < 0xd00
            ? "knda"
            : cp >= 0xd00 && cp < 0xd80
              ? "mlym"
              : null;

  function word(w) {
    const sy = []; // syllables: { c, v, inh, nas } or { raw }
    let cur = null,
      script = null;
    for (const ch of w) {
      const cp = ch.codePointAt(0),
        s = scriptOf(cp);
      if (!s) {
        sy.push({ raw: ch });
        cur = null;
        continue;
      }
      script = script || s;
      if (cp === 0x964 || cp === 0x965) {
        sy.push({ raw: "." });
        cur = null;
        continue;
      }
      if (cp >= 0x966 && cp <= 0x96f) {
        sy.push({ raw: String(cp - 0x966) });
        cur = null;
        continue;
      }
      if (s === "taml") {
        if (TA_C[cp]) sy.push((cur = { c: TA_C[cp], v: "a", inh: true }));
        else if (TA_V[cp]) {
          sy.push({ c: "", v: TA_V[cp] });
          cur = null;
        } else if (TA_M[cp] && cur) {
          cur.v = TA_M[cp];
          cur.inh = false;
        } else if (cp === 0xbcd && cur) {
          cur.v = "";
          cur.inh = false;
        } else if (cp === 0xb82 && cur) cur.v += "m";
        continue;
      }
      if (CHILLU[cp]) {
        sy.push({ c: CHILLU[cp], v: "" });
        cur = null;
        continue;
      }
      const off = cp - BASES[s];
      if (CONS[off] !== undefined && !(off >= 88 && s !== "deva"))
        sy.push((cur = { c: CONS[off], v: "a", inh: true }));
      else if (off === 0x34 || off === 0x31)
        sy.push((cur = { c: off === 0x34 ? "zh" : "r", v: "a", inh: true }));
      else if (IND_VOWEL[off] !== undefined) {
        sy.push({ c: "", v: IND_VOWEL[off] });
        cur = null;
      } else if (MATRA[off] !== undefined && cur) {
        cur.v = MATRA[off];
        cur.inh = false;
      } else if (off === 0x4d && cur) {
        cur.v = "";
        cur.inh = false;
      } else if (off === 0x3c && cur) cur.c = NUKTA_OF[cur.c] || cur.c;
      else if (off === 1 || off === 2) {
        if (cur) {
          cur.v += script === "deva" ? "n" : "m";
          cur.nas = true;
        } else sy.push({ c: "", v: script === "deva" ? "n" : "m" });
      } else if (off === 3) {
        if (cur) cur.v += "h";
      }
    }
    /* Hindi drops the "a" at the end of a word and between syllables (samajhna, not samajahana): right to left, never the first one */
    if (script === "deva") {
      const letters = sy.filter((x) => x.raw === undefined);
      for (let i = letters.length - 1; i >= 1; i--) {
        const x = letters[i],
          next = letters[i + 1],
          prev = letters[i - 1];
        if (!x.inh || x.nas) continue;
        if (!next || (next.v !== "" && prev.v !== "")) x.v = "";
      }
    }
    let out = sy.map((x) => (x.raw !== undefined ? x.raw : x.c + x.v)).join("");
    /* word-final long vowels are short in how people write Hinglish: kya, ki, tha */
    if (script === "deva" && out.length > 2)
      out = out.replace(/aa$/, "a").replace(/ee$/, "i");
    return out;
  }
  /** Text with any Indian script written in English letters; everything else is kept. */
  function romanise(text) {
    return String(text || "")
      .split(/(\s+)/)
      .map((w) => (/[ऀ-ൿ]/.test(w) ? w.replace(/[ऀ-ൿ]+/g, word) : w))
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  }
  const API = { romanise, word };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else window.Indic = API;
})();
