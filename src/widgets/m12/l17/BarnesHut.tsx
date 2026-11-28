import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend } from '@/widgets/kit';
import { useWidth, num, pct, PanelTitle, SvgText, GROUP_COLORS, linearTicks } from './lib';
import { EMB } from './embedding';
import { DIGIT_LABELS } from './digits';
import { buildTree, query, exact } from './bh';

/*
  Interactivo 6 de m12-l17: Barnes-Hut.
  Pregunta: ¿cuánto cuesta y cuánto error mete aproximar la repulsión con un cuadrárbol?
  Modelo explícito: la incrustación de 250 dígitos de embedding.ts (salida del algoritmo de la lección). Para cada punto i se
  calcula el numerador de la fuerza repulsiva con núcleo de Cauchy, F_i = Σ_j u_ij² (y_i − y_j), u = 1/(1 + d²), de dos
  maneras: exacta (249 sumandos) y con el cuadrárbol (una celda se resume si lado / distancia al centro de masa < θ). Las
  curvas recorren θ de 0 a 1.5 sobre los 250 puntos; el error es ‖F̃ − F‖ / ‖F‖ y se promedia sobre puntos.
*/

const Y = EMB;
const N = Y.length;
const LAB = Array.from(DIGIT_LABELS, Number);
const TREE = buildTree(Y);
const THETAS = Array.from({ length: 16 }, (_, k) => k * 0.1);

let EXACT: { fx: number; fy: number; Z: number }[] | null = null;
const exacts = () => (EXACT ??= Y.map((_, i) => exact(Y, i)));
const curveCache = new Map<number, { cnt: number; err: number }>();
function stat(theta: number) {
  const key = Math.round(theta * 1000);
  let s = curveCache.get(key);
  if (!s) {
    const ex = exacts();
    let c = 0;
    let e = 0;
    for (let i = 0; i < N; i++) {
      const q = query(TREE, Y, i, theta);
      c += q.count / N;
      e += Math.hypot(q.fx - ex[i].fx, q.fy - ex[i].fy) / Math.hypot(ex[i].fx, ex[i].fy) / N;
    }
    s = { cnt: c, err: e };
    curveCache.set(key, s);
  }
  return s;
}

export default function BarnesHut({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [theta, setTheta] = useState(0.5);
  const [sel, setSel] = useState(40);

  const W = Math.max(260, w);
  const two = W >= 560;
  const pw = two ? Math.floor(W * 0.56) : W;
  const ph = Math.round(pw * 0.9);
  const cw = two ? W - pw - 12 : W;

  const xs = Y.map((p) => p[0]);
  const ys = Y.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const k = Math.min((pw - 16) / (x1 - x0), (ph - 16) / (y1 - y0));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const sx = (v: number) => r2(pw / 2 + (v - (x0 + x1) / 2) * k);
  const sy = (v: number) => r2(ph / 2 - (v - (y0 + y1) / 2) * k);

  const q = useMemo(() => query(TREE, Y, sel, theta, true), [sel, theta]);
  const ex = exacts()[sel];
  const errSel = Math.hypot(q.fx - ex.fx, q.fy - ex.fy) / Math.hypot(ex.fx, ex.fy);
  const all = useMemo(() => stat(theta), [theta]);
  const curves = useMemo(() => THETAS.map((t) => ({ t, ...stat(t) })), []);

  // mini gráficos
  const ch = Math.round(Math.min(150, cw * 0.5));
  const mL = 34;
  const mB = 22;
  const cx = (t: number) => r2(mL + (t / 1.5) * (cw - mL - 8));
  const cmax = N - 1;
  const cy1 = (v: number) => r2(ch - mB - (v / cmax) * (ch - mB - 8));
  const emax = Math.max(...curves.map((c) => c.err)) * 1.05;
  const cy2 = (v: number) => r2(ch - mB - (v / emax) * (ch - mB - 8));
  const path = (f: (c: (typeof curves)[number]) => number) => curves.map((c, i) => `${i ? 'L' : 'M'}${cx(c.t)},${f(c)}`).join('');
  const eT = linearTicks(0, emax, 3);

  return (
    <Widget
      onReset={() => {
        setTheta(0.5);
        setSel(40);
      }}
      hint={en ? "Click a point. Boxes are quadtree cells replacing their points by their center of mass; points summed individually are orange." : "Pulsa un punto. Las cajas son las celdas del cuadrárbol que sustituyen a todos sus puntos por su centro de masa; los puntos sueltos que se suman uno a uno se ven en naranja."}
      controls={<Slider label={en ? "Threshold $\\theta$ (0 = exact)" : "Umbral $\\theta$ (0 = exacto)"} value={theta} min={0} max={1.5} step={0.05} onChange={setTheta} format={(v) => num(v, 2)} />}
      readouts={
        <>
          <Readout label={en ? "Interactions for selected point" : "Interacciones del punto elegido"} value={`${q.count} ${en ? "of" : "de"} ${N - 1}`} emphasis />
          <Readout label={en ? "Relative error of its repulsive force" : "Error relativo de su fuerza repulsiva"} value={pct(errSel, 2)} />
          <Readout label={en ? "Mean interactions (250 points)" : "Interacciones medias (250 puntos)"} value={num(all.cnt, 1)} />
          <Readout label={en ? "Mean relative error" : "Error relativo medio"} value={pct(all.err, 2)} />
        </>
      }
      layout="bottom"
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: two ? `${pw}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Cells used for the selected point" : "Celdas usadas para el punto elegido"} />
          <svg viewBox={`0 0 ${pw} ${ph}`} width={pw} height={ph} role="img" aria-label={en ? "Barnes–Hut quadtree on the 250-digit embedding" : "Cuadrárbol de Barnes-Hut sobre la incrustación de 250 dígitos"} style={{ display: 'block', maxWidth: '100%' }}>
            <rect x={0.5} y={0.5} width={pw - 1} height={ph - 1} fill="none" stroke="var(--viz-grid)" />
            {q.cells.map((c, i) =>
              c.kids !== null || c.n > 1 ? (
                <rect key={i} x={sx(c.cx - c.half)} y={sy(c.cy + c.half)} width={r2(2 * c.half * k)} height={r2(2 * c.half * k)} fill="var(--viz-5)" fillOpacity={0.12} stroke="var(--viz-5)" strokeWidth={1} />
              ) : null,
            )}
            {Y.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={i === sel ? 5 : 2.4} fill={i === sel ? 'var(--viz-2)' : GROUP_COLORS[LAB[i]]} stroke={i === sel ? 'var(--ink)' : 'none'} strokeWidth={1.5} opacity={0.85} onClick={() => setSel(i)} style={{ cursor: 'pointer' }} />
            ))}
            {q.cells.map((c, i) => (c.kids === null && c.n === 1 ? <circle key={`s${i}`} cx={sx(c.mx)} cy={sy(c.my)} r={3.4} fill="none" stroke="var(--viz-2)" strokeWidth={1.2} /> : null))}
            {q.cells.map((c, i) => (c.kids !== null || c.n > 1 ? <circle key={`m${i}`} cx={sx(c.mx)} cy={sy(c.my)} r={2.2} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={0.8} /> : null))}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Interactions per point versus $\\theta$" : "Interacciones por punto frente a $\\theta$"} />
          <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" aria-label={en ? "Mean interactions per point versus theta" : "Interacciones medias por punto según theta"} style={{ display: 'block', maxWidth: '100%' }}>
            {[0, 100, 200].map((v) => (
              <g key={v}>
                <line x1={mL} x2={cw - 8} y1={cy1(v)} y2={cy1(v)} stroke="var(--viz-grid)" />
                <SvgText x={mL - 5} y={cy1(v) + 3.5} anchor="end" weight={500} size={10.5}>{String(v)}</SvgText>
              </g>
            ))}
            {[0, 0.5, 1, 1.5].map((t) => (
              <SvgText key={t} x={cx(t)} y={ch - mB + 14} anchor="middle" weight={500} size={10.5}>{String(t)}</SvgText>
            ))}
            <path d={path((c) => cy1(c.cnt))} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
            <circle cx={cx(theta)} cy={cy1(all.cnt)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.4} />
          </svg>
          <PanelTitle text={en ? "Mean relative repulsive-force error versus $\\theta$" : "Error relativo medio de la fuerza repulsiva frente a $\\theta$"} />
          <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" aria-label={en ? "Mean error versus theta" : "Error medio según theta"} style={{ display: 'block', maxWidth: '100%' }}>
            {eT.map((t) => (
              <g key={t.v}>
                <line x1={mL} x2={cw - 8} y1={cy2(t.v)} y2={cy2(t.v)} stroke="var(--viz-grid)" />
                <SvgText x={mL - 5} y={cy2(t.v) + 3.5} anchor="end" weight={500} size={10.5}>{`${Math.round(t.v * 100)} %`}</SvgText>
              </g>
            ))}
            {[0, 0.5, 1, 1.5].map((t) => (
              <SvgText key={t} x={cx(t)} y={ch - mB + 14} anchor="middle" weight={500} size={10.5}>{String(t)}</SvgText>
            ))}
            <path d={path((c) => cy2(c.err))} fill="none" stroke="var(--viz-8)" strokeWidth={2} />
            <circle cx={cx(theta)} cy={cy2(all.err)} r={4.5} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1.4} />
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'cell summarized by its center of mass' : 'celda resumida por su centro de masa'), color: 'var(--viz-5)', kind: 'area' },
          { label: (en ? 'point summed individually' : 'punto sumado individualmente'), color: 'var(--viz-2)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
