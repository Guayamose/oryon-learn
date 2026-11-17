import { reviewedQuizOrders } from './quizReviewedSafe.ts';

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
const domainNoun = '(?:capa|capas|fila|filas|columna|columnas|eje|ejes|fase|fases|etapa|etapas|[eé]poca|[eé]pocas|derivada|derivadas|transici[oó]n|transiciones|actualizaci[oó]n|cuantizaci[oó]n|llamada|llamadas|vuelta|vueltas|ronda|rondas|valor|valores|observaci[oó]n|observaciones|tratamiento|an[aá]lisis|ca[ií]da|investigaci[oó]n|comprobaci[oó]n|explicaci[oó]n)';
const bareOrdinal = new RegExp(`\\b(?:la|las|el|los)\\s+(?:primer[ao]s?|segund[ao]s?|tercer[ao]s?|cuart[ao]s?|quint[ao]s?|sext[ao]s?|s[eé]ptim[ao]s?|[uú]ltim[ao]s?)\\b(?!\\s+${domainNoun}\\b)`, 'iu');
const multipleOrdinals = /\b(?:la|el)\s+(?:primer[ao]|segund[ao]|tercer[ao]|cuart[ao])\s+(?:y|o)\s+(?:la|el)\s+(?:primer[ao]|segund[ao]|tercer[ao]|cuart[ao])\b/iu;

/** Una explicación que cita la posición de otra respuesta requiere conservar el orden original. */
export function referencesOptionPosition(text: string): boolean {
  return ordinalBeforeChoice.test(text) || ordinalAfterChoice.test(text) || letterAfterChoice.test(text) || numberedChoices.test(text) || numberAfterChoice.test(text) || bareOrdinal.test(text);
}

export function quizNeedsFixedOrder(question: string, options: readonly string[], details: readonly string[]): boolean {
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
function isAggregateOption(text: string): boolean {
  const normalized = text.trim().replace(/[.!]+$/u, '').toLocaleLowerCase('es');
  const standalone = /^(?:ningun[ao]s?|tod[ao]s?|amb[ao]s)(?:\s+(?:de\s+)?(?:las?|los)\s+(?:anteriores|opciones(?:\s+anteriores)?|respuestas(?:\s+anteriores)?|afirmaciones(?:\s+anteriores)?))?(?:\s+(?:es|son)\s+correct[ao]s?)?$/u;
  const refersToPrevious = /^(?:(?:ningun[ao]s?|tod[ao]s?|amb[ao]s)\s+(?:de\s+)?(?:las?|los)\s+(?:(?:opciones|respuestas|alternativas|afirmaciones)\s+)?(?:anteriores|previas)|(?:las?|los)\s+(?:dos|tres)\s+anteriores)\b/u;
  return standalone.test(normalized) || refersToPrevious.test(normalized);
}

export function quizOptionOrder(id: string, question: string, options: readonly string[], details: readonly string[] = []): number[] {
  const order = options.map((_, i) => i);
  if (quizNeedsFixedOrder(question, options, details) && !quizOrderIsReviewed(id, question, options, details)) return order;

  const aggregateStart = options.findIndex(isAggregateOption);
  if (aggregateStart >= 0 && options.slice(aggregateStart).some((text) => !isAggregateOption(text))) return order;
  const movableLength = aggregateStart < 0 ? options.length : aggregateStart;
  const random = generator(seedFrom(`${id}\u0000${question}`));
  for (let i = movableLength - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
