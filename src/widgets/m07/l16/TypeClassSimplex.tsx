import { useCallback, useId, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Draggable,
  Slider,
  Segmented,
  Readout,
  Callout,
  RichText,
  usePlot,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, bandIndex, bary, clampSimplex, entBits, fromBary, klBits, log2Multinom, log2SumExp2, log2TypeClassProb, num, px, sci, seqColor, toInterior } from './lib';

/*
  Interactivo 1 de m07-l16: clases de tipo en el símplex.
  Pregunta: ¿cuánta probabilidad recibe cada composición posible de una muestra de tamaño n?
  Para un alfabeto de 3 símbolos, los tipos con denominador n forman una rejilla triangular. Cada punto se colorea
  por el exponente empírico −(1/n) log₂ Qⁿ(T(P)) con la misma rampa que las bandas de D(P‖Q) del fondo: para n
  pequeño los puntos van uno o más escalones de la rampa por delante de su banda (el factor polinómico pesa) y al crecer n se funden con ella.
  En modo «masa», el tamaño de cada punto es Qⁿ(T(P)): la probabilidad se concentra alrededor de Q.
*/

const LEVELS = [0.05, 0.15, 0.3, 0.6, 1, 1.6, 2.5];
const Q0 = [0.5, 0.3, 0.2];
const P0 = [0.2, 0.3, 0.5];
const N0 = 10;
const TRI: Vec2[] = [fromBary([1, 0, 0]), fromBary([0, 1, 0]), fromBary([0, 0, 1])];

/** Tipo de denominador n más cercano a p (mayor resto). */
function nearestType(p: number[], n: number): number[] {
  const raw = p.map((x) => x * n);
  const k = raw.map(Math.floor);
  let rest = n - k.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (let j = 0; j < order.length && rest > 0; j++, rest--) k[order[j][1]]++;
  return k;
}

type Mode = 'exp' | 'mass';

function Background({ q, mode }: { q: number[]; mode: Mode }) {
  const { sx, sy } = usePlot();
  const uid = useId().replace(/:/g, '');
  const pts = TRI.map((v) => `${px(sx(v[0]))},${px(sy(v[1]))}`).join(' ');
  const f = useCallback((x: number, y: number) => Math.min(40, klBits(clampSimplex(bary(x, y)), q)), [q]);
  const ramp = useCallback((_l: number, i: number) => seqColor(i + 1), []);
  const lineCol = useCallback(() => 'var(--ink-3)', []);
  return (
    <g>
      <defs>
        <clipPath id={`tc${uid}`}>
          <polygon points={pts} />
        </clipPath>
      </defs>
      <polygon points={pts} fill="var(--viz-surface)" />
      <g clipPath={`url(#tc${uid})`}>
        {mode === 'exp' ? (
          <Contours f={f} levels={LEVELS} color={lineCol} width={0.8} resolution={120} fillRamp={ramp} />
        ) : (
          <Contours f={f} levels={LEVELS} color={lineCol} width={0.8} resolution={120} />
        )}
      </g>
      <polygon points={pts} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeLinejoin="round" />
    </g>
  );
}

function TypeDots({ n, q, mode, sel }: { n: number; q: number[]; mode: Mode; sel: number[] }) {
  const { sx, sy, unit } = usePlot();
  const data = useMemo(() => {
    const out: { k: number[]; lp: number; d: number }[] = [];
    for (let k1 = 0; k1 <= n; k1++)
      for (let k2 = 0; k2 <= n - k1; k2++) {
        const k = [k1, k2, n - k1 - k2];
        const p = k.map((x) => x / n);
        out.push({ k, lp: log2TypeClassProb(k, q), d: klBits(p, q) });
      }
    return out;
  }, [n, q]);
  const spacing = unit / n;
  const rBase = Math.max(1.6, Math.min(7, spacing * 0.36));
  const maxLp = Math.max(...data.map((t) => t.lp));
  return (
    <g>
      {data.map(({ k, lp }) => {
        const [x, y] = fromBary(k.map((v) => v / n));
        const isSel = k[0] === sel[0] && k[1] === sel[1];
        if (mode === 'exp') {
          const e = -lp / n;
          return <circle key={k.join('-')} cx={px(sx(x))} cy={px(sy(y))} r={px(isSel ? rBase + 1 : rBase)} fill={seqColor(bandIndex(e, LEVELS))} stroke="var(--line-strong)" strokeWidth={0.8} />;
        }
        const rel = 2 ** (lp - maxLp);
        const r = Math.max(0.9, Math.sqrt(rel) * Math.max(3, spacing * 0.62));
        return <circle key={k.join('-')} cx={px(sx(x))} cy={px(sy(y))} r={px(r)} fill={rel > 1e-3 ? 'var(--viz-1)' : 'var(--ink-3)'} opacity={rel > 1e-3 ? 0.85 : 0.45} />;
      })}
    </g>
  );
}

export default function TypeClassSimplex({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [q, setQ] = useState<number[]>(Q0);
  const [n, setN] = useState(N0);
  const [pc, setPc] = useState<number[]>(P0);
  const [mode, setMode] = useState<Mode>('exp');
  const narrow = useNarrow();

  const k = useMemo(() => nearestType(pc, n), [pc, n]);
  const p = k.map((x) => x / n);
  const D = klBits(p, q);
  const H = entBits(p);
  const lT = log2Multinom(k);
  const lQ = log2TypeClassProb(k, q);
  const nTypes = ((n + 1) * (n + 2)) / 2;

  // masa de los tipos con D(P‖Q) ≤ 0.05 bits: la ley de los grandes números con velocidad exponencial
  const massNear = useMemo(() => {
    const inside: number[] = [];
    for (let k1 = 0; k1 <= n; k1++)
      for (let k2 = 0; k2 <= n - k1; k2++) {
        const kk = [k1, k2, n - k1 - k2];
        if (klBits(kk.map((v) => v / n), q) <= 0.05) inside.push(log2TypeClassProb(kk, q));
      }
    return inside.length ? 2 ** log2SumExp2(inside) : 0;
  }, [n, q]);

  const onP = (pt: Vec2) => setPc(clampSimplex(bary(pt[0], pt[1])));
  const snapP = (pt: Vec2): Vec2 => fromBary(nearestType(clampSimplex(bary(pt[0], pt[1])), n).map((v) => v / n));

  const reset = () => {
    setQ(Q0);
    setN(N0);
    setPc(P0);
    setMode('exp');
  };

  const gap = -lQ / n - D;
  const status =
    mode === 'exp'
      ? n < 25
        ? { tone: 'info' as const, text: en ? `With $n = ${n}$ many points are one or more color steps ahead of their band: the empirical exponent exceeds $\\KL(P\\,\\|\\,Q)$ by up to $\\tfrac{3}{n}\\log_2(n+1)$ bits. Increase $n$.` : `Con $n = ${n}$ muchos puntos van uno o más escalones por delante de su banda en la escala: el exponente empírico supera a $\\KL(P\\,\\|\\,Q)$ en hasta $\\tfrac{3}{n}\\log_2(n+1)$ bits. Sube $n$.` }
        : { tone: 'good' as const, text: en ? `With $n = ${n}$ nearly all points match their band's color and only the border remains visible: $-\\tfrac1n\\log_2 Q^n(T(P)) \\approx \\KL(P\\,\\|\\,Q)$.` : `Con $n = ${n}$ casi todos los puntos tienen ya el color de su banda y solo se ve su borde: $-\\tfrac1n\\log_2 Q^n(T(P)) \\approx \\KL(P\\,\\|\\,Q)$.` }
      : { tone: 'info' as const, text: en ? `Each point's area is proportional to $Q^n(T(P))$. Mass clusters near $Q$, and its region shrinks as $1/\\sqrt{n}$.` : `El área de cada punto es proporcional a $Q^n(T(P))$. La masa se agolpa junto a $Q$, y la región que la contiene encoge como $1/\\sqrt{n}$.` };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Increase $n$ and watch points take their band's color. Drag type $P$ (blue) across the grid and distribution $Q$ (orange)." : "Sube $n$ y mira cómo los puntos adoptan el color de su banda. Arrastra el tipo $P$ (azul) por la rejilla y la distribución $Q$ (naranja)."}
      controls={
        <>
          <Slider label={en ? "Length $n$" : "Longitud $n$"} value={n} min={1} max={60} step={1} onChange={setN} format={(v) => String(v)} />
          <Segmented
            label={en ? "Color of each type" : "Color de cada tipo"}
            value={mode}
            options={[
              { value: 'exp', label: en ? 'Exponent' : 'Exponente' },
              { value: 'mass', label: en ? 'Mass' : 'Masa' },
            ]}
            onChange={setMode}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Type $P$" : "Tipo $P$"} value={`(${k.join(', ')})/${n}`} color="var(--viz-1)" />
          <Readout label={en ? "Types, bound $(n+1)^3$" : "Tipos, cota $(n+1)^3$"} value={`${nTypes} ≤ ${(n + 1) ** 3}`} />
          <Readout label="$\log_2\abs{T(P)}$, $n\Ent(P)$" value={`${num(lT, 2)} ≤ ${num(n * H, 2)}`} />
          <Readout label="$Q^n(T(P))$" value={sci(lQ)} emphasis />
          <Readout label={en ? "Upper bound $2^{-n\\KL}$" : "Cota sup. $2^{-n\\KL}$"} value={sci(-n * D)} />
          <Readout label={en ? "Lower bound $\\frac{2^{-n\\KL}}{(n+1)^{3}}$" : "Cota inf. $\\frac{2^{-n\\KL}}{(n+1)^{3}}$"} value={sci(-n * D - 3 * Math.log2(n + 1))} />
          <Readout label="$-\tfrac1n\log_2 Q^n(T(P))$" value={`${num(-lQ / n, 3)} bits`} />
          <Readout label="$\KL(P\,\|\,Q)$" value={`${num(D, 3)} bits`} />
          <Readout label={en ? "Difference" : "Diferencia"} value={`${num(gap, 3)} bits`} />
          <Readout label={en ? "Mass with $\\KL \\le 0.05$" : "Masa con $\\KL \\le 0.05$"} value={num(massNear, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.07, 1.07]} y={[-0.08, 0.94]} grid={false} axes={false} ticks={false} height={narrow ? 340 : 470} margin={{ left: 2, right: 2, top: 2, bottom: 2 }} ariaLabel={en ? "Type grid in the triangle of distributions over three symbols" : "Rejilla de tipos en el triángulo de distribuciones sobre tres símbolos"}>
        <Background q={q} mode={mode} />
        <TypeDots n={n} q={q} mode={mode} sel={k} />
        <PlotText at={TRI[0]} offset={[4, 14]} anchor="start">
          {en ? 'symbol 1' : 'símbolo 1'}
        </PlotText>
        <PlotText at={TRI[1]} offset={[-4, 14]} anchor="end">
          {en ? 'symbol 2' : 'símbolo 2'}
        </PlotText>
        <PlotText at={TRI[2]} offset={[0, -12]}>
          {en ? 'symbol 3' : 'símbolo 3'}
        </PlotText>
        <Draggable value={fromBary(p)} onChange={onP} color="var(--viz-1)" r={8} label="P" labelOffset={[-16, -14]} name={en ? "type P" : "tipo P"} constrain={snapP} />
        <Draggable value={fromBary(q)} onChange={(pt) => setQ(toInterior(pt))} color="var(--viz-2)" r={7} label="Q" labelOffset={[12, -14]} name={en ? "distribution Q" : "distribución Q"} constrain={(pt) => fromBary(toInterior(pt))} />
      </Plot>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', margin: '0.4rem 0 0 0.25rem', font: '400 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>
        {mode === 'exp' ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <RichText text={en ? "$\\KL(P\\,\\|\\,Q)$ bands and point colors, in bits:" : "bandas de $\\KL(P\\,\\|\\,Q)$ y color de cada punto, en bits:"} />
            <span>0.05</span>
            <span style={{ display: 'inline-flex' }} aria-hidden="true">
              {LEVELS.map((_, i) => (
                <span key={i} style={{ width: 20, height: 10, background: seqColor(i + 1), border: '1px solid var(--line)', marginRight: -1 }} />
              ))}
            </span>
            <span>{en ? '2.5 or more' : '2.5 o más'}</span>
          </span>
        ) : (
          <RichText text={en ? "each point's area is proportional to $Q^n(T(P))$; lines: $\\KL(P\\,\\|\\,Q)$ levels (0.05, 0.15, 0.3, 0.6, 1, 1.6 and 2.5 bits)" : "área de cada punto proporcional a $Q^n(T(P))$; líneas: niveles de $\\KL(P\\,\\|\\,Q)$ (0.05, 0.15, 0.3, 0.6, 1, 1.6 y 2.5 bits)"} />
        )}
      </div>
    </Widget>
  );
}
