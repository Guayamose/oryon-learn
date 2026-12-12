import { useMemo, useState, type KeyboardEvent } from 'react';
import { Widget, Select, Button, Readout, Callout, RichText, Legend, useNarrow } from '@/widgets/kit';
import { CORPUS_ES, PHRASES } from './corpus';
import { ALPHABET, A_SIZE, WittenBell, normalizeEs, guessOrder, shannonBounds, num, r2, log2 } from './lib';

/*
  Interactivo 1 de m07-l08: el juego de adivinación de Shannon (1951).
  Pregunta: ¿cuánta información aporta cada letra de una frase si quien la lee ya conoce todo lo anterior?
  El lector adivina la frase letra a letra (27 letras y el espacio); se registra cuántos intentos necesita en cada
  posición. Un modelo de contexto de orden 3 entrenado con unos 5 KB de español juega en paralelo: su número de
  intentos es el puesto de la letra correcta en su distribución. Con la distribución de intentos se calculan las
  cotas de Shannon, y para el modelo también su log-pérdida real, −log₂ q por letra.
*/

const K = 3;
const MAXB = 9; // barras del histograma: 1..8 y «9 o más»
let MODEL: WittenBell | null = null;
function model(): WittenBell {
  if (!MODEL) {
    MODEL = new WittenBell(K, ALPHABET);
    MODEL.train(normalizeEs(CORPUS_ES));
  }
  return MODEL;
}

function keyToSymbol(k: string): string | null {
  if (k === ' ' || k === 'Spacebar') return ' ';
  if (k.length !== 1) return null;
  const n = k.toLowerCase() === 'ñ' ? 'ñ' : k.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return ALPHABET.includes(n) ? n : null;
}

const histo = (ranks: number[]) => {
  const h = new Array(MAXB).fill(0);
  for (const r of ranks) h[Math.min(MAXB, r) - 1]++;
  return h;
};

export default function ShannonGame({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [pid, setPid] = useState(PHRASES[1].id);
  const [pos, setPos] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  // intentos humanos por posición: número ≥ 1, o 0 si la letra se reveló sin adivinarla
  const [tries, setTries] = useState<number[]>([]);

  const phrase = useMemo(() => normalizeEs(PHRASES.find((p) => p.id === pid)!.text), [pid]);
  const mstats = useMemo(() => {
    const M = model();
    const rank: number[] = [];
    const bits: number[] = [];
    for (let i = 0; i < phrase.length; i++) {
      const p = M.dist(phrase.slice(0, i));
      const c = ALPHABET.indexOf(phrase[i]);
      rank.push(guessOrder(p).indexOf(c) + 1);
      bits.push(-log2(p[c]));
    }
    return { rank, bits };
  }, [phrase]);

  const done = pos >= phrase.length;
  const start = (id: string) => {
    setPid(id);
    setPos(0);
    setWrong([]);
    setTries([]);
  };

  const guess = (s: string) => {
    if (done || wrong.includes(s)) return;
    if (s === phrase[pos]) {
      setTries((t) => [...t, wrong.length + 1]);
      setWrong([]);
      setPos(pos + 1);
    } else setWrong((w) => [...w, s]);
  };
  const reveal = () => {
    if (done) return;
    setTries((t) => [...t, 0]);
    setWrong([]);
    setPos(pos + 1);
  };
  const revealAll = () => {
    setTries((t) => [...t, ...new Array(phrase.length - pos).fill(0)]);
    setWrong([]);
    setPos(phrase.length);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const s = keyToSymbol(e.key);
    if (s) {
      e.preventDefault();
      guess(s);
    }
  };

  // posiciones que el lector ha adivinado (no reveladas): ahí se comparan lector y modelo
  const played = tries.map((t, i) => (t > 0 ? i : -1)).filter((i) => i >= 0);
  const humanRanks = played.map((i) => tries[i]);
  const cmpIdx = played.length ? played : mstats.rank.map((_, i) => i);
  const modelRanks = cmpIdx.map((i) => mstats.rank[i]);
  // las cotas se calculan con la distribución completa de intentos (sin agrupar en «9 o más»)
  const fullCounts = (ranks: number[]) => {
    const c = new Array(A_SIZE).fill(0);
    for (const r of ranks) c[r - 1]++;
    return c;
  };
  const hB = shannonBounds(fullCounts(humanRanks));
  const mB = shannonBounds(fullCounts(modelRanks));
  const mBits = cmpIdx.reduce((s, i) => s + mstats.bits[i], 0) / cmpIdx.length;
  const hH = histo(humanRanks);
  const mH = histo(modelRanks);
  const scope = played.length ? (en ? `${played.length} letters played` : `${played.length} letras jugadas`) : (en ? 'whole phrase' : 'toda la frase');

  /* palabras para el renglón de la frase (se parte por espacios) */
  const words: number[][] = [];
  {
    let cur: number[] = [];
    for (let i = 0; i < phrase.length; i++) {
      cur.push(i);
      if (phrase[i] === ' ') {
        words.push(cur);
        cur = [];
      }
    }
    if (cur.length) words.push(cur);
  }
  const cellW = narrow ? 17 : 20;

  /* histograma */
  const HW = narrow ? 320 : 420;
  const HH = 150;
  const hm = { l: 30, r: 6, t: 8, b: 26 };
  const bw = (HW - hm.l - hm.r) / MAXB;
  const fmax = Math.max(0.2, ...hH.map((v) => v / Math.max(1, humanRanks.length)), ...mH.map((v) => v / modelRanks.length));
  const hy = (f: number) => r2(hm.t + (HH - hm.t - hm.b) * (1 - f / fmax));

  return (
    <Widget locale={locale}
      onReset={() => start(PHRASES[1].id)}
      hint={en ? 'Select the phrase and type on the keyboard, or use the buttons. Each mistake counts as another attempt; the Spanish phrase has no accents or punctuation.' : 'Pulsa en la frase y escribe con el teclado, o usa los botones. Cada fallo cuenta un intento más; la frase no tiene tildes ni signos.'}
      controls={
        <>
          <Select label={en ? 'Phrase' : 'Frase'} value={pid} options={PHRASES.map((p, i) => ({ value: p.id, label: en ? ['An everyday sentence', 'A proverb', 'A famous opening', 'A technical sentence', 'An announcement'][i] : p.label }))} onChange={start} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={reveal} disabled={done}>
              {en ? 'Reveal letter' : 'Revelar letra'}
            </Button>
            <Button onClick={revealAll} disabled={done}>
              {en ? 'Reveal the rest' : 'Revelar el resto'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Your attempt statistics (bits per letter)' : 'Tus estadísticas de intentos (bits por letra)'} value={humanRanks.length ? `${num(hB.lower, 2)} ${en ? 'to' : 'a'} ${num(hB.upper, 2)}` : (en ? 'no data' : 'sin datos')} color="var(--viz-1)" emphasis={humanRanks.length > 0} />
          <Readout label={`${en ? 'Model attempt statistics' : 'Estadísticas del modelo'} (${scope})`} value={`${num(mB.lower, 2)} ${en ? 'to' : 'a'} ${num(mB.upper, 2)}`} color="var(--viz-8)" />
          <Readout label={en ? 'Model mean −log₂ q' : 'Modelo, −log₂ q medio'} value={num(mBits, 2)} color="var(--viz-8)" />
          <Readout label={en ? 'Without model: log₂ 28' : 'Sin modelo: log₂ 28'} value={num(log2(A_SIZE), 2)} />
          {done && humanRanks.length >= 10 && (
            <Callout tone="info">
              <RichText
                text={
                  en ? 'These statistics describe this phrase only; their comparison does not establish which predictor is better in general.' : 'Estas estadísticas describen solo esta frase; compararlas no demuestra qué predictor es mejor en general.'
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ width: '100%', minWidth: 0 }}>
        <p>{en ? 'The two values summarize the observed attempt ranks. The lower expression is a source-entropy bound only under the source’s ideal guessing order; even the model’s own order need not be ideal for that source. One phrase supplies estimates, not population guarantees.' : 'Los dos valores resumen los rangos de intento observados. La expresión inferior solo acota la entropía de la fuente si se usa su orden ideal de predicción; el orden del modelo no tiene por qué ser el ideal de esa fuente. Una frase aporta estimaciones, no garantías poblacionales.'}</p>
        <div
          tabIndex={0}
          onKeyDown={onKey}
          role="application"
          aria-label={en ? 'Phrase to guess: type the next letter' : 'Frase por adivinar: escribe la siguiente letra'}
          style={{ outline: 'none', padding: '0.5rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface)' }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', rowGap: 6 }}>
            <div style={{ display: 'grid', gridTemplateRows: 'repeat(3, auto)', marginRight: 6, font: '500 0.66rem/1 var(--font-sans)', color: 'var(--ink-3)', alignContent: 'start' }}>
              <span style={{ height: 26 }} />
              <span style={{ height: 15, color: 'var(--viz-1)' }}>{en ? 'you' : 'tú'}</span>
              <span style={{ height: 15, color: 'var(--viz-8)' }}>{en ? 'model' : 'modelo'}</span>
            </div>
            {words.map((w, wi) => (
              <div key={wi} style={{ display: 'flex' }}>
                {w.map((i) => {
                  const shown = i < pos;
                  const cur = i === pos;
                  const t = tries[i];
                  return (
                    <div key={i} style={{ width: cellW, display: 'grid', gridTemplateRows: '26px 15px 15px', justifyItems: 'center', alignItems: 'center' }}>
                      <span
                        style={{
                          font: `600 ${narrow ? 1 : 1.1}rem var(--font-mono)`,
                          color: shown ? (t === 0 ? 'var(--ink-3)' : 'var(--ink)') : 'var(--ink-3)',
                          borderBottom: cur ? '2px solid var(--accent)' : '2px solid transparent',
                          width: cellW - 3,
                          textAlign: 'center',
                          background: cur ? 'var(--accent-softer)' : 'transparent',
                        }}
                      >
                        {shown ? (phrase[i] === ' ' ? '␣' : phrase[i]) : cur ? '?' : '·'}
                      </span>
                      <span style={{ font: '600 0.68rem var(--font-mono)', color: 'var(--viz-1)' }}>{shown ? (t === 0 ? '·' : t) : ''}</span>
                      <span style={{ font: '600 0.68rem var(--font-mono)', color: 'var(--viz-8)' }}>{shown ? mstats.rank[i] : ''}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${narrow ? 7 : 10}, minmax(0, 1fr))`, gap: 4, marginTop: 8 }} aria-label={en ? 'Keyboard' : 'Teclado'}>
          {ALPHABET.split('').map((s) => {
            const bad = wrong.includes(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => guess(s)}
                disabled={done || bad}
                aria-label={s === ' ' ? (en ? 'space' : 'espacio') : s}
                style={{
                  minWidth: 0,
                  height: 32,
                  borderRadius: 6,
                  border: '1px solid var(--line)',
                  background: bad ? 'color-mix(in srgb, var(--viz-8) 18%, var(--surface))' : 'var(--surface-2)',
                  color: bad ? 'var(--ink-3)' : 'var(--ink)',
                  textDecoration: bad ? 'line-through' : 'none',
                  font: '600 0.9rem var(--font-mono)',
                  cursor: done || bad ? 'default' : 'pointer',
                  gridColumn: s === ' ' ? 'span 2' : undefined,
                }}
              >
                {s === ' ' ? '␣' : s}
              </button>
            );
          })}
        </div>
        <div style={{ font: '400 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginTop: 6, minHeight: '1.2em' }}>
          {done ? (en ? 'Phrase complete.' : 'Frase completa.') : wrong.length ? (en ? `Attempts on this letter: ${wrong.length + 1}. Misses: ${wrong.map((w) => (w === ' ' ? '␣' : w)).join(' ')}` : `Intentos en esta letra: ${wrong.length + 1}. Fallos: ${wrong.map((w) => (w === ' ' ? '␣' : w)).join(' ')}`) : (en ? `Letter ${pos + 1} of ${phrase.length}.` : `Letra ${pos + 1} de ${phrase.length}.`)}
        </div>

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.2rem 0.1rem' }}>
          {en ? 'Frequency of success on attempt i' : 'Frecuencia de acertar en el intento i'}
        </div>
        <svg width={HW} height={HH} viewBox={`0 0 ${HW} ${HH}`} role="img" aria-label={en ? 'Histogram of attempt counts' : 'Histograma del número de intentos'} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
          {[0, 0.25, 0.5, 0.75, 1].filter((f) => f <= fmax + 1e-9).map((f) => (
            <g key={f}>
              <line x1={hm.l} x2={HW - hm.r} y1={hy(f)} y2={hy(f)} stroke="var(--viz-grid)" />
              <text x={hm.l - 4} y={hy(f)} textAnchor="end" dominantBaseline="middle" style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {f.toFixed(2)}
              </text>
            </g>
          ))}
          {hH.map((v, i) => {
            const x = hm.l + i * bw;
            const fh = humanRanks.length ? v / humanRanks.length : 0;
            const fm = mH[i] / modelRanks.length;
            return (
              <g key={i}>
                <rect x={r2(x + bw * 0.12)} y={hy(fh)} width={r2(bw * 0.36)} height={r2(hy(0) - hy(fh))} fill="var(--viz-1)" rx={2} />
                <rect x={r2(x + bw * 0.52)} y={hy(fm)} width={r2(bw * 0.36)} height={r2(hy(0) - hy(fm))} fill="var(--viz-8)" rx={2} opacity={0.85} />
                <text x={r2(x + bw / 2)} y={HH - 10} textAnchor="middle" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                  {i === MAXB - 1 ? '9+' : i + 1}
                </text>
              </g>
            );
          })}
          <line x1={hm.l} x2={HW - hm.r} y1={hy(0)} y2={hy(0)} stroke="var(--viz-axis)" strokeWidth={1.25} />
        </svg>
        <Legend
          items={[
            { label: en ? `left: you (${humanRanks.length} letters)` : `izquierda: tú (${humanRanks.length} letras)`, color: 'var(--viz-1)', kind: 'area' },
            { label: en ? `right: order-${K} context model (${scope})` : `derecha: modelo de contexto de orden ${K} (${scope})`, color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
