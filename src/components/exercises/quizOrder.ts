import { reviewedQuizOrders } from './quizReviewedSafe.ts';
import type { Locale } from '@/lib/i18n';

/** Permutación reproducible, igual durante el renderizado y la hidratación. */
function seedFrom(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const ordinal = '(?:primera|segunda|tercera|cuarta|quinta|sexta|s[eé]ptima|[uú]ltima)';
const choice = '(?:opci[oó]n|opciones|alternativa|alternativas|respuesta|respuestas|afirmaci[oó]n|afirmaciones)';
const ordinalBeforeChoice = new RegExp(`(?:^|\\s)${ordinal}\\s+${choice}\\b`, 'iu');
const ordinalAfterChoice = new RegExp(`\\b${choice}\\s+${ordinal}\\b`, 'iu');
const letterAfterChoice = /(?:[Oo]pci[oó]n|[Oo]pciones|[Aa]lternativas?|[Rr]espuestas?|[Aa]firmaci[oó]n|[Aa]firmaciones)\s+[«"“'(]?[A-Hb-h](?=$|[»"”')\s:,.!?])/u;
const numberedChoices = /\b(?:las?|los?)\s+\d+\s+(?:y|o)\s+(?:las?|los?)\s+\d+\b/iu;
const numberAfterChoice = new RegExp(`\\b${choice}\\s+(?:n[uú]mero\\s*)?\\d+\\b`, 'iu');
const domainNoun = '(?:capa|capas|fila|filas|columna|columnas|eje|ejes|fase|fases|etapa|etapas|[eé]poca|[eé]pocas|derivada|derivadas|transici[oó]n|transiciones|actualizaci[oó]n|cuantizaci[oó]n|llamada|llamadas|vuelta|vueltas|ronda|rondas|valor|valores|observaci[oó]n|observaciones|tratamiento|an[aá]lisis|ca[ií]da|investigaci[oó]n|comprobaci[oó]n|explicaci[oó]n|celdas?|escrituras?|[ií]ndices?|desigualdad|desigualdades|igualdad|igualdades|partes?|f[oó]rmulas?|equivalencias?|literal|literales|ecuaci[oó]n|ecuaciones|condici[oó]n|condiciones|componentes?|t[eé]rminos?|coordenadas?|pasos?|casos?|iteraci[oó]n|iteraciones|d[ií]gitos?|pares?|elementos?|nodos?|vez|veces|momentos?|argumentos?|muestras?|palabras?|l[ií]neas?|mitad|jugador|movimientos?|niveles?|posici[oó]n|posiciones|bloques?|aristas?|puntos?|d[ií]as?|periodos?|factor|factores|sumandos?|integral|integrales|cotas?|hip[oó]tesis|matriz|matrices|vectores?|estados?|acciones?|consultas?|claves?|cabezas?)';
const bareOrdinal = new RegExp(`\\b(?:la|las|el|los)\\s+(?:primer[ao]s?|segund[ao]s?|tercer[ao]s?|cuart[ao]s?|quint[ao]s?|sext[ao]s?|s[eé]ptim[ao]s?|[uú]ltim[ao]s?)\\b(?!\\s+${domainNoun}\\b)`, 'iu');
const multipleOrdinals = /\b(?:la|el)\s+(?:primer[ao]|segund[ao]|tercer[ao]|cuart[ao])\s+(?:y|o)\s+(?:la|el)\s+(?:primer[ao]|segund[ao]|tercer[ao]|cuart[ao])\b/iu;

// Los mismos casos en la edición inglesa
const ordinalEn = '(?:first|second|third|fourth|fifth|sixth|seventh|last)';
const choiceEn = '(?:option|options|choice|choices|alternative|alternatives|answer|answers|statement|statements)';
const ordinalBeforeChoiceEn = new RegExp(`(?:^|\\s)${ordinalEn}\\s+${choiceEn}\\b`, 'iu');
const ordinalAfterChoiceEn = new RegExp(`\\b${choiceEn}\\s+${ordinalEn}\\b`, 'iu');
const letterAfterChoiceEn = /(?:[Oo]ptions?|[Cc]hoices?|[Aa]lternatives?|[Aa]nswers?|[Ss]tatements?)\s+[«"“'(]?[A-Hb-h](?=$|[»"”')\s:,.!?])/u;
const numberedChoicesEn = /\b(?:options?|choices?|answers?|statements?)\s+\d+(?:\s*,\s*\d+)*\s+(?:and|or)\s+\d+\b/iu;
const numberAfterChoiceEn = new RegExp(`\\b${choiceEn}\\s+(?:number\\s*|no\\.\\s*|#)?\\d+\\b`, 'iu');
const domainNounEn = '(?:step|steps|term|terms|case|cases|time|times|iteration|iterations|layer|layers|row|rows|column|columns|axis|axes|phase|phases|stage|stages|epoch|epochs|derivative|derivatives|transition|transitions|update|updates|call|calls|round|rounds|value|values|observation|observations|order|moment|moments|component|components|eigenvalue|eigenvalues|coordinate|coordinates|entry|entries|element|elements|argument|arguments|sample|samples|token|tokens|word|words|line|lines|part|parts|half|player|move|moves|pass|level|levels|equation|inequality|condition|conditions|time\\s+step|position|positions|index|block|blocks|node|nodes|edge|edges|point|points|trial|trials|draw|draws|day|days|year|years|period|periods|cell|cells|write|writes|digit|digits|inequality|inequalities|equality|equalities|formula|formulas|equivalence|equivalences|pair|pairs|literal|literals|identity|identities|bound|bounds|hypothesis|sum|sums|summand|summands|product|products|factor|factors|integral|integrals|limit|limits|vector|vectors|matrix|matrices|state|states|action|actions|query|queries|key|keys|head|heads|index|indices)';
const bareOrdinalEn = new RegExp(`\\bthe\\s+${ordinalEn}(?:\\s+one)?\\b(?!\\s+${domainNounEn}\\b)`, 'iu');
const multipleOrdinalsEn = /\bthe\s+(?:first|second|third|fourth)\s+(?:and|or)\s+(?:the\s+)?(?:first|second|third|fourth)\b/iu;
/** Una opción que solo combina otras por su letra («A y B», «Both A and C») depende del orden. */
const letterPairOption = /^\s*(?:(?:ambas|ambos|both)\s+)?[A-H]\s+(?:y|o|and|or)\s+[A-H]\s*[.!]?\s*$/u;

/** Una explicación que cita la posición de otra respuesta requiere conservar el orden original. */
export function referencesOptionPosition(text: string, locale: Locale = 'es'): boolean {
  if (locale === 'en') return ordinalBeforeChoiceEn.test(text) || ordinalAfterChoiceEn.test(text) || letterAfterChoiceEn.test(text) || numberedChoicesEn.test(text) || numberAfterChoiceEn.test(text) || bareOrdinalEn.test(text);
  return ordinalBeforeChoice.test(text) || ordinalAfterChoice.test(text) || letterAfterChoice.test(text) || numberedChoices.test(text) || numberAfterChoice.test(text) || bareOrdinal.test(text);
}

export function quizNeedsFixedOrder(question: string, options: readonly string[], details: readonly string[], locale: Locale = 'es'): boolean {
  if (options.some((text) => letterPairOption.test(text))) return true;
  if (locale === 'en') {
    const explicitEn = (text: string) => ordinalBeforeChoiceEn.test(text) || ordinalAfterChoiceEn.test(text) || letterAfterChoiceEn.test(text) || numberedChoicesEn.test(text) || numberAfterChoiceEn.test(text) || multipleOrdinalsEn.test(text);
    return [question, ...options, ...details].some(explicitEn) || details.some((text) => bareOrdinalEn.test(text));
  }
  const explicit = (text: string) => ordinalBeforeChoice.test(text) || ordinalAfterChoice.test(text) || letterAfterChoice.test(text) || numberedChoices.test(text) || numberAfterChoice.test(text) || multipleOrdinals.test(text);
  return [question, ...options, ...details].some(explicit) || details.some((text) => bareOrdinal.test(text));
}

/** La excepción revisada caduca si cambia cualquier texto que podría referirse a una opción. */
export function quizReviewKey(id: string, question: string, options: readonly string[], details: readonly string[]): string {
  const content = JSON.stringify([question, options, details]);
  return `${id}:${seedFrom(content)}:${seedFrom(`quiz:${content}`)}`;
}

export function quizOrderIsReviewed(id: string, question: string, options: readonly string[], details: readonly string[]): boolean {
  return reviewedQuizOrders.has(quizReviewKey(id, question, options, details));
}

/** Estas respuestas se mantienen al final para conservar el significado de «anteriores». */
function isAggregateOption(text: string, locale: Locale = 'es'): boolean {
  if (locale === 'en') {
    const normalizedEn = text.trim().replace(/[.!]+$/u, '').toLocaleLowerCase('en');
    const standaloneEn = /^(?:none|all|both|neither)(?:\s+of\s+(?:the\s+)?(?:above|these|them|previous|(?:above\s+|previous\s+)?(?:options|answers|statements|choices)(?:\s+above)?))?(?:\s+(?:is|are)\s+(?:correct|true))?$/u;
    const refersToPreviousEn = /^(?:(?:none|all|both|neither)\s+of\s+the\s+(?:above|previous)|the\s+(?:two|three)\s+(?:above|previous))\b/u;
    return standaloneEn.test(normalizedEn) || refersToPreviousEn.test(normalizedEn);
  }
  const normalized = text.trim().replace(/[.!]+$/u, '').toLocaleLowerCase('es');
  const standalone = /^(?:ningun[ao]s?|tod[ao]s?|amb[ao]s)(?:\s+(?:de\s+)?(?:las?|los)\s+(?:anteriores|opciones(?:\s+anteriores)?|respuestas(?:\s+anteriores)?|afirmaciones(?:\s+anteriores)?))?(?:\s+(?:es|son)\s+correct[ao]s?)?$/u;
  const refersToPrevious = /^(?:(?:ningun[ao]s?|tod[ao]s?|amb[ao]s)\s+(?:de\s+)?(?:las?|los)\s+(?:(?:opciones|respuestas|alternativas|afirmaciones)\s+)?(?:anteriores|previas)|(?:las?|los)\s+(?:dos|tres)\s+anteriores)\b/u;
  return standalone.test(normalized) || refersToPrevious.test(normalized);
}

export function quizOptionOrder(id: string, question: string, options: readonly string[], details: readonly string[] = [], locale: Locale = 'es'): number[] {
  const order = options.map((_, i) => i);
  if (quizNeedsFixedOrder(question, options, details, locale) && !quizOrderIsReviewed(id, question, options, details)) return order;

  const aggregate = (text: string) => isAggregateOption(text, locale);
  const aggregateStart = options.findIndex(aggregate);
  if (aggregateStart >= 0 && options.slice(aggregateStart).some((text) => !aggregate(text))) return order;
  const movableLength = aggregateStart < 0 ? options.length : aggregateStart;
  const random = generator(seedFrom(`${id}\u0000${question}`));
  for (let i = movableLength - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
