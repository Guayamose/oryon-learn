import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, scaleOf, SvgText, rng, minus } from './lib';
import { localWeights } from './core';

/*
  Interactivo 1 de m12-l16: los pesos de LLE no ven rotaciones.
  Pregunta: ¿qué transformaciones del vecindario dejan iguales los pesos de reconstrucción y por qué hace falta Σ w = 1?
  Modelo explícito: una nube fija de 14 puntos en el plano (rng(11)); el punto elegido se reconstruye con sus k vecinos
  más cercanos resolviendo (C + r I) w = 1 y normalizando (r = reg · tr C, como sklearn). La transformación es
  x ↦ s R(θ) x + b aplicada a toda la nube; los pesos se recalculan desde cero sobre los puntos transformados.
  Sin la restricción, los pesos son los de mínimos cuadrados sin restricción con la misma regularización relativa.
*/

type P = [number, number];
const N_PTS = 14;
const BASE: P[] = (() => {
  const r = rng(11);
  const out: P[] = [];
  while (out.length < N_PTS) {
    const p: P = [3.2 * (r.uniform() - 0.5), 2.6 * (r.uniform() - 0.5)];
    if (out.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.55)) out.push(p);
  }
  return out;
})();
const SEL0 = BASE.reduce((b, p, i) => (Math.hypot(p[0], p[1]) < Math.hypot(BASE[b][0], BASE[b][1]) ? i : b), 0);
const INIT = { theta: 40, scale: 1.3, tx: 0.8, ty: 0.4, k: 4 as 2 | 3 | 4 | 5, sumOne: true, lreg: -3 };
const K_OPTS = ['2', '3', '4', '5'] as const;
type KS = (typeof K_OPTS)[number];
const XW = 4.6;
const YW = 3.4;

export default function LleWeights({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [pts, setPts] = useState<P[]>(BASE);
  const [sel, setSel] = useState(SEL0);
  const [theta, setTheta] = useState(INIT.theta);
  const [scale, setScale] = useState(INIT.scale);
  const [tx, setTx] = useState(INIT.tx);
  const [ty, setTy] = useState(INIT.ty);
  const [k, setK] = useState<2 | 3 | 4 | 5>(INIT.k);
  const [sumOne, setSumOne] = useState(INIT.sumOne);
  const [lreg, setLreg] = useState(INIT.lreg);
  const drag = useRef<{ i: number; x: number; y: number; moved: boolean } | null>(null);

  const W = Math.max(260, w);
  const H = narrow ? 300 : 440;
  const ux = Math.min((W - 20) / (2 * XW), (H - 20) / (2 * YW));
  const sx = scaleOf(-XW, XW, W / 2 - XW * ux, W / 2 + XW * ux);
  const sy = scaleOf(-YW, YW, H / 2 + YW * ux, H / 2 - YW * ux);

  const th = (theta * Math.PI) / 180;
  const T = (p: P): P => [scale * (Math.cos(th) * p[0] - Math.sin(th) * p[1]) + tx, scale * (Math.sin(th) * p[0] + Math.cos(th) * p[1]) + ty];
  const Tinv = (q: P): P => {
    const a = (q[0] - tx) / scale;
    const b = (q[1] - ty) / scale;
    return [Math.cos(th) * a + Math.sin(th) * b, -Math.sin(th) * a + Math.cos(th) * b];
  };
  const isId = Math.abs(theta) < 1e-9 && Math.abs(scale - 1) < 1e-9 && Math.abs(tx) < 1e-9 && Math.abs(ty) < 1e-9;

  const nb = useMemo(
    () =>
      pts
        .map((p, i) => [Math.hypot(p[0] - pts[sel][0], p[1] - pts[sel][1]), i] as [number, number])
        .filter(([, i]) => i !== sel)
        .sort((a, b) => a[0] - b[0])
        .slice(0, k)
        .map(([, i]) => i),
    [pts, sel, k],
  );
  const reg = Math.pow(10, lreg);
  const before = localWeights(pts[sel], nb.map((i) => pts[i]), reg, sumOne);
  const tp = pts.map(T);
  const after = localWeights(tp[sel], nb.map((i) => tp[i]), reg, sumOne);
  const dmax = Math.max(...before.w.map((v, j) => Math.abs(v - after.w[j])));
  const cEig = before.gramEig;
  const rankC = cEig.filter((v) => v > 1e-9 * Math.max(...cEig)).length;
  const wsum = after.w.reduce((a, b) => a + b, 0);
  const maxAbs = Math.max(...after.w.map(Math.abs), 1e-9);

  const toWorld = (e: PointerEvent<SVGSVGElement>): P => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    return [((px - W / 2) / ux), -((py - H / 2) / ux)];
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    const q = toWorld(e);
    let best = -1;
    let bd = Infinity;
    tp.forEach((p, i) => {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]) * ux;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0 && bd < 18) {
      drag.current = { i: best, x: e.clientX, y: e.clientY, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    d.moved = true;
    const q = toWorld(e);
    const qc: P = [Math.max(-XW, Math.min(XW, q[0])), Math.max(-YW, Math.min(YW, q[1]))];
    const b = Tinv(qc);
    setPts((old) => old.map((p, i) => (i === d.i ? b : p)));
  };
  const up = () => {
    const d = drag.current;
    if (d && !d.moved) setSel(d.i);
    drag.current = null;
  };

  const reset = () => {
    setPts(BASE);
    setSel(SEL0);
    setTheta(INIT.theta);
    setScale(INIT.scale);
    setTx(INIT.tx);
    setTy(INIT.ty);
    setK(INIT.k);
    setSumOne(INIT.sumOne);
    setLreg(INIT.lreg);
  };

  const wTxt = (v: number) => minus(num(v, 3));
  let msg: string;
  if (!sumOne && !isId && dmax > 1e-6)
    msg = `Sin $\\sum_j w_j = 1$ los pesos cambian con la transformación (hasta ${num(dmax, 3)}): el residuo $\\vb{x}_i - \\sum_j w_j\\vb{x}_j$ arrastra un término $(1 - \\sum_j w_j)\\,\\vb{b}$ que la traslación no deja igual. Pon la traslación a cero: con giro y escala solos vuelven a coincidir.`;
  else if (k === 2)
    msg = `Con $k = 2$ la reconstrucción es la proyección de $\\vb{x}_i$ sobre la recta de sus dos vecinos: error ${num(after.err, 4)}. Los pesos siguen siendo iguales antes y después de transformar.`;
  else if (k === 3)
    msg = `Con $k = 3 = D + 1$ en el plano, la reconstrucción es exacta: los pesos son las coordenadas baricéntricas de $\\vb{x}_i$ respecto a sus tres vecinos (negativas si queda fuera del triángulo). $C$ ya es singular (rango ${rankC}), pero la solución con $\\sum_j w_j = 1$ es única.`;
  else
    msg = `Con $k = ${k} > D + 1 = 3$ hay infinitas combinaciones exactas: $C$ tiene rango ${rankC} de ${k} y la regularización elige una. Sube $r$ y mira cómo los pesos tienden a $1/k$ y el error crece.`;

  if (en) {
    if (!sumOne && !isId && dmax > 1e-6) msg = 'Without the sum-to-one constraint, weights change under the transform (up to ' + num(dmax, 3) + '): translation adds (1 − Σwⱼ)b to the residual. Set translation to zero: rotation and scale alone preserve the weights.';
    else if (k === 2) msg = 'With k = 2, reconstruction is projection onto the line through the two neighbors: error ' + num(after.err, 4) + '. Weights remain the same before and after transformation.';
    else if (k === 3) msg = 'With k = 3 = D + 1 in the plane, reconstruction is exact: weights are barycentric coordinates relative to the three neighbors (negative outside the triangle). C is singular (rank ' + rankC + '), but the sum-to-one solution is unique.';
    else msg = 'With k = ' + k + ' > D + 1 = 3, infinitely many exact combinations exist: C has rank ' + rankC + ' of ' + k + ' and regularization chooses one. Increase r to see weights approach 1/k and error grow.';
  }

  return (
    <Widget
      onReset={reset}
      hint={en ? "Click a point to reconstruct it and drag any point to move the original cloud. Sliders transform the whole cloud." : "Pulsa un punto para reconstruirlo y arrastra cualquiera para mover la nube original. Los deslizadores transforman toda la nube."}
      controls={
        <>
          <Segmented label={en ? "Neighbors $k$" : "Vecinos $k$"} value={String(k) as KS} options={K_OPTS.map((v) => ({ value: v, label: v }))} onChange={(v) => setK(Number(v) as 2 | 3 | 4 | 5)} />
          <Slider label={en ? "Rotation $\\theta$" : "Giro $\\theta$"} value={theta} min={-180} max={180} step={1} onChange={setTheta} format={(v) => `${minus(String(v))}°`} />
          <Slider label={en ? "Scale $s$" : "Escala $s$"} value={scale} min={0.5} max={1.6} step={0.01} onChange={setScale} format={(v) => num(v, 2)} />
          <Slider label={en ? "Translation $b_1$" : "Traslación $b_1$"} value={tx} min={-1} max={1} step={0.05} onChange={setTx} format={(v) => minus(num(v, 2))} />
          <Slider label={en ? "Translation $b_2$" : "Traslación $b_2$"} value={ty} min={-1} max={1} step={0.05} onChange={setTy} format={(v) => minus(num(v, 2))} />
          <Slider label={en ? "Regularization $\\log_{10}(r / \\operatorname{tr} C)$" : "Regularización $\\log_{10}(r / \\operatorname{tr} C)$"} value={lreg} min={-6} max={1} step={0.1} onChange={setLreg} format={(v) => minus(num(v, 1))} />
          <Toggle label={en ? "Constraint $\\sum_j w_j = 1$" : "Restricción $\\sum_j w_j = 1$"} checked={sumOne} onChange={setSumOne} />
        </>
      }
      readouts={
        <>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.8rem', color: 'var(--ink-2)' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', fontWeight: 600, padding: '0 0.3rem' }}>vecino</th>
                  <th style={{ textAlign: 'right', fontWeight: 600, padding: '0 0.3rem' }}>w antes</th>
                  <th style={{ textAlign: 'right', fontWeight: 600, padding: '0 0.3rem' }}>w después</th>
                </tr>
              </thead>
              <tbody>
                {nb.map((i, j) => (
                  <tr key={i}>
                    <td style={{ padding: '0 0.3rem' }}>{j + 1}</td>
                    <td style={{ textAlign: 'right', padding: '0 0.3rem' }}>{wTxt(before.w[j])}</td>
                    <td style={{ textAlign: 'right', padding: '0 0.3rem', color: Math.abs(before.w[j] - after.w[j]) > 1e-6 ? 'var(--viz-8)' : undefined }}>{wTxt(after.w[j])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Readout label={en ? "Largest weight change" : "Mayor cambio de un peso"} value={dmax < 1e-8 ? '≈ 0' : num(dmax, 4)} color={dmax < 1e-8 ? 'var(--viz-3)' : 'var(--viz-8)'} emphasis />
          <Readout label="$\sum_j w_j$" value={num(wsum, 4)} />
          <Readout label={en ? "Error $\\varepsilon_i$ after transformation" : "Error $\\varepsilon_i$ tras transformar"} value={after.err < 1e-12 ? '0' : num(after.err, 4)} />
          <Readout label={en ? "Rank of $C$ (unregularized)" : "Rango de $C$ (sin regularizar)"} value={`${rankC} ${en ? "of" : "de"} ${k}`} />
          <Callout tone={!sumOne && dmax > 1e-6 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Transformed cloud $s\\,\\mat{R}_\\theta\\vb{x} + \\vb{b}$ (points) and original (gray)` : `Nube transformada $s\\,\\mat{R}_\\theta\\vb{x} + \\vb{b}$ (puntos) y original (gris)`} />
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          aria-label={en ? "LLE neighborhood with reconstruction weights" : "Vecindario de LLE con pesos de reconstrucción"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'pointer' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={up}
        >
          <line x1={sx(-XW)} x2={sx(XW)} y1={sy(0)} y2={sy(0)} stroke="var(--viz-grid)" />
          <line x1={sx(0)} x2={sx(0)} y1={sy(-YW)} y2={sy(YW)} stroke="var(--viz-grid)" />
          {!isId &&
            pts.map((p, i) => (
              <circle key={`g${i}`} cx={sx(p[0])} cy={sy(p[1])} r={i === sel ? 4.5 : 3} fill="var(--ink-3)" opacity={0.35} />
            ))}
          {!isId && (
            <line x1={sx(pts[sel][0])} y1={sy(pts[sel][1])} x2={sx(tp[sel][0])} y2={sy(tp[sel][1])} stroke="var(--ink-3)" strokeDasharray="3 4" opacity={0.6} />
          )}
          {nb.map((i, j) => {
            const v = after.w[j];
            return (
              <line
                key={`e${i}`}
                x1={sx(tp[sel][0])}
                y1={sy(tp[sel][1])}
                x2={sx(tp[i][0])}
                y2={sy(tp[i][1])}
                stroke={v >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'}
                strokeWidth={Math.round((1 + 5 * Math.abs(v) / maxAbs) * 100) / 100}
                strokeDasharray={v >= 0 ? undefined : '6 4'}
                opacity={0.75}
              />
            );
          })}
          {tp.map((p, i) => (
            <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={i === sel ? 7 : nb.includes(i) ? 6 : 4.5} fill={i === sel ? 'var(--viz-2)' : nb.includes(i) ? 'var(--viz-1)' : 'var(--ink-3)'} stroke="var(--viz-surface)" strokeWidth={1.5} />
          ))}
          {(() => {
            const rx = sx(after.rec[0]);
            const ry = sy(after.rec[1]);
            return (
              <g stroke="var(--viz-5)" strokeWidth={2}>
                <line x1={rx - 10} x2={rx + 10} y1={ry - 10} y2={ry + 10} />
                <line x1={rx - 10} x2={rx + 10} y1={ry + 10} y2={ry - 10} />
              </g>
            );
          })()}
          {nb.map((i, j) => {
            const dx = tp[i][0] - tp[sel][0];
            const dy = tp[i][1] - tp[sel][1];
            const L = Math.hypot(dx, dy) || 1;
            return (
              <SvgText key={`t${i}`} x={sx(tp[i][0]) + (12 * dx) / L} y={sy(tp[i][1]) - (12 * dy) / L + 4} anchor={dx >= 0 ? 'start' : 'end'} color={after.w[j] >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'}>
                {`${j + 1}: ${wTxt(after.w[j])}`}
              </SvgText>
            );
          })}
        </svg>
      </div>
      <Legend
        items={[
          { label: (en ? 'reconstructed point $\\vb{x}_i$' : 'punto reconstruido $\\vb{x}_i$'), color: 'var(--viz-2)', kind: 'dot' },
          { label: (en ? 'neighbors (thickness: $|w_j|$)' : 'vecinos (grosor: $|w_j|$)'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? 'negative weight' : 'peso negativo'), color: 'var(--viz-8)', kind: 'dash' },
          { label: (en ? 'reconstruction $\\sum_j w_j\\vb{x}_j$' : 'reconstrucción $\\sum_j w_j\\vb{x}_j$'), color: 'var(--viz-5)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
