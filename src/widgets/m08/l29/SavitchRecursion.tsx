import { useId, useMemo, useState } from 'react';
import { Widget, Segmented, Button, Slider, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, rng, VIZ, r2 } from '@/widgets/kit';
import { savitchFrames, intFmt, type SavGraph, type SavFrame } from './lib';

/*
  Interactivo 2 de m08-l29: la recursión de Savitch.
  Pregunta: ¿cómo se decide «¿llego de s a t en ≤ 2^K pasos?» con espacio O(K log N) y no O(N)?
  REACH(u, v, k) prueba cada punto medio w y pregunta por las dos mitades con k − 1. La animación muestra la llamada en
  curso sobre el grafo (u, v y w) y la pila: K + 1 casillas de tres registros de ⌈log₂ N⌉ bits que se reescriben una y
  otra vez. La profundidad nunca pasa de K + 1, mientras el número de llamadas crece como N^K.
*/

type Preset = 'corto' | 'largo' | 'inalc' | 'azar';

/** x en notación científica para TeX, con dos cifras: 2.2 × 10^8 ×. */
function sciTex(x: number): string {
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  return String.raw`${m.toFixed(1)} \times 10^{${e}}\,\times`;
}

function circle(n: number): Array<[number, number]> {
  return Array.from({ length: n }, (_, i) => {
    const a = Math.PI + (2 * Math.PI * i) / n;
    return [0.5 + 0.4 * Math.cos(a), 0.5 - 0.4 * Math.sin(a)] as [number, number];
  });
}

function presetGraph(p: Preset, seed: number): SavGraph {
  if (p === 'corto') return { n: 5, edges: [[0, 2], [2, 1], [1, 4], [3, 0], [4, 3]], pos: circle(5), s: 0, t: 4, K: 2 };
  if (p === 'largo') return { n: 6, edges: [[0, 3], [3, 1], [1, 4], [4, 2], [2, 5], [1, 0], [5, 2]], pos: circle(6), s: 0, t: 5, K: 3 };
  if (p === 'inalc') return { n: 5, edges: [[0, 1], [1, 2], [2, 0], [3, 4], [4, 3], [2, 3]], pos: circle(5), s: 3, t: 0, K: 2 };
  const r = rng(seed);
  const n = 6;
  const edges: Array<[number, number]> = [];
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) if (a !== b && r.uniform() < 0.22) edges.push([a, b]);
  return { n, edges, pos: circle(n), s: 0, t: 1 + Math.floor(r.uniform() * (n - 1)), K: 3 };
}

const NAMES = 'abcdefgh';
const bits = (x: number, b: number) => x.toString(2).padStart(b, '0');

function explain(f: SavFrame, g: SavGraph, answer: boolean, last: boolean): string {
  const top = f.stack[f.stack.length - 1];
  const nm = (x: number) => NAMES[x];
  if (!top) return '';
  const len = 2 ** top.k;
  if (f.kind === 'base')
    return `Caso base ($k = 0$): ¿es ${nm(top.u)} = ${nm(top.v)} o hay arista ${nm(top.u)}→${nm(top.v)}? **${f.result ? 'Sí' : 'No'}.** Esta casilla se libera al momento.`;
  if (f.kind === 'call') {
    if (f.stack.length === 1)
      return `Pregunta inicial: ¿se llega de ${nm(g.s)} a ${nm(g.t)} en como mucho $2^{${g.K}} = ${len}$ pasos? Se probarán los puntos medios $w$ = a, b, c… en orden; para cada uno, las dos mitades con la mitad de pasos.`;
    return `Nueva llamada en el nivel $k = ${top.k}$: ¿${nm(top.u)} → ${nm(top.v)} en ≤ ${len} pasos? Ocupa la casilla siguiente de la pila; las de abajo están libres y se reutilizarán.`;
  }
  if (f.result) {
    const w = top.w!;
    const msg = `Funciona el punto medio ${nm(w)}: ${nm(top.u)} → ${nm(w)} y ${nm(w)} → ${nm(top.v)} en ≤ ${len / 2} pasos cada una, luego ${nm(top.u)} → ${nm(top.v)} en ≤ ${len}. Se libera la casilla del nivel ${top.k}.`;
    return last ? `${msg} **Respuesta: ${answer ? 'sí' : 'no'}.**` : msg;
  }
  const msg = `Ningún punto medio sirve: no hay camino de ${nm(top.u)} a ${nm(top.v)} con ≤ ${len} pasos. Se libera la casilla del nivel ${top.k}.`;
  return last ? `${msg} **Respuesta: no**, aunque la pila nunca ha pasado de ${g.K + 1} casillas.` : msg;
}

export default function SavitchRecursion() {
  const [preset, setPreset] = useState<Preset>('corto');
  const [seed, setSeed] = useState(5);
  const [logN, setLogN] = useState(20);
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const uid = useId().replace(/:/g, '');

  const g = useMemo(() => presetGraph(preset, seed), [preset, seed]);
  const { frames, answer, totalCalls } = useMemo(() => savitchFrames(g), [g]);
  const stepper = useStepper(frames.length, { interval: 900 });
  const s = Math.min(stepper.step, frames.length - 1);
  const f = frames[s];
  const top = f.stack[f.stack.length - 1];
  const b = Math.max(1, Math.ceil(Math.log2(g.n)));

  const load = (p: Preset, sd: number) => {
    setPreset(p);
    setSeed(sd);
    stepper.reset();
  };
  const reset = () => {
    load('corto', 5);
    setLogN(20);
  };

  // ---------- grafo ----------
  const twoCol = !narrow && W >= 560;
  const GW = twoCol ? Math.round(W * 0.46) : W;
  const GH = narrow ? 230 : 260;
  const R = narrow ? 15 : 17;
  const P = (i: number): [number, number] => [r2(18 + g.pos[i][0] * (GW - 36)), r2(14 + g.pos[i][1] * (GH - 28))];
  const isBase = f.kind === 'base';

  const edgeEls = g.edges.map(([a, c], i) => {
    const pa = P(a);
    const pc = P(c);
    const dx = pc[0] - pa[0];
    const dy = pc[1] - pa[1];
    const L = Math.hypot(dx, dy) || 1;
    // curvatura leve para que a→b y b→a no se solapen
    const hasBack = g.edges.some(([x, y]) => x === c && y === a);
    const off = hasBack ? 9 : 0;
    const nx = (-dy / L) * off;
    const ny = (dx / L) * off;
    const x1 = r2(pa[0] + (dx / L) * R + nx);
    const y1 = r2(pa[1] + (dy / L) * R + ny);
    const x2 = r2(pc[0] - (dx / L) * (R + 3) + nx);
    const y2 = r2(pc[1] - (dy / L) * (R + 3) + ny);
    const active = isBase && top && top.u === a && top.v === c;
    return (
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={active ? VIZ(6) : 'var(--ink-3)'}
        strokeWidth={active ? 3.2 : 1.5}
        strokeOpacity={active ? 1 : 0.6}
        markerEnd={`url(#${uid}${active ? 'a' : 'n'})`}
      />
    );
  });

  // en el caso base sin arista, una línea discontinua roja muestra la arista que falta
  let missing = null;
  if (isBase && top && !f.result && top.u !== top.v) {
    const pa = P(top.u);
    const pc = P(top.v);
    missing = <line x1={pa[0]} y1={pa[1]} x2={pc[0]} y2={pc[1]} stroke={VIZ(8)} strokeWidth={2} strokeDasharray="5 4" strokeOpacity={0.8} />;
  }

  const nodeEls = Array.from({ length: g.n }, (_, i) => {
    const p = P(i);
    const isU = top && top.u === i;
    const isV = top && top.v === i;
    const isW = top && top.w === i && !isBase;
    const ring = isU ? VIZ(1) : isV ? VIZ(2) : 'var(--ink-3)';
    return (
      <g key={i} transform={`translate(${p[0]}, ${p[1]})`}>
        {isW && <circle r={R + 6} fill="none" stroke={VIZ(5)} strokeWidth={2.4} strokeDasharray="4 3" />}
        <circle r={R} fill={isW ? `color-mix(in srgb, ${VIZ(5)} 28%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={ring} strokeWidth={isU || isV ? 3 : 1.6} />
        <text textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 12.5 : 14}px var(--font-sans)`, fill: 'var(--ink)' }}>
          {NAMES[i]}
        </text>
        {(i === g.s || i === g.t) && (
          <text y={-R - 7} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {i === g.s ? 'origen' : 'destino'}
          </text>
        )}
      </g>
    );
  });

  // ---------- pila ----------
  const SW = twoCol ? W - GW - 16 : W;
  const rowH = narrow ? 44 : 48;
  const SH = (g.K + 1) * rowH + 22;
  const stackRows = Array.from({ length: g.K + 1 }, (_, d) => {
    const e = f.stack[d];
    const y = 22 + d * rowH;
    const k = g.K - d;
    const isTop = d === f.stack.length - 1;
    const used = !!e;
    const fill = !used ? 'var(--surface-sunken)' : isTop ? `color-mix(in srgb, ${VIZ(5)} 14%, var(--viz-surface))` : 'var(--viz-surface)';
    const regW = narrow ? 50 : 62;
    const regX0 = narrow ? 64 : 82;
    const reg = (j: number, label: string, val: number | null, col: string) => (
      <g key={j} transform={`translate(${regX0 + j * (regW + 6)}, ${y + 7})`}>
        <rect width={regW} height={rowH - 14} rx={5} fill="var(--viz-surface)" stroke={val === null ? 'var(--line)' : col} strokeWidth={1.3} />
        <text x={6} y={(rowH - 14) / 2} dominantBaseline="central" style={{ font: `700 ${narrow ? 11 : 12}px var(--font-sans)`, fill: val === null ? 'var(--ink-3)' : col }}>
          {label}
        </text>
        <text x={regW - 6} y={(rowH - 14) / 2} textAnchor="end" dominantBaseline="central" style={{ font: `500 ${narrow ? 11 : 12}px var(--font-mono)`, fill: val === null ? 'var(--ink-3)' : 'var(--ink)' }}>
          {val === null ? '·'.repeat(b) : bits(val, b)}
        </text>
      </g>
    );
    const halfMark = (() => {
      if (!e || e.k === 0 || e.w === null) return '';
      if (e.half === 1) return 'izq.';
      return 'der.';
    })();
    return (
      <g key={d}>
        <rect x={0} y={y + 2} width={SW} height={rowH - 4} rx={7} fill={fill} stroke={isTop ? VIZ(5) : 'var(--line)'} strokeWidth={isTop ? 2 : 1} />
        <text x={10} y={y + rowH / 2 - 6} dominantBaseline="central" style={{ font: '700 12px var(--font-sans)', fill: used ? 'var(--ink)' : 'var(--ink-3)' }}>
          {`k = ${k}`}
        </text>
        <text x={10} y={y + rowH / 2 + 9} dominantBaseline="central" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
          {`≤ ${2 ** k} pasos`}
        </text>
        {reg(0, 'u', e ? e.u : null, VIZ(1))}
        {reg(1, 'v', e ? e.v : null, VIZ(2))}
        {k > 0 && reg(2, 'w', e && e.w !== null ? e.w : null, VIZ(5))}
        {k > 0 && halfMark && regX0 + 3 * (regW + 6) + 30 < SW && (
          <text x={regX0 + 3 * (regW + 6) + 2} y={y + rowH / 2} dominantBaseline="central" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {halfMark}
          </text>
        )}
      </g>
    );
  });

  const savBits = (logN + 1) * 3 * logN;
  const bfsBits = 2 ** logN;
  const ratio = bfsBits / savBits;

  return (
    <Widget
      onReset={reset}
      hint="Reproduce la recursión o avanza paso a paso. Fíjate en la pila: las casillas se reescriben, nunca se añaden más de K + 1."
      controls={
        <>
          <Segmented<Preset>
            label="Grafo de configuraciones"
            value={preset}
            onChange={(p) => load(p, p === 'azar' ? seed + 1 : seed)}
            options={[
              { value: 'corto', label: 'Corto' },
              { value: 'largo', label: 'Largo' },
              { value: 'inalc', label: 'Inalcanzable' },
              { value: 'azar', label: 'Al azar' },
            ]}
          />
          {preset === 'azar' && <Button onClick={() => load('azar', seed + 1)}>Otro grafo</Button>}
          <Slider label="Comparar con $\log_2 N$ =" value={logN} min={3} max={40} step={1} onChange={setLogN} format={(v) => String(v)} color={VIZ(7)} />
        </>
      }
      readouts={
        <>
          <Readout label="Llamadas hechas" value={`${intFmt(f.calls)} de ${intFmt(totalCalls)}`} />
          <Readout label={`Profundidad de la pila (tope $K + 1 = ${g.K + 1}$)`} value={`${f.stack.length}`} color={VIZ(5)} emphasis />
          <Readout label="Profundidad máxima alcanzada" value={`${f.maxDepth}`} />
          <Readout label="Bits de la pila llena" value={`${g.K + 1} × 3 × ${b} = ${(g.K + 1) * 3 * b}`} />
          <Readout label="Respuesta" value={s === frames.length - 1 ? (answer ? 'alcanzable' : 'inalcanzable') : '…'} />
          <Readout label={`Savitch con $N = 2^{${logN}}$`} value={`${intFmt(savBits)} bits`} color={VIZ(7)} />
          <Readout label="Marcar visitados (BFS)" value={bfsBits < 1e6 ? `${intFmt(bfsBits)} bits` : String.raw`2^{${logN}}\ \text{bits}`} tex={bfsBits >= 1e6} />
          <Readout label="BFS / Savitch" value={ratio < 1e4 ? `${ratio >= 100 ? intFmt(ratio) : ratio >= 1 ? ratio.toFixed(1) : ratio.toFixed(2)} ×` : sciTex(ratio)} tex={ratio >= 1e4} />
          <Readout label="Gana en memoria" value={ratio > 1 ? 'Savitch' : 'BFS'} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: twoCol ? `${GW}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          <svg width={GW} height={GH} role="img" aria-label="Grafo de configuraciones dirigido con la llamada en curso: u, v y el punto medio w" style={{ display: 'block', maxWidth: '100%' }}>
            <defs>
              <marker id={`${uid}n`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-3)" />
              </marker>
              <marker id={`${uid}a`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={VIZ(6)} />
              </marker>
            </defs>
            {missing}
            {edgeEls}
            {nodeEls}
          </svg>
          <svg width={SW} height={SH} role="img" aria-label="Pila de llamadas: una casilla por nivel con los registros u, v y w en binario" style={{ display: 'block', maxWidth: '100%' }}>
            <text x={0} y={12} style={{ font: '650 11.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
              {`Pila: ${g.K + 1} casillas de ${narrow ? '' : 'tres registros de '}${b} bits`}
            </text>
            {stackRows}
          </svg>
        </div>
        <Legend
          items={[
            { label: 'origen $u$ de la llamada', color: VIZ(1), kind: 'dot' },
            { label: 'destino $v$', color: VIZ(2), kind: 'dot' },
            { label: 'punto medio $w$ en prueba', color: VIZ(5), kind: 'dash' },
            { label: 'arista que confirma el caso base', color: VIZ(6), kind: 'line' },
            { label: 'arista que falta', color: VIZ(8), kind: 'dash' },
          ]}
        />
        <div style={{ marginTop: '0.45rem' }}>
          <Player stepper={stepper} label={(st) => `${st + 1} / ${frames.length}`} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '4.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain(f, g, answer, s === frames.length - 1)} />
        </div>
      </div>
    </Widget>
  );
}
