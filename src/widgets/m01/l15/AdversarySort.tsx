import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Readout, Segmented, Button, Callout, RichText, useWidth, useNarrow, rng, r2 } from '@/widgets/kit';
import { MATH_FONT } from './lib';

/*
  Interactivo 5 de m01-l15: ordenar contra un adversario.
  Pregunta: ¿por qué ningún algoritmo de comparaciones puede bajar de ⌈log2 n!⌉ en el peor caso?
  El lector hace de algoritmo: elige qué par comparar. El adversario responde de modo que sigan siendo posibles el mayor
  número de órdenes; la rejilla de n! casillas se apaga en cada respuesta y, como mucho, se reduce a la mitad. La lectura
  ⌈log2 |S|⌉ es el número de comparaciones que aún hacen falta como mínimo. El diagrama del orden conocido (diagrama de
  Hasse de lo que ya se sabe) muestra qué comparaciones son inútiles. En modo «honesto» se responde según un orden
  oculto fijo y a veces se acaba antes: la cota es para el peor caso.
*/

type Mode = 'adv' | 'honest';
const NAMES = 'abcde';

function permutations(n: number): number[][] {
  // cada permutación p da la posición (rango) de cada elemento: p[x] < p[y] significa x < y
  const out: number[][] = [];
  const p = Array.from({ length: n }, (_, i) => i);
  const go = (k: number) => {
    if (k === n) {
      out.push([...p]);
      return;
    }
    for (let i = k; i < n; i++) {
      [p[k], p[i]] = [p[i], p[k]];
      go(k + 1);
      [p[k], p[i]] = [p[i], p[k]];
    }
  };
  go(0);
  return out.sort((a, b) => a.join('').localeCompare(b.join('')));
}

const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));

interface Cmp {
  x: number;
  y: number;
  /** true si la respuesta fue x < y */
  lt: boolean;
  before: number;
  after: number;
}

/** estado inicial: ya se ha comparado a con b y la rejilla está a la mitad */
const FIRST: Cmp[] = [{ x: 0, y: 1, lt: true, before: 24, after: 12 }];

export default function AdversarySort({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(4);
  const [mode, setMode] = useState<Mode>('adv');
  const [hist, setHist] = useState<Cmp[]>(FIRST);
  const [sel, setSel] = useState<number | null>(null);
  const [seed, setSeed] = useState(2);
  const [boxRef, W] = useWidth<HTMLDivElement>(520);
  const narrow = useNarrow();

  const all = useMemo(() => permutations(n), [n]);
  const hidden = useMemo(() => all[Math.floor(rng(seed * 31 + n).uniform() * all.length)], [all, seed, n]);
  const alive = useMemo(() => all.map((p) => hist.every((c) => (p[c.x] < p[c.y]) === c.lt)), [all, hist]);
  const S = alive.filter(Boolean).length;
  const bound = Math.ceil(Math.log2(fact(n)) - 1e-9);
  const still = Math.ceil(Math.log2(S) - 1e-9);
  const done = S === 1;

  // relación conocida: x < y en todos los órdenes compatibles
  const known = useMemo(() => {
    const K: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
    for (let x = 0; x < n; x++)
      for (let y = 0; y < n; y++) if (x !== y) K[x][y] = all.every((p, i) => !alive[i] || p[x] < p[y]);
    return K;
  }, [all, alive, n]);
  const cover = (x: number, y: number) => known[x][y] && !Array.from({ length: n }, (_, z) => z).some((z) => known[x][z] && known[z][y]);

  const compare = (x: number, y: number) => {
    const lt = all.filter((p, i) => alive[i] && p[x] < p[y]).length;
    const gt = S - lt;
    const ansLt = mode === 'adv' ? lt >= gt : hidden[x] < hidden[y];
    setHist([...hist, { x, y, lt: ansLt, before: S, after: ansLt ? lt : gt }]);
  };
  const clickEl = (v: number) => {
    if (done) return;
    if (sel === null) setSel(v);
    else if (sel === v) setSel(null);
    else {
      compare(sel, v);
      setSel(null);
    }
  };
  const restart = (nn = n, m = mode) => {
    setN(nn);
    setMode(m);
    setHist([]);
    setSel(null);
  };
  const reset = () => {
    restart(4, 'adv');
    setHist(FIRST);
    setSeed(2);
  };

  // capas del diagrama del orden conocido: longitud de la cadena más larga por debajo
  const layer = useMemo(() => {
    const L = Array(n).fill(0);
    for (let it = 0; it < n; it++) for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (known[x][y]) L[y] = Math.max(L[y], L[x] + 1);
    return L;
  }, [known, n]);
  const maxLayer = Math.max(...layer);
  const byLayer: number[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (let v = 0; v < n; v++) byLayer[layer[v]].push(v);
  const HH = narrow ? 170 : 190;
  const padX = 34;
  const pos = (v: number): [number, number] => {
    const l = layer[v];
    const col = byLayer[l];
    const k = col.indexOf(v);
    // sin ninguna relación conocida, todos en fila
    if (maxLayer === 0) return [r2(padX + ((W - 2 * padX) * v) / Math.max(1, n - 1)), r2(HH / 2)];
    const x = padX + ((W - 2 * padX) * l) / maxLayer;
    const y = HH / 2 + (k - (col.length - 1) / 2) * Math.min(52, (HH - 40) / Math.max(1, col.length - 1 || 1));
    return [r2(x), r2(y)];
  };

  const last = hist[hist.length - 1];
  const wasted = last && last.before === last.after;
  const cellSz = n === 5 ? (narrow ? 13 : 16) : narrow ? 22 : 26;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Select two elements to compare them. Try to sort them with few comparisons: the adversary always chooses the answer that leaves the most possible orders.' : 'Pulsa dos elementos para compararlos. Intenta ordenarlos con pocas comparaciones: el adversario siempre elige la respuesta que te deja más órdenes posibles.'}
      controls={
        <>
          <Segmented label={en ? 'Elements $n$' : 'Elementos $n$'} value={String(n)} onChange={(v) => restart(Number(v))} options={[3, 4, 5].map((k) => ({ value: String(k), label: String(k) }))} />
          <Segmented
            label={en ? 'Who answers' : 'Quién responde'}
            value={mode}
            onChange={(m) => restart(n, m)}
            options={[
              { value: 'adv', label: en ? 'Adversary' : 'Adversario' },
              { value: 'honest', label: en ? 'Fixed hidden order' : 'Orden oculto fijo' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setHist(hist.slice(0, -1))} disabled={!hist.length}>
              {en ? 'Undo' : 'Deshacer'}
            </Button>
            <Button
              onClick={() => {
                setSeed(seed + 1);
                restart();
              }}
            >
              {en ? 'Start again' : 'Empezar de nuevo'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'comparisons made' : 'comparaciones hechas'} value={String(hist.length)} />
          <Readout label={en ? 'compatible orders $\\abs{S}$' : 'órdenes compatibles $\\abs{S}$'} value={`${S} ${en ? 'of' : 'de'} ${fact(n)}`} />
          <Readout label={en ? 'still needed, $\\lceil \\log_2 \\abs{S} \\rceil$' : 'aún necesarias, $\\lceil \\log_2 \\abs{S} \\rceil$'} value={String(still)} />
          <Readout label={`${en ? 'bound' : 'cota'} $\\lceil \\log_2 ${n}! \\rceil$`} value={String(bound)} emphasis />
        </>
      }
    >
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
        <RichText text={en ? 'What you know: an arrow $x \\to y$ means $x < y$ (only those not implied by others).' : 'Lo que ya sabes: una flecha $x \\to y$ significa $x < y$ (solo las que no se deducen de otras).'} />
      </div>
      <div ref={boxRef} style={{ width: '100%' }}>
        <svg width={W} height={HH} role="img" aria-label={en ? 'Diagram of the known order among elements' : 'Diagrama del orden conocido entre los elementos'} style={{ display: 'block', touchAction: 'manipulation' }}>
          <defs>
            <marker id="adv-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-2)" />
            </marker>
          </defs>
          {Array.from({ length: n }, (_, x) =>
            Array.from({ length: n }, (_, y) => {
              if (!cover(x, y)) return null;
              const [x1, y1] = pos(x);
              const [x2, y2] = pos(y);
              const d = Math.hypot(x2 - x1, y2 - y1) || 1;
              const ux = (x2 - x1) / d;
              const uy = (y2 - y1) / d;
              return (
                <line key={`${x}-${y}`} x1={r2(x1 + ux * 19)} y1={r2(y1 + uy * 19)} x2={r2(x2 - ux * 21)} y2={r2(y2 - uy * 21)} stroke="var(--ink-2)" strokeWidth={1.75} markerEnd="url(#adv-arrow)" />
              );
            }),
          )}
          {Array.from({ length: n }, (_, v) => {
            const [x, y] = pos(v);
            const isSel = sel === v;
            const isLast = last && (last.x === v || last.y === v);
            return (
              <g
                key={v}
                role="button"
                tabIndex={0}
                aria-label={`${en ? 'element' : 'elemento'} ${NAMES[v]}${isSel ? (en ? ', selected' : ', seleccionado') : ''}`}
                onClick={() => clickEl(v)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    clickEl(v);
                  }
                }}
                style={{ cursor: done ? 'default' : 'pointer', outline: 'none' }}
              >
                {isSel && <circle cx={x} cy={y} r={22} fill="none" stroke="var(--accent)" strokeWidth={2.5} />}
                <circle cx={x} cy={y} r={16} fill={isLast ? 'color-mix(in srgb, var(--viz-1) 20%, var(--surface))' : 'var(--surface)'} stroke={isLast ? 'var(--viz-1)' : 'var(--ink-2)'} strokeWidth={2} />
                <text x={x} y={r2(y + 5.5)} textAnchor="middle" style={{ font: `italic 18px ${MATH_FONT}`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {NAMES[v]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem', marginTop: '0.3rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.25rem' }}>
            <RichText text={en ? `The $${n}! = ${fact(n)}$ possible orders; colored ones agree with the answers` : `Los $${n}! = ${fact(n)}$ órdenes posibles; en color, los compatibles con las respuestas`} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2, maxWidth: (cellSz + 2) * (n === 5 ? 15 : n === 4 ? 8 : 6) }}>
            {all.map((p, i) => (
              <span
                key={i}
                title={p.map((_, r) => NAMES[p.indexOf(r)]).join(' < ')}
                style={{
                  width: cellSz,
                  height: cellSz,
                  borderRadius: 3,
                  background: alive[i] ? (done ? 'var(--success-ink)' : 'var(--viz-1)') : 'var(--surface-3)',
                  opacity: alive[i] ? 0.9 : 0.6,
                  transition: 'background 0.25s',
                }}
              />
            ))}
          </div>
        </div>
        <div style={{ minWidth: 0, fontSize: 'var(--text-sm)' }}>
          <div style={{ color: 'var(--ink-2)', marginBottom: '0.25rem' }}>{en ? 'Answers' : 'Respuestas'}</div>
          {hist.length === 0 && <div style={{ color: 'var(--ink-3)' }}>{en ? 'You have not compared anything yet.' : 'Aún no has comparado nada.'}</div>}
          <ol style={{ margin: 0, paddingLeft: '1.3rem', display: 'grid', gap: '0.1rem' }}>
            {hist.map((c, i) => (
              <li key={i} style={{ color: 'var(--ink)' }}>
                <span style={{ font: `italic 1rem ${MATH_FONT}` }}>
                  {NAMES[c.x]} {c.lt ? '<' : '>'} {NAMES[c.y]}
                </span>
                <span style={{ color: c.before === c.after ? 'var(--danger-ink)' : 'var(--ink-3)', fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                  {'  '}
                  {c.before} → {c.after}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem', minHeight: '2.6rem' }}>
        {done ? (
          <Callout tone={hist.length <= bound ? 'good' : 'warn'}>
            <RichText
              text={`${en ? 'Sorted' : 'Ordenado'}: ${all
                .find((_, i) => alive[i])!
                .map((_, r) => `$${NAMES[all.find((__, i) => alive[i])!.indexOf(r)]}$`)
                .join(' < ')} ${en ? 'with' : 'con'} **${hist.length}** ${en ? 'comparisons' : 'comparaciones'}. ${en ? (hist.length === bound ? `You reached the bound $\\lceil \\log_2 ${n}! \\rceil = ${bound}$: nobody can do better in the worst case.` : hist.length < bound ? 'Below the bound: the hidden order favored you. That would not happen against the adversary.' : `The bound is ${bound}. Look at the answers: which comparison left much more than half the orders?`) : hist.length === bound ? `Has alcanzado la cota $\\lceil \\log_2 ${n}! \\rceil = ${bound}$: nadie puede hacerlo mejor en el peor caso.` : hist.length < bound ? 'Por debajo de la cota: el orden oculto te ha favorecido. Contra el adversario no habría pasado.' : `La cota es ${bound}. Mira las cifras de las respuestas: ¿qué comparación dejó bastante más de la mitad de los órdenes?`}`}
            />
          </Callout>
        ) : wasted ? (
          <Callout tone="warn">
            <RichText text={en ? 'Wasted comparison: it already followed from previous ones and $\\abs{S}$ did not change.' : 'Comparación desperdiciada: ya se deducía de las anteriores y $\\abs{S}$ no ha cambiado.'} />
          </Callout>
        ) : last ? (
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', padding: '0.2rem' }}>
            <RichText text={en ? `The answer left ${last.after} of ${last.before} orders (${Math.round((100 * last.after) / last.before)}%). ${mode === 'adv' ? 'The adversary always keeps the larger half, so you never drop below half.' : ''}` : `La respuesta dejó ${last.after} de ${last.before} órdenes (${Math.round((100 * last.after) / last.before)} %). ${mode === 'adv' ? 'El adversario siempre se queda con la mitad mayor, así que nunca bajas de la mitad.' : ''}`} />
          </div>
        ) : null}
      </div>
    </Widget>
  );
}
