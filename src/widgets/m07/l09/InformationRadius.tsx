import { useCallback, useId, useMemo, useState } from 'react';
import { Widget, Plot, Contours, Curve, Draggable, PointMark, Polygon, Segmented, Toggle, Button, Readout, Callout, RichText, usePlot, useNarrow, ROLE, type Vec2 } from '@/widgets/kit';
import { H3, bary, capacity, clampSimplex, constrainSimplex, fromBary, klRow, num, px, toDist } from './lib';

/*
  Interactivo 3 de m07-l09: la capacidad como radio de información.
  Pregunta: si cada entrada del canal es un punto (su fila W(·|x)) en el símplex de salidas, ¿qué punto q está a la
  menor distancia KL, en el peor caso, de todas las filas?
  Se arrastra q (magenta) y las filas (colores). Para cada fila se dibuja la curva D(W_x ‖ q') = r con r = max_x D(W_x ‖ q):
  el punto q cae sobre la de la fila que manda. La zona tintada es {q' : max_x D(W_x ‖ q') ≤ r}. En el mínimo (el radio
  de información, igual a C) la zona se reduce a un punto, las filas usadas tocan su curva y la envolvente convexa de
  esas filas contiene a q* = Σ p*(x) W_x. Las filas que no tocan no se usan.
*/

const BIG = 12;
const COLS = [ROLE.e1, ROLE.e2, ROLE.e3, 'var(--viz-4)'];
const ROWS0: number[][] = [
  [0.72, 0.18, 0.1],
  [0.12, 0.7, 0.18],
  [0.15, 0.18, 0.67],
  [0.5, 0.3, 0.2],
];
const Q0 = [0.25, 0.5, 0.25];

const V1: Vec2 = [0, 0];
const V2: Vec2 = [1, 0];
const V3: Vec2 = [0.5, H3];
const TRI: Vec2[] = [V1, V2, V3];

function hull(points: Vec2[]): Vec2[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec2[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

function Landscape({ region, iso, isoLevels, regionLevel, balls, children }: { region: (x: number, y: number) => number; iso: (x: number, y: number) => number; isoLevels: number[]; regionLevel: number[]; balls: { f: (x: number, y: number) => number; level: number[]; color: string }[]; children?: React.ReactNode }) {
  const { sx, sy } = usePlot();
  const uid = useId().replace(/:/g, '');
  const pts = TRI.map((v) => `${px(sx(v[0]))},${px(sy(v[1]))}`).join(' ');
  const fillRegion = useCallback(() => 'var(--viz-5)', []);
  const none = useCallback(() => 'var(--viz-5)', []);
  const isoColor = useCallback(() => 'var(--ink-3)', []);
  return (
    <g>
      <defs>
        <clipPath id={`tri${uid}`}>
          <polygon points={pts} />
        </clipPath>
      </defs>
      <polygon points={pts} fill="var(--viz-surface)" />
      <g clipPath={`url(#tri${uid})`}>
        <g opacity={0.2}>
          <Contours f={region} levels={regionLevel} color={none} width={0} resolution={100} fillRamp={fillRegion} />
        </g>
        <g opacity={0.55}>
          <Contours f={iso} levels={isoLevels} color={isoColor} width={0.9} resolution={100} />
        </g>
        {balls.map((b, i) => (
          <Contours key={i} f={b.f} levels={b.level} color={() => b.color} width={2.4} resolution={130} />
        ))}
      </g>
      <polygon points={pts} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeLinejoin="round" />
      {children}
    </g>
  );
}

export default function InformationRadius({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [rows, setRows] = useState<number[][]>(ROWS0);
  const [n, setN] = useState(4);
  const [q, setQ] = useState<number[]>(Q0);
  const [showHull, setShowHull] = useState(true);

  const Wn = useMemo(() => rows.slice(0, n), [rows, n]);
  const opt = useMemo(() => capacity(Wn, 1e-10, 5000), [Wn]);
  const C = opt.C;
  const Ds = Wn.map((r) => klRow(r, q));
  const fq = Math.max(...Ds);
  const r = Math.min(fq, BIG);
  const jmax = Ds.indexOf(fq);

  // funciones de campo (solo dependen de las filas)
  const rowFns = useMemo(
    () => Wn.map((row) => (x: number, y: number) => Math.min(BIG, klRow(row, clampSimplex(bary(x, y))))),
    [Wn],
  );
  const fmax = useCallback(
    (x: number, y: number) => {
      const b = clampSimplex(bary(x, y));
      let m = 0;
      for (const row of Wn) m = Math.max(m, klRow(row, b));
      return Math.min(BIG, m);
    },
    [Wn],
  );
  const region = useCallback((x: number, y: number) => -fmax(x, y), [fmax]);
  const isoLevels = useMemo(() => [0.04, 0.12, 0.3, 0.6, 1.0, 1.6].map((d) => C + d), [C]);
  const regionLevel = useMemo(() => [-r], [r]);
  const balls = useMemo(() => rowFns.map((f, i) => ({ f, level: [r], color: COLS[i] })), [rowFns, r]);

  const used = opt.p.map((v) => v > 1e-3);
  const usedPts = Wn.map((row, i) => (used[i] ? fromBary(row) : null)).filter((v): v is [number, number] => v !== null);
  const hullPts = usedPts.length >= 3 ? hull(usedPts) : usedPts;
  const qStarXY = fromBary(opt.q);
  const qXY = fromBary(q);
  const atOpt = fq - C < 0.004;

  const reset = () => {
    setRows(ROWS0);
    setN(4);
    setQ(Q0);
    setShowHull(true);
  };

  const unusedAtOpt = Wn.map((_, i) => i).filter((i) => !used[i]);
  const note = atOpt
    ? {
        tone: 'good' as const,
        text: en ? `Minimum radius: $\\max_x D = C = ${num(C, 4)}$ bits. The contours of the used rows ($p^* > 0$) pass through $q^*$${unusedAtOpt.length ? `; $q^*$ lies within the contour of $x_${unusedAtOpt[0] + 1}$, which is not used` : ''}, and $q^*$ lies inside the convex hull of the used rows.` : `Radio mínimo: $\\max_x D = C = ${num(C, 4)}$ bits. Las curvas de las filas usadas ($p^* > 0$) pasan a la vez por $q^*$${unusedAtOpt.length ? `; $q^*$ queda dentro de la curva de $x_${unusedAtOpt[0] + 1}$, que no se usa` : ''}, y $q^*$ cae dentro de la envolvente de las usadas.`,
      }
    : { tone: 'info' as const, text: en ? `The limiting row is $x_${jmax + 1}$: its contour passes through $q$. Move $q$ closer to it and it will decrease, but the others will increase. The minimum of the maximum is $C = ${num(C, 3)}$.` : `Manda la fila $x_${jmax + 1}$: su curva pasa por $q$. Acerca $q$ a ella y bajará, pero las otras subirán. El mínimo del máximo es $C = ${num(C, 3)}$.` };

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={reset}
      hint={en ? "Drag $q$ (magenta) to reduce the radius $\\max_x D$; move the rows too. Select “Move q to center” to see the minimum." : "Arrastra $q$ (magenta) para bajar el radio $\\max_x D$; mueve también las filas. Pulsa «Llevar $q$ al centro» para ver el mínimo."}
      controls={
        <>
          <Segmented
            label={en ? "Number of inputs" : "Número de entradas"}
            value={String(n)}
            onChange={(v) => setN(Number(v))}
            options={[
              { value: '2', label: '2' },
              { value: '3', label: '3' },
              { value: '4', label: '4' },
            ]}
          />
          <Toggle label={en ? "Convex hull of the used rows" : "Envolvente de las filas usadas"} checked={showHull} onChange={setShowHull} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setQ(opt.q.map((v) => (v < 1e-9 ? 0 : v)))} variant="primary">
              {en ? "Move q to center" : "Llevar q al centro"}
            </Button>
            <Button onClick={() => setQ([1 / 3, 1 / 3, 1 / 3])}>{en ? "Uniform q" : "q uniforme"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Radius $\\max_x D(W_x\\,\\|\\,q)$" : "Radio $\\max_x D(W_x\\,\\|\\,q)$"} value={`${num(fq, 4)} bits`} emphasis color="var(--viz-5)" />
          <Readout label={en ? "Capacity $C$ (minimum radius)" : "Capacidad $C$ (radio mínimo)"} value={`${num(C, 4)} bits`} emphasis />
          <Readout label={en ? "Excess over $C$" : "Exceso sobre $C$"} value={`${num(Math.max(0, fq - C), 4)} bits`} />
          {Wn.map((_, i) => (
            <Readout key={i} label={`$D(W_{x_${i + 1}}\\,\\|\\,q)$, $p^*_${i + 1} = ${num(opt.p[i], 3)}$`} value={`${num(Ds[i], 3)} bits`} color={COLS[i]} />
          ))}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.08, 1.08]} y={[-0.08, 0.95]} height={540} grid={false} axes={false} ticks={false} ariaLabel={en ? "Output simplex with channel rows, point q and equal-divergence curves" : "Símplex de salidas con las filas del canal, el punto q y las curvas de igual divergencia"} margin={{ left: 2, right: 2, top: 2, bottom: 2 }}>
        <Landscape region={region} iso={fmax} isoLevels={isoLevels} regionLevel={regionLevel} balls={balls}>
          {showHull && hullPts.length >= 3 && <Polygon points={hullPts} fill="var(--ink)" fillOpacity={0.08} stroke="var(--ink-2)" width={1.25} />}
          {showHull && hullPts.length === 2 && <Curve points={hullPts} color="var(--ink-2)" width={1.75} />}
          {Wn.map((row, i) => (
            <Draggable
              key={i}
              value={fromBary(row)}
              onChange={(pt) => setRows((old) => old.map((v, k) => (k === i ? toDist(pt) : v)))}
              color={COLS[i]}
              r={used[i] ? 8 : 5.5}
              label={`x_${i + 1}`}
              labelOffset={[10, -16]}
              name={en ? `input row x${i + 1}` : `fila de la entrada x${i + 1}`}
              constrain={constrainSimplex}
            />
          ))}
          <PointMark at={qStarXY} color="var(--ink)" r={7.5} hollow />
          <Draggable value={qXY} onChange={(pt) => setQ(toDist(pt))} color="var(--viz-5)" r={7} label="q" labelOffset={[10, 8]} name={en ? "output distribution q" : "distribución de salida q"} constrain={constrainSimplex} />
        </Landscape>
      </Plot>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', flexWrap: 'wrap', margin: '0.45rem 0 0 0.25rem', font: '400 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 20, height: 0, borderTop: '2.4px solid var(--viz-2)' }} aria-hidden="true" />
          <RichText text={en ? "$D(W_x\\,\\|\\,q') = r$ for each row" : "$D(W_x\\,\\|\\,q') = r$ de cada fila"} />
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 20, height: 12, background: 'color-mix(in srgb, var(--viz-5) 22%, transparent)', border: '1px solid var(--viz-5)' }} aria-hidden="true" />
          <RichText text={en ? "region $\\{q' : \\max_x D \\le r\\}$" : "zona $\\{q' : \\max_x D \\le r\\}$"} />
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 11, height: 11, borderRadius: '50%', border: '2px solid var(--ink)' }} aria-hidden="true" />
          <RichText text={en ? "$q^*$ (the center)" : "$q^*$ (el centro)"} />
        </span>
        <RichText text={en ? "Large row = input used ($p^* > 0$)" : "Fila grande = entrada usada ($p^* > 0$)"} />
      </div>
    </Widget>
  );
}
