// Copia del TRAIN de la celda actual de m17-l01, no una estimación del corpus completo.
export const TRAIN = 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme';
export const DEFAULT_TEXT = 'Hechas, pues, estas prevenciones, no quiso aguardar más tiempo';
const BOS = '<bos>', EOS = '<eos>', UNK = '<unk>';

export type Unit = 'word' | 'character';
export type Event = { original:string; token:string; previous:string; count:number; contextCount:number; probability:number; bits:number; unknown:boolean };
export type Analysis = { normalized:string; characterCount:number; vocabularySize:number; events:Event[]; totalBits:number; bitsPerToken:number; bpc:number|null; unknownCount:number };

// Equivale a la expresión de la celda para letras y categorías Unicode numéricas:
// se eliminan dígitos decimales, guion bajo y espacios; los signos son tokens.
export function normalize(text:string):string { return text.normalize('NFC').toLowerCase(); }
export function tokenize(text:string, unit:Unit):string[] {
  const normalized = normalize(text);
  if (unit === 'character') return Array.from(normalized);
  return normalized.match(/[\p{L}\p{Nl}\p{No}]+(?:['’][\p{L}\p{Nl}\p{No}]+)*|[^\p{L}\p{N}_\p{White_Space}\u001c-\u001f]/gu) ?? [];
}

export function analyze(text:string, unit:Unit):Analysis {
  const training = tokenize(TRAIN, unit);
  const vocabulary = new Set(training);
  const outputSize = vocabulary.size + 2; // UNK y EOS son salidas; BOS y PAD no lo son.
  const counts = new Map<string,Map<string,number>>();
  let context = BOS;
  for (const next of [...training, EOS]) {
    const row = counts.get(context) ?? new Map<string,number>();
    row.set(next, (row.get(next) ?? 0) + 1);
    counts.set(context, row);
    context = next;
  }
  const input = tokenize(text, unit);
  let previous = BOS, unknownCount = 0;
  const events:Event[] = [];
  for (const original of [...input, EOS]) {
    const unknown = original !== EOS && !vocabulary.has(original);
    const token = unknown ? UNK : original;
    if (unknown) unknownCount++;
    const row = counts.get(previous);
    const count = row?.get(token) ?? 0;
    const contextCount = row ? Array.from(row.values()).reduce((a,b)=>a+b,0) : 0;
    const probability = (count + 1) / (contextCount + outputSize);
    events.push({original, token, previous, count, contextCount, probability, bits:-Math.log2(probability), unknown});
    previous = token;
  }
  const totalBits = events.reduce((sum,event)=>sum+event.bits,0);
  const normalized = normalize(text), characterCount = Array.from(normalized).length;
  return {normalized,characterCount,vocabularySize:outputSize,events,totalBits,bitsPerToken:totalBits/events.length,
          bpc:unit==='character' && unknownCount===0 && characterCount>0 ? totalBits/characterCount : null,unknownCount};
}
