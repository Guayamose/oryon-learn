import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Plot, Arrow, Draggable, Parametric, Slider, Toggle, Readout, Callout, Legend, RichText, ROLE, type Vec2 } from '@/widgets/kit';
import { num, panelTitle, prefersReducedMotion, r6, svgText, useMounted, useNarrow } from './lib';
import { BarEditor, MatrixHeat, type BarGeom } from './parts';

/*
  Interactivo 4 de m02-l23: rotaciones que solo ven la distancia.
  Pregunta: ¿por qué la puntuación entre una consulta en la posición m y una clave en la posición n depende solo de n − m?
  Un vector de dimensión 4 se parte en dos planos que giran, con frecuencias θ₁ y θ₂, un ángulo (posición × θ).
  Al desplazar a la vez las dos posiciones, los ángulos entre q y k no cambian y el producto escalar tampoco: la
  matriz de puntuaciones entre posiciones es de Toeplitz.
*/

const P = 12; // posiciones 0..11
const rot = (v: Vec2, a: number): Vec2 => [r6(Math.cos(a) * v[0] - Math.sin(a) * v[1]), r6(Math.sin(a) * v[0] + Math.cos(a) * v[1])];
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const DEG = 180 / Math.PI;
/** ángulo en (−180°, 180°] */
const wrapDeg = (d: number) => {
  let r = ((d + 180) % 360 + 360) % 360 - 180;
  if (r === -180) r = 180;
  return r;
};

const Q0: Vec2[] = [
  [1.35, 0.35],
  [0.75, 1.15],
];
const K0: Vec2[] = [
  [1.0, 0.95],
  [1.2, -0.35],
];
const TH0 = [0.8, 0.2];

export default function RopeRelativePositions({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [theta, setTheta] = useState<number[]>(TH0);
  const [q0, setQ0] = useState<Vec2[]>(Q0);
  const [k0, setK0] = useState<Vec2[]>(K0);
  const [m0, setM0] = useState(2);
  const [n0, setN0] = useState(5);
  const [shift, setShift] = useState(0);
  const [auto, setAuto] = useState(false);
  const [dir, setDir] = useState(1);
  const narrow = useNarrow();
  // el Arrow del kit escribe coordenadas sin redondear (hypot/atan2) y el último bit difiere entre servidor y
  // navegador; se dibujan solo tras la hidratación
  const mounted = useMounted();

  const lo =-Math.min(m0, n0);
  const hi = P - 1 - Math.max(m0, n0);
  const s = Math.min(hi, Math.max(lo, shift));
  const m = m0 + s;
  const n = n0 + s;

  // el desplazamiento automático rebota entre los extremos
  useEffect(() => {
    if (!auto || prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      setShift((cur) => {
        const c = Math.min(hi, Math.max(lo, cur));
        let d = dir;
        if (c + d > hi || c + d < lo) {
          d = -d;
          setDir(d);
        }
        return c + d;
      });
    }, 850);
    return () => window.clearInterval(id);
  }, [auto, hi, lo, dir]);

  const score = (mm: number, nn: number) => [0, 1].reduce((acc, p) => acc + dot(rot(q0[p], mm * theta[p]), rot(k0[p], nn * theta[p])), 0);
  const planeScore = (p: number, mm: number, nn: number) => dot(rot(q0[p], mm * theta[p]), rot(k0[p], nn * theta[p]));

  const T = useMemo(() => Array.from({ length: P }, (_, i) => Array.from({ length: P }, (_, j) => score(i, j))), [theta, q0, k0]); // eslint-disable-line react-hooks/exhaustive-deps
  const diagCells: [number, number][] = [];
  for (let i = 0; i < P; i++) {
    const j = i + (n - m);
    if (j >= 0 && j < P) diagCells.push([i, j]);
  }
  const lagVals = useMemo(
    () =>
      Array.from({ length: 2 * P - 1 }, (_, i) => {
        const d = i - (P - 1);
        return d >= 0 ? score(0, d) : score(-d, 0);
      }),
    [theta, q0, k0], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const lagMax = Math.max(1, ...lagVals.map(Math.abs));

  const sNow = score(m, n);
  const sRef = score(m0, n0);
  const planeNow = [planeScore(0, m, n), planeScore(1, m, n)];

  const reset = () => {
    setTheta(TH0);
    setQ0(Q0);
    setK0(K0);
    setM0(2);
    setN0(5);
    setShift(0);
    setAuto(false);
  };

  const planeView = (p: number) => {
    const qm = rot(q0[p], m * theta[p]);
    const kn = rot(k0[p], n * theta[p]);
    const aq = Math.atan2(qm[1], qm[0]);
    const ak = Math.atan2(kn[1], kn[0]);
    const delta = wrapDeg((ak - aq) * DEG);
    const rArc = 0.55 + 0.12 * p;
    const span = ((((ak - aq + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI; // ángulo más corto de q a k
    return (
      <div key={p} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={english ? `Plane ${p + 1}: rotates $${num(theta[p], 2)}$ rad per position, $\\delta_${p + 1} = ${num(delta, 1)}°$` : `Plano ${p + 1}: gira $${num(theta[p], 2)}$ rad por posición, $\\delta_${p + 1} = ${num(delta, 1)}°$`} />
        </div>
        <Plot x={[-2.1, 2.1]} y={[-2.1, 2.1]} height={narrow ? 230 : 250} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={english ? `Plane ${p + 1}: query and key rotate by position` : `Plano ${p + 1}: la consulta y la clave giran según su posición`}>
          <Parametric f={(a) => [Math.cos(a) * Math.hypot(...q0[p]), Math.sin(a) * Math.hypot(...q0[p])]} t={[0, 2 * Math.PI]} color={ROLE.u} width={1} opacity={0.22} dashed />
          <Parametric f={(a) => [Math.cos(a) * Math.hypot(...k0[p]), Math.sin(a) * Math.hypot(...k0[p])]} t={[0, 2 * Math.PI]} color={ROLE.v} width={1} opacity={0.22} dashed />
          <Parametric f={(a) => [rArc * Math.cos(aq + span * a), rArc * Math.sin(aq + span * a)]} t={[0, 1]} color="var(--ink-2)" width={1.75} />
          {mounted && <Arrow to={qm} color={ROLE.u} width={2.75} />}
          {mounted && <Arrow to={kn} color={ROLE.v} width={2.75} />}
          <Draggable
            value={qm}
            onChange={(v) => setQ0((prev) => prev.map((c, i) => (i === p ? rot(v, -m * theta[p]) : c)))}
            color={ROLE.u}
            r={7}
            label="\vb{q}"
            labelOffset={[qm[0] >= 0 ? 12 : -26, qm[1] >= 0 ? -8 : 14]}
            name={english ? `query q in plane ${p + 1}` : `consulta q en el plano ${p + 1}`}
            constrain={(v) => [Math.max(-2, Math.min(2, v[0])), Math.max(-2, Math.min(2, v[1]))]}
          />
          <Draggable
            value={kn}
            onChange={(v) => setK0((prev) => prev.map((c, i) => (i === p ? rot(v, -n * theta[p]) : c)))}
            color={ROLE.v}
            r={7}
            label="\vb{k}"
            labelOffset={[kn[0] >= 0 ? 12 : -26, kn[1] >= 0 ? -8 : 14]}
            name={english ? `key k in plane ${p + 1}` : `clave k en el plano ${p + 1}`}
            constrain={(v) => [Math.max(-2, Math.min(2, v[0])), Math.max(-2, Math.min(2, v[1]))]}
          />
        </Plot>
      </div>
    );
  };

  const lagFront = (g: BarGeom) => {
    const d = n - m;
    const idx = d + (P - 1);
    return <circle cx={g.sx(idx)} cy={g.sy(lagVals[idx])} r={7} fill="none" stroke="var(--accent)" strokeWidth={2} />;
  };
  const lagLabel = (i: number) => {
    const d = i - (P - 1);
    return d % 4 === 0 ? String(d).replace('-', '−') : '';
  };

  const grid2: CSSProperties = { display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.7rem 1rem', alignItems: 'start' };
  const same = Math.abs(sNow - sRef) < 1e-9;

  return (
    <Widget
      onReset={reset}
      hint={english ? String.raw`Drag the tips of $\vb{q}$ and $\vb{k}$ in each plane. Move positions and then **shift both together**: their angles and score stay fixed.` : String.raw`Arrastra las puntas de $\vb{q}$ y $\vb{k}$ en cada plano. Mueve las posiciones y después **desplaza las dos a la vez**: los ángulos entre ellos y la puntuación no cambian.`}
      controls={
        <>
          <Slider label={english ? 'Query position $m$' : 'Posición de la consulta $m$'} value={m0} min={0} max={P - 1} step={1} onChange={(v) => { setM0(v); setShift(0); }} format={(v) => String(v)} color={ROLE.u} />
          <Slider label={english ? 'Key position $n$' : 'Posición de la clave $n$'} value={n0} min={0} max={P - 1} step={1} onChange={(v) => { setN0(v); setShift(0); }} format={(v) => String(v)} color={ROLE.v} />
          <Slider label={english ? 'Shift both together' : 'Desplazar las dos a la vez'} value={s} min={lo} max={hi} step={1} onChange={setShift} format={(v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0')} color="var(--accent)" />
          <Toggle label={english ? 'Shift automatically' : 'Desplazar automáticamente'} checked={auto} onChange={setAuto} />
          <Slider label={english ? String.raw`Frequency $\theta_1$ (rad)` : String.raw`Frecuencia $\theta_1$ (rad)`} value={theta[0]} min={0.05} max={1.5} step={0.05} onChange={(v) => setTheta([v, theta[1]])} format={(v) => num(v, 2)} />
          <Slider label={english ? String.raw`Frequency $\theta_2$ (rad)` : String.raw`Frecuencia $\theta_2$ (rad)`} value={theta[1]} min={0.05} max={1.5} step={0.05} onChange={(v) => setTheta([theta[0], v])} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Positions $(m, n)$ and distance $n - m$' : 'Posiciones $(m, n)$ y distancia $n - m$'} value={`(${m}, ${n}),  ${n - m < 0 ? '−' : ''}${Math.abs(n - m)}`} />
          <Readout label={english ? String.raw`Score $\vb{q}_m\T\vb{k}_n$` : String.raw`Puntuación $\vb{q}_m\T\vb{k}_n$`} value={num(sNow, 3)} emphasis />
          <Readout label={english ? 'Plane 1 + plane 2 contributions' : 'Aportación del plano 1 + plano 2'} value={`${num(planeNow[0], 2)} + ${num(planeNow[1], 2)}`} />
          <Readout label={`${english ? 'Unshifted score' : 'Puntuación sin desplazar'} $(${m0}, ${n0})$`} value={num(sRef, 3)} />
          <Callout tone={same ? 'good' : 'info'}>
            <RichText text={english ? (same ? 'Same $n - m$, same score: $\\mat{R}_m\\T\\mat{R}_n = \\mat{R}_{n-m}$.' : 'You changed distance $n - m$, and with it the angles and score.') : (same ? 'Mismo $n - m$, misma puntuación: $\\mat{R}_m\\T\\mat{R}_n = \\mat{R}_{n-m}$.' : 'Has cambiado la distancia $n - m$, y con ella los ángulos y la puntuación.')} />
          </Callout>
        </>
      }
    >
      <div style={grid2}>{[0, 1].map(planeView)}</div>
      <div style={{ ...grid2, marginTop: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? 'Scores between positions: row $m$, column $n$. Each diagonal is constant (Toeplitz matrix; blue positive, orange negative)' : 'Puntuaciones entre posiciones: fila $m$, columna $n$. Cada diagonal es constante (matriz de Toeplitz; azul positivo, naranja negativo)'} />
          </div>
          <MatrixHeat M={T} maxCell={24} hiRows={[m]} hiCols={[n]} outline={diagCells} rowLabel={(i) => String(i)} colLabel={(j) => String(j)} ariaLabel={english ? 'Position score matrix; diagonals are constant' : 'Matriz de puntuaciones entre posiciones; las diagonales son constantes'} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={english ? 'Score as a function of distance $d = n - m$ (first Toeplitz row and column)' : 'La puntuación como función de la distancia $d = n - m$ (la primera fila y columna de la Toeplitz)'} />
          </div>
          <BarEditor locale={locale} values={lagVals} domain={[-lagMax * 1.1, lagMax * 1.1]} height={narrow ? 140 : 170} color={ROLE.w} tickLabel={lagLabel} ariaLabel={english ? 'Score by distance between positions' : 'Puntuación según la distancia entre posiciones'} front={lagFront} />
          <div style={{ ...svgText, marginTop: '0.2rem', fontSize: 12 }}>
            <RichText text={english ? String.raw`With $\vb{q}$ and $\vb{k}$ fixed at every position, only the angle changes: $d\theta_p$ plus a constant.` : String.raw`Con $\vb{q}$ y $\vb{k}$ iguales en todas las posiciones, solo cambia el ángulo, que es $d\theta_p$ más una constante.`} />
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'query $\\vb{q}_m = \\mat{R}_m\\vb{q}$' : 'consulta $\\vb{q}_m = \\mat{R}_m\\vb{q}$', color: ROLE.u, kind: 'arrow' },
            { label: english ? 'key $\\vb{k}_n = \\mat{R}_n\\vb{k}$' : 'clave $\\vb{k}_n = \\mat{R}_n\\vb{k}$', color: ROLE.v, kind: 'arrow' },
            { label: english ? 'angle $\\delta_p$ between them' : 'ángulo $\\delta_p$ entre ellas', color: 'var(--ink-2)', kind: 'line' },
            { label: english ? 'current position' : 'posición actual', color: 'var(--accent)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
