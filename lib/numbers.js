// Spelled-out cardinal numbers -> digits, for raw ASR text (PT-BR and English).
//
// Deterministic post-processing: no model, no latency. Only number phrases are
// rewritten (and "N por cento" / "N percent" -> "N%"); everything else stays
// verbatim. Articles stay words ("um evento", "a meeting"); quantities become
// digits ("um dia antes", "two weeks"). Portuguese uses dot thousands and
// spoken "vírgula"/"ponto"; English uses comma thousands and "point".

const NUMBER_WORDS = new Map();

function define(lang, kind, value, words, extra = {}) {
  for (const word of words) NUMBER_WORDS.set(word, { lang, kind, value, ...extra });
}

// Shared by both languages ("zero vírgula seis", "zero point six").
define("any", "unit", 0, ["zero"]);

// ---- Portuguese (pt) -------------------------------------------------------

// kind: "unit" (0-9) | "teen" (10-19) | "tens" (20-90) | "hundred" | "scale"
define("pt", "unit", 1, ["um", "uma"]);
define("pt", "unit", 2, ["dois", "duas"]);
define("pt", "unit", 3, ["tres"]);
define("pt", "unit", 4, ["quatro"]);
define("pt", "unit", 5, ["cinco"]);
define("pt", "unit", 6, ["seis"]);
define("pt", "unit", 7, ["sete"]);
define("pt", "unit", 8, ["oito"]);
define("pt", "unit", 9, ["nove"]);

define("pt", "teen", 10, ["dez"]);
define("pt", "teen", 11, ["onze"]);
define("pt", "teen", 12, ["doze"]);
define("pt", "teen", 13, ["treze"]);
define("pt", "teen", 14, ["catorze", "quatorze"]);
define("pt", "teen", 15, ["quinze"]);
define("pt", "teen", 16, ["dezesseis"]);
define("pt", "teen", 17, ["dezessete"]);
define("pt", "teen", 18, ["dezoito"]);
define("pt", "teen", 19, ["dezenove"]);

define("pt", "tens", 20, ["vinte"]);
define("pt", "tens", 30, ["trinta"]);
define("pt", "tens", 40, ["quarenta"]);
define("pt", "tens", 50, ["cinquenta"]);
define("pt", "tens", 60, ["sessenta"]);
define("pt", "tens", 70, ["setenta"]);
define("pt", "tens", 80, ["oitenta"]);
define("pt", "tens", 90, ["noventa"]);

define("pt", "hundred", 100, ["cem"], { mode: "cem" });
define("pt", "hundred", 100, ["cento"], { mode: "cento" });
define("pt", "hundred", 200, ["duzentos", "duzentas"], { mode: "plain" });
define("pt", "hundred", 300, ["trezentos", "trezentas"], { mode: "plain" });
define("pt", "hundred", 400, ["quatrocentos", "quatrocentas"], { mode: "plain" });
define("pt", "hundred", 500, ["quinhentos", "quinhentas"], { mode: "plain" });
define("pt", "hundred", 600, ["seiscentos", "seiscentas"], { mode: "plain" });
define("pt", "hundred", 700, ["setecentos", "setecentas"], { mode: "plain" });
define("pt", "hundred", 800, ["oitocentos", "oitocentas"], { mode: "plain" });
define("pt", "hundred", 900, ["novecentos", "novecentas"], { mode: "plain" });

define("pt", "scale", 1000, ["mil"], { order: 1, plural: false });
define("pt", "scale", 1e6, ["milhao"], { order: 2, plural: false });
define("pt", "scale", 1e6, ["milhoes"], { order: 2, plural: true });
define("pt", "scale", 1e9, ["bilhao"], { order: 3, plural: false });
define("pt", "scale", 1e9, ["bilhoes"], { order: 3, plural: true });
define("pt", "scale", 1e12, ["trilhao"], { order: 4, plural: false });
define("pt", "scale", 1e12, ["trilhoes"], { order: 4, plural: true });

define("pt", "decimal", 0, ["virgula"], { sep: "," });
define("pt", "decimal", 0, ["ponto"], { sep: "." });
define("pt", "conj", 0, ["e"]);

// "um/uma" stays a word unless one of these marks it as a quantity.
const ONE_PREFIXES = new Set([
  "dia", "numero", "hora", "horas", "mes", "pagina", "capitulo", "versao",
  "item", "andar", "linha", "opcao", "aula", "temporada", "episodio", "licao",
  "grau", "nivel", "fase", "etapa", "parte", "questao", "pergunta", "as",
]);
const QUANTITY_NOUNS = new Set([
  "real", "reais", "centavo", "centavos", "dolar", "dolares", "euro", "euros",
  "metro", "metros", "quilometro", "quilometros", "quilo", "quilos", "kilo",
  "kilos", "grama", "gramas", "litro", "litros", "mililitro", "mililitros",
  "grau", "graus", "minuto", "minutos", "hora", "horas", "dia", "dias",
  "semana", "semanas", "mes", "meses", "ano", "anos",
]);
// "nós dois", "eles dois" are pronouns, not numerals.
const TWO_PRONOUNS = new Set(["nos", "voces", "eles", "elas", "ambos", "ambas"]);

// ---- English (en) ----------------------------------------------------------

define("en", "unit", 1, ["one"]);
define("en", "unit", 2, ["two"]);
define("en", "unit", 3, ["three"]);
define("en", "unit", 4, ["four"]);
define("en", "unit", 5, ["five"]);
define("en", "unit", 6, ["six"]);
define("en", "unit", 7, ["seven"]);
define("en", "unit", 8, ["eight"]);
define("en", "unit", 9, ["nine"]);

define("en", "teen", 10, ["ten"]);
define("en", "teen", 11, ["eleven"]);
define("en", "teen", 12, ["twelve"]);
define("en", "teen", 13, ["thirteen"]);
define("en", "teen", 14, ["fourteen"]);
define("en", "teen", 15, ["fifteen"]);
define("en", "teen", 16, ["sixteen"]);
define("en", "teen", 17, ["seventeen"]);
define("en", "teen", 18, ["eighteen"]);
define("en", "teen", 19, ["nineteen"]);

define("en", "tens", 20, ["twenty"]);
define("en", "tens", 30, ["thirty"]);
define("en", "tens", 40, ["forty"]);
define("en", "tens", 50, ["fifty"]);
define("en", "tens", 60, ["sixty"]);
define("en", "tens", 70, ["seventy"]);
define("en", "tens", 80, ["eighty"]);
define("en", "tens", 90, ["ninety"]);

define("en", "hundred", 100, ["hundred"]);
define("en", "scale", 1000, ["thousand"], { order: 1 });
define("en", "scale", 1e6, ["million"], { order: 2 });
define("en", "scale", 1e9, ["billion"], { order: 3 });
define("en", "scale", 1e12, ["trillion"], { order: 4 });

define("en", "decimal", 0, ["point"], { sep: "." });
define("en", "conj", 0, ["and"]);
// "a hundred", "a thousand": only a lead-in to a scale, never a number by itself.
define("en", "article", 0, ["a", "an"]);

// "one" stays a word in pronoun/idiom contexts ("one of them", "no one",
// "one by one") and in proper names ("Xbox One", "One Piece").
const ONE_PRONOUN_PREV = new Set([
  "no", "any", "every", "some", "the", "this", "that", "which", "each", "by", "on", "to",
]);
const ONE_PRONOUN_NEXT = new Set(["of", "another", "by", "after", "on", "to"]);

// ---- Tokenizer / helpers ---------------------------------------------------

function fold(word) {
  return word.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function tokenize(text) {
  const words = [];
  let prevEnd = 0;
  for (const match of text.matchAll(/\p{L}+/gu)) {
    const raw = match[0];
    const start = match.index;
    const folded = fold(raw);
    words.push({
      raw,
      start,
      end: start + raw.length,
      gap: text.slice(prevEnd, start),
      folded,
      info: NUMBER_WORDS.get(folded) || null,
    });
    prevEnd = start + raw.length;
  }
  return words;
}

function isLang(info, lang) {
  return Boolean(info) && (info.lang === lang || info.lang === "any");
}

function ptInfo(words, idx) {
  const info = idx >= 0 && idx < words.length ? words[idx].info : null;
  return isLang(info, "pt") ? info : null;
}

function enInfo(words, idx) {
  const info = idx >= 0 && idx < words.length ? words[idx].info : null;
  return isLang(info, "en") ? info : null;
}

// True when word at idx is separated from the previous word only by spaces.
function spaceAdjacent(words, idx) {
  return idx > 0 && idx < words.length && /^\s+$/.test(words[idx].gap);
}

// English "twenty-one" (or "twenty one") splits tens and unit across hyphen/space.
function joinAdjacent(words, idx) {
  return idx > 0 && idx < words.length && /^(?:\s+|\s*-\s*)$/.test(words[idx].gap);
}

function isKind(words, idx, kind, lang) {
  return idx >= 0 && idx < words.length && spaceAdjacent(words, idx) && isLang(words[idx].info, lang) && words[idx].info.kind === kind;
}

// ---- Parsers: Portuguese ---------------------------------------------------

function parseTensOrUnitRestPt(words, idx) {
  const info = ptInfo(words, idx);
  if (!info) return null;
  if (info.kind === "unit") return info.value > 0 ? { value: info.value, next: idx + 1 } : null;
  if (info.kind === "teen") return { value: info.value, next: idx + 1 };
  if (info.kind === "tens") {
    let value = info.value;
    let next = idx + 1;
    const unit = isKind(words, next, "conj", "pt") && spaceAdjacent(words, next + 1) ? ptInfo(words, next + 1) : null;
    if (unit?.kind === "unit" && unit.value > 0) {
      value += unit.value;
      next += 2;
    }
    return { value, next };
  }
  return null;
}

// 1..999 (no "zero", no scales).
function parseSmallPt(words, idx) {
  const info = ptInfo(words, idx);
  if (!info) return null;
  if (info.kind === "unit" || info.kind === "teen") {
    return info.value > 0 ? { value: info.value, next: idx + 1 } : null;
  }
  if (info.kind === "tens") return parseTensOrUnitRestPt(words, idx);
  if (info.kind === "hundred") {
    const restIdx = idx + 1;
    if (isKind(words, restIdx, "conj", "pt") && spaceAdjacent(words, restIdx + 1)) {
      const rest = parseTensOrUnitRestPt(words, restIdx + 1);
      if (rest) return { value: info.value + rest.value, next: rest.next };
    }
    // "cento" only exists in compounds ("cento e cinco"); bare "cento" is not a number.
    if (info.mode === "cento") return null;
    return { value: info.value, next: idx + 1 };
  }
  return null;
}

function canStartPartPt(words, idx, lastOrder) {
  if (idx < 0 || idx >= words.length || !spaceAdjacent(words, idx)) return false;
  const info = ptInfo(words, idx);
  if (!info) return false;
  if (info.kind === "scale") return !info.plural && info.order < lastOrder;
  return parseSmallPt(words, idx) !== null;
}

// Cardinal 1..999... (also 0 via "zero"). Greedy; stops at the first token that
// cannot continue the phrase (including an "e" that is not a number connector).
function parseCardinalPt(words, idx0) {
  const first = ptInfo(words, idx0);
  if (!first) return null;
  if (first.kind === "unit" && first.value === 0) return { value: 0, next: idx0 + 1 };

  let idx = idx0;
  let total = 0;
  let lastOrder = Infinity;
  let progressed = false;

  while (idx < words.length) {
    let current = null;
    const small = parseSmallPt(words, idx);
    if (small) {
      current = small.value;
      idx = small.next;
    } else {
      // Implicit 1 before a singular scale ("mil", "milhão").
      const info = ptInfo(words, idx);
      if (info?.kind === "scale" && !info.plural && info.order < lastOrder) current = 1;
    }
    if (current === null) break;

    const scale = idx === idx0 || spaceAdjacent(words, idx) ? ptInfo(words, idx) : null;
    if (scale?.kind === "scale" && scale.order < lastOrder) {
      total += current * scale.value;
      lastOrder = scale.order;
      idx += 1;
      progressed = true;
      if (isKind(words, idx, "conj", "pt") && canStartPartPt(words, idx + 1, lastOrder)) idx += 1;
      if (!canStartPartPt(words, idx, lastOrder)) break;
      continue;
    }
    total += current;
    progressed = true;
    break;
  }

  return progressed ? { value: total, next: idx } : null;
}

// ---- Parsers: English ------------------------------------------------------

function enBelowHundred(words, idx) {
  const info = enInfo(words, idx);
  if (!info) return null;
  if (info.kind === "unit") return info.value > 0 ? { value: info.value, next: idx + 1 } : null;
  if (info.kind === "teen") return { value: info.value, next: idx + 1 };
  if (info.kind === "tens") {
    let value = info.value;
    let next = idx + 1;
    const unit = enInfo(words, next);
    if (unit?.kind === "unit" && unit.value > 0 && joinAdjacent(words, next)) {
      value += unit.value;
      next += 1;
    }
    return { value, next };
  }
  return null;
}

// "hundred" with optional remainder: "three hundred", "three hundred five",
// "three hundred and five", "a hundred and five".
function enHundredRest(words, mult, idx) {
  const base = mult * 100;
  if (spaceAdjacent(words, idx)) {
    const conj = enInfo(words, idx)?.kind === "conj";
    if (conj) {
      const rest = spaceAdjacent(words, idx + 1) ? enBelowHundred(words, idx + 1) : null;
      if (rest) return { value: base + rest.value, next: rest.next };
    } else {
      const rest = enBelowHundred(words, idx);
      if (rest) return { value: base + rest.value, next: rest.next };
    }
  }
  return { value: base, next: idx };
}

// 1..999 (no "zero", no scales beyond "hundred").
function parseSmallEn(words, idx) {
  const info = enInfo(words, idx);
  if (!info) return null;
  if (info.kind === "article") {
    const next = enInfo(words, idx + 1);
    if (next && spaceAdjacent(words, idx + 1)) {
      if (next.kind === "hundred") return enHundredRest(words, 1, idx + 2);
      if (next.kind === "scale") return { value: 1, next: idx + 1 };
    }
    return null;
  }
  if (info.kind === "hundred") return enHundredRest(words, 1, idx + 1);

  const below = enBelowHundred(words, idx);
  if (!below) return null;
  const hundred = enInfo(words, below.next);
  if (hundred?.kind === "hundred" && spaceAdjacent(words, below.next)) {
    return enHundredRest(words, below.value, below.next + 1);
  }
  return below;
}

function canStartPartEn(words, idx, lastOrder) {
  if (idx < 0 || idx >= words.length || !spaceAdjacent(words, idx)) return false;
  const info = enInfo(words, idx);
  if (!info) return false;
  if (info.kind === "scale") return info.order < lastOrder;
  if (info.kind === "article" || info.kind === "conj") return false;
  return parseSmallEn(words, idx) !== null;
}

function parseCardinalEn(words, idx0) {
  const first = enInfo(words, idx0);
  if (!first) return null;
  if (first.kind === "unit" && first.value === 0) return { value: 0, next: idx0 + 1 };

  let idx = idx0;
  let total = 0;
  let lastOrder = Infinity;
  let progressed = false;

  while (idx < words.length) {
    let current = null;
    const small = parseSmallEn(words, idx);
    if (small) {
      current = small.value;
      idx = small.next;
    } else {
      const info = enInfo(words, idx);
      if (info?.kind === "scale" && info.order < lastOrder) current = 1;
    }
    if (current === null) break;

    const scale = idx === idx0 || spaceAdjacent(words, idx) ? enInfo(words, idx) : null;
    if (scale?.kind === "scale" && scale.order < lastOrder) {
      total += current * scale.value;
      lastOrder = scale.order;
      idx += 1;
      progressed = true;
      if (isKind(words, idx, "conj", "en") && canStartPartEn(words, idx + 1, lastOrder)) idx += 1;
      if (!canStartPartEn(words, idx, lastOrder)) break;
      continue;
    }
    total += current;
    progressed = true;
    break;
  }

  return progressed ? { value: total, next: idx } : null;
}

// ---- Shared parsing --------------------------------------------------------

// Digits after a decimal word: digit words concatenate ("zero five" -> "05"),
// otherwise a cardinal value ("catorze" -> "14", "twenty five" -> "25").
function parseFraction(words, idx, lang) {
  if (idx >= words.length || !spaceAdjacent(words, idx)) return null;
  let j = idx;
  let digits = "";
  while (j < words.length && spaceAdjacent(words, j)) {
    const info = words[j].info;
    if (!isLang(info, lang) || info?.kind !== "unit" || info.value > 9) break;
    digits += String(info.value);
    j += 1;
  }
  if (digits) return { digits, next: j };
  const card = lang === "pt" ? parseCardinalPt(words, idx) : parseCardinalEn(words, idx);
  if (card && card.value > 0) return { digits: String(card.value), next: card.next };
  return null;
}

// Picks the grammar for the token at i. Only "zero" is shared, so it follows
// the next number word ("zero point six" -> en, "zero vírgula seis" -> pt).
function expressionLang(words, i) {
  const info = words[i].info;
  if (!info) return null;
  if (info.lang !== "any") return info.lang;
  for (let j = i + 1; j < words.length && j <= i + 3; j++) {
    if (!spaceAdjacent(words, j)) break;
    const next = words[j].info;
    if (!next) break;
    if (next.lang !== "any") return next.lang;
  }
  return "pt";
}

function parseExpression(words, idx, lang) {
  const card = lang === "pt" ? parseCardinalPt(words, idx) : parseCardinalEn(words, idx);
  if (!card) return null;
  let { value, next } = card;
  let sep = null;
  let frac = null;
  const decimal = spaceAdjacent(words, next) ? words[next].info : null;
  if (decimal?.kind === "decimal" && isLang(decimal, lang)) {
    const parsed = parseFraction(words, next + 1, lang);
    if (parsed) {
      sep = decimal.sep;
      frac = parsed.digits;
      next = parsed.next;
    }
  }
  return { value, next, sep, frac, lang };
}

// "N por cento" / "N percent" / "N per cent": number of words after the value.
function percentLength(words, next, lang) {
  if (next >= words.length || !spaceAdjacent(words, next)) return 0;
  const word = words[next].folded;
  if (lang === "pt") {
    return word === "por" && spaceAdjacent(words, next + 1) && words[next + 1]?.folded === "cento" ? 2 : 0;
  }
  if (word === "percent") return 1;
  if (word === "per" && spaceAdjacent(words, next + 1) && words[next + 1]?.folded === "cent") return 2;
  return 0;
}

function formatGrouped(value, lang) {
  const digits = String(value);
  if (value < 10000) return digits;
  const sep = lang === "en" ? "," : ".";
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += sep;
    out += digits[i];
  }
  return out;
}

function formatValue(expr) {
  const whole = formatGrouped(expr.value, expr.lang);
  return expr.sep ? `${whole}${expr.sep}${expr.frac}` : whole;
}

function oneIsNumeric(words, idx) {
  if (spaceAdjacent(words, idx) && ONE_PREFIXES.has(words[idx - 1].folded)) return true;
  if (spaceAdjacent(words, idx + 1) && QUANTITY_NOUNS.has(words[idx + 1]?.folded)) return true;
  return false;
}

function pronounContext(words, idx) {
  return spaceAdjacent(words, idx) && TWO_PRONOUNS.has(words[idx - 1].folded);
}

function oneStaysWordEn(words, idx) {
  if (idx > 0 && /^[\s-]+$/.test(words[idx].gap) && ONE_PRONOUN_PREV.has(words[idx - 1].folded)) return true;
  const next = words[idx + 1];
  if (next && /^\s+$/.test(next.gap) && ONE_PRONOUN_NEXT.has(next.folded)) return true;
  // Proper names: "Xbox One", "One Piece".
  if (words[idx].raw === "One") {
    const prev = idx > 0 && /^\s+$/.test(words[idx].gap) ? words[idx - 1] : null;
    const following = next && /^\s+$/.test(next.gap) ? next : null;
    if ((prev && /^\p{Lu}/u.test(prev.raw)) || (following && /^\p{Lu}/u.test(following.raw))) return true;
  }
  return false;
}

// Convert spelled-out PT-BR and English cardinal numbers in `text` to digits.
export function normalizeNumbers(text) {
  if (!text) return text;
  const words = tokenize(text);
  let out = "";
  let last = 0;
  let i = 0;

  while (i < words.length) {
    const lang = expressionLang(words, i);
    if (!lang) {
      i += 1;
      continue;
    }
    const expr = parseExpression(words, i, lang);
    if (!expr) {
      i += 1;
      continue;
    }

    let next = expr.next;
    const pLen = percentLength(words, next, lang);
    const percent = pLen > 0;
    if (percent) next += pLen;

    const single = expr.next === i + 1 && !expr.sep;
    if (single && !percent) {
      const word = words[i].folded;
      if (lang === "pt") {
        if ((word === "um" || word === "uma") && !oneIsNumeric(words, i)) {
          i += 1;
          continue;
        }
        if ((word === "dois" || word === "duas") && pronounContext(words, i)) {
          i += 1;
          continue;
        }
      } else if (word === "one" && oneStaysWordEn(words, i)) {
        i += 1;
        continue;
      }
    }

    let replacement = formatValue(expr);
    if (percent) replacement += "%";
    out += text.slice(last, words[i].start) + replacement;
    last = words[next - 1].end;
    i = next;
  }
  out += text.slice(last);

  // ASR sometimes emits digits already ("5 por cento", "5 percent"); finish those too.
  return out.replace(/(\d+(?:[.,]\d+)*)\s+(?:por\s+cento|per\s*cent|percent)\b/gi, "$1%");
}
