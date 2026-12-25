// Spelled-out Portuguese cardinal numbers -> digits, for raw ASR text.
//
// Deterministic post-processing: no model, no latency. Only number phrases are
// rewritten (and "N por cento" -> "N%"); everything else stays verbatim.
// Articles stay words ("um evento", "um ponto importante"); quantities become
// digits ("um dia antes", "duzentos", "dois milhões").

const NUMBER_WORDS = new Map();

function define(kind, value, words, extra = {}) {
  for (const word of words) NUMBER_WORDS.set(word, { kind, value, ...extra });
}

// kind: "unit" (0-9) | "teen" (10-19) | "tens" (20-90) | "hundred" | "scale"
define("unit", 0, ["zero"]);
define("unit", 1, ["um", "uma"]);
define("unit", 2, ["dois", "duas"]);
define("unit", 3, ["tres"]);
define("unit", 4, ["quatro"]);
define("unit", 5, ["cinco"]);
define("unit", 6, ["seis"]);
define("unit", 7, ["sete"]);
define("unit", 8, ["oito"]);
define("unit", 9, ["nove"]);

define("teen", 10, ["dez"]);
define("teen", 11, ["onze"]);
define("teen", 12, ["doze"]);
define("teen", 13, ["treze"]);
define("teen", 14, ["catorze", "quatorze"]);
define("teen", 15, ["quinze"]);
define("teen", 16, ["dezesseis"]);
define("teen", 17, ["dezessete"]);
define("teen", 18, ["dezoito"]);
define("teen", 19, ["dezenove"]);

define("tens", 20, ["vinte"]);
define("tens", 30, ["trinta"]);
define("tens", 40, ["quarenta"]);
define("tens", 50, ["cinquenta"]);
define("tens", 60, ["sessenta"]);
define("tens", 70, ["setenta"]);
define("tens", 80, ["oitenta"]);
define("tens", 90, ["noventa"]);

define("hundred", 100, ["cem"], { mode: "cem" });
define("hundred", 100, ["cento"], { mode: "cento" });
define("hundred", 200, ["duzentos", "duzentas"], { mode: "plain" });
define("hundred", 300, ["trezentos", "trezentas"], { mode: "plain" });
define("hundred", 400, ["quatrocentos", "quatrocentas"], { mode: "plain" });
define("hundred", 500, ["quinhentos", "quinhentas"], { mode: "plain" });
define("hundred", 600, ["seiscentos", "seiscentas"], { mode: "plain" });
define("hundred", 700, ["setecentos", "setecentas"], { mode: "plain" });
define("hundred", 800, ["oitocentos", "oitocentas"], { mode: "plain" });
define("hundred", 900, ["novecentos", "novecentas"], { mode: "plain" });

define("scale", 1000, ["mil"], { order: 1, plural: false });
define("scale", 1e6, ["milhao"], { order: 2, plural: false });
define("scale", 1e6, ["milhoes"], { order: 2, plural: true });
define("scale", 1e9, ["bilhao"], { order: 3, plural: false });
define("scale", 1e9, ["bilhoes"], { order: 3, plural: true });
define("scale", 1e12, ["trilhao"], { order: 4, plural: false });
define("scale", 1e12, ["trilhoes"], { order: 4, plural: true });

define("decimal", 0, ["virgula"], { sep: "," });
define("decimal", 0, ["ponto"], { sep: "." });
define("conj", 0, ["e"]);
define("por", 0, ["por"]);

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

// True when word at idx is separated from the previous word only by spaces.
function adjacent(words, idx) {
  return idx > 0 && idx < words.length && /^\s+$/.test(words[idx].gap);
}

function isKind(words, idx, kind) {
  return idx >= 0 && idx < words.length && adjacent(words, idx) && words[idx].info?.kind === kind;
}

function parseTensOrUnitRest(words, idx) {
  const info = words[idx]?.info;
  if (!info) return null;
  if (info.kind === "unit") return info.value > 0 ? { value: info.value, next: idx + 1 } : null;
  if (info.kind === "teen") return { value: info.value, next: idx + 1 };
  if (info.kind === "tens") {
    let value = info.value;
    let next = idx + 1;
    const unit = isKind(words, next, "conj") && adjacent(words, next + 1) ? words[next + 1]?.info : null;
    if (unit?.kind === "unit" && unit.value > 0) {
      value += unit.value;
      next += 2;
    }
    return { value, next };
  }
  return null;
}

// 1..999 (no "zero", no scales).
function parseSmall(words, idx) {
  const info = words[idx]?.info;
  if (!info) return null;
  if (info.kind === "unit" || info.kind === "teen") {
    return info.value > 0 ? { value: info.value, next: idx + 1 } : null;
  }
  if (info.kind === "tens") return parseTensOrUnitRest(words, idx);
  if (info.kind === "hundred") {
    const restIdx = idx + 1;
    if (isKind(words, restIdx, "conj") && adjacent(words, restIdx + 1)) {
      const rest = parseTensOrUnitRest(words, restIdx + 1);
      if (rest) return { value: info.value + rest.value, next: rest.next };
    }
    // "cento" only exists in compounds ("cento e cinco"); bare "cento" is not a number.
    if (info.mode === "cento") return null;
    return { value: info.value, next: idx + 1 };
  }
  return null;
}

function canStartPart(words, idx, lastOrder) {
  if (idx < 0 || idx >= words.length || !adjacent(words, idx)) return false;
  const info = words[idx].info;
  if (!info) return false;
  if (info.kind === "scale") return !info.plural && info.order < lastOrder;
  return parseSmall(words, idx) !== null;
}

// Cardinal 1..999... (also 0 via "zero"). Greedy; stops at the first token that
// cannot continue the phrase (including an "e" that is not a number connector).
function parseCardinal(words, idx0) {
  const first = words[idx0]?.info;
  if (!first) return null;
  if (first.kind === "unit" && first.value === 0) return { value: 0, next: idx0 + 1 };

  let idx = idx0;
  let total = 0;
  let lastOrder = Infinity;
  let progressed = false;

  while (idx < words.length) {
    let current = null;
    const small = parseSmall(words, idx);
    if (small) {
      current = small.value;
      idx = small.next;
    } else {
      // Implicit 1 before a singular scale ("mil", "milhão").
      const info = words[idx]?.info;
      if (info?.kind === "scale" && !info.plural && info.order < lastOrder) current = 1;
    }
    if (current === null) break;

    const scale = idx === idx0 || adjacent(words, idx) ? words[idx].info : null;
    if (scale?.kind === "scale" && scale.order < lastOrder) {
      total += current * scale.value;
      lastOrder = scale.order;
      idx += 1;
      progressed = true;
      if (isKind(words, idx, "conj") && canStartPart(words, idx + 1, lastOrder)) idx += 1;
      if (!canStartPart(words, idx, lastOrder)) break;
      continue;
    }
    total += current;
    progressed = true;
    break;
  }

  return progressed ? { value: total, next: idx } : null;
}

// Digits after "vírgula"/"ponto": digit words concatenate ("zero cinco" -> "05"),
// otherwise a cardinal value ("catorze" -> "14", "vinte e cinco" -> "25").
function parseFraction(words, idx) {
  if (idx >= words.length || !adjacent(words, idx)) return null;
  let j = idx;
  let digits = "";
  while (j < words.length && adjacent(words, j)) {
    const info = words[j].info;
    if (info?.kind !== "unit" || info.value > 9) break;
    digits += String(info.value);
    j += 1;
  }
  if (digits) return { digits, next: j };
  const card = parseCardinal(words, idx);
  if (card && card.value > 0) return { digits: String(card.value), next: card.next };
  return null;
}

function parseExpression(words, idx) {
  const card = parseCardinal(words, idx);
  if (!card) return null;
  let { value, next } = card;
  let sep = null;
  let frac = null;
  const decimal = adjacent(words, next) ? words[next].info : null;
  if (decimal?.kind === "decimal") {
    const parsed = parseFraction(words, next + 1);
    if (parsed) {
      sep = decimal.sep;
      frac = parsed.digits;
      next = parsed.next;
    }
  }
  return { value, next, sep, frac };
}

function formatGrouped(value) {
  const digits = String(value);
  if (value < 10000) return digits;
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ".";
    out += digits[i];
  }
  return out;
}

function formatValue(expr) {
  const whole = formatGrouped(expr.value);
  return expr.sep ? `${whole}${expr.sep}${expr.frac}` : whole;
}

function oneIsNumeric(words, idx) {
  if (adjacent(words, idx) && ONE_PREFIXES.has(words[idx - 1].folded)) return true;
  if (adjacent(words, idx + 1) && QUANTITY_NOUNS.has(words[idx + 1]?.folded)) return true;
  return false;
}

function pronounContext(words, idx) {
  return adjacent(words, idx) && TWO_PRONOUNS.has(words[idx - 1].folded);
}

// Convert spelled-out PT-BR cardinal numbers in `text` to digits.
export function normalizeNumbers(text) {
  if (!text) return text;
  const words = tokenize(text);
  let out = "";
  let last = 0;
  let i = 0;

  while (i < words.length) {
    const expr = parseExpression(words, i);
    if (!expr) {
      i += 1;
      continue;
    }

    let next = expr.next;
    let percent = false;
    if (isKind(words, next, "por") && words[next + 1]?.folded === "cento" && adjacent(words, next + 1)) {
      percent = true;
      next += 2;
    }

    const single = expr.next === i + 1 && !expr.sep;
    if (single && !percent) {
      if ((words[i].folded === "um" || words[i].folded === "uma") && !oneIsNumeric(words, i)) {
        i += 1;
        continue;
      }
      if ((words[i].folded === "dois" || words[i].folded === "duas") && pronounContext(words, i)) {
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

  // ASR sometimes emits digits already ("5 por cento"); finish those too.
  return out.replace(/(\d+(?:[.,]\d+)*)\s+por\s+cento\b/gi, "$1%");
}
