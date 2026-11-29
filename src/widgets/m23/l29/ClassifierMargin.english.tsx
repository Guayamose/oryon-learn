import { useMemo, useState } from 'react';
import { Widget, Plot, Slider, Readout, Legend, Button, InfiniteLine, usePlot, rng, pct, num, r2, type Vec2 } from '@/widgets/kit';
import { Phi, PhiInv, COLOR } from './lib';

/*
  Interactivo 4 de m23-l29: exactitud estática frente a atacante adaptativo.
  Modelo explícito descrito en la lección: textos legítimos ~ N(0, I) e inyecciones ~ N(d w, I) en un plano de
  características, con d = 2 z_{0.99} para que el detector lineal óptimo acierte el 99 % en el conjunto estático.
  El atacante adaptativo puede mover cada inyección una distancia ε (reescribirla sin cambiar su objetivo).
  Las lecturas son exactas (fórmulas normales) y los puntos, una muestra con semilla fija.
*/

const Z99 = PhiInv(0.99);
const D = 2 * Z99;
const W: Vec2 = [0.8, 0.6];
const N = 150;

function muestra() {
  const g = rng(29);
  const leg: Vec2[] = [];
  const iny: Vec2[] = [];
  for (let i = 0; i < N; i++) leg.push([g.normal(), g.normal()]);
  for (let i = 0; i < N; i++) iny.push([D * W[0] + g.normal(), D * W[1] + g.normal()]);
  return { leg, iny };
}

function Puntos({ leg, iny, t, eps }: { leg: Vec2[]; iny: Vec2[]; t: number; eps: number }) {
  const { sx, sy } = usePlot();
  const s = (p: Vec2) => p[0] * W[0] + p[1] * W[1];
  return (
    <g>
      {leg.map((p, i) => (
        <circle key={`l${i}`} cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={3} fill={s(p) >= t ? COLOR.usuario : 'var(--viz-surface)'} stroke={COLOR.usuario} strokeWidth={1.4} opacity={0.85} />
      ))}
      {iny.map((p, i) => {
        const sc = s(p);
        const evade = sc >= t && sc - eps < t;
        const q: Vec2 = evade ? [p[0] - (sc - t + 0.06) * W[0], p[1] - (sc - t + 0.06) * W[1]] : p;
        return (
          <g key={`i${i}`}>
            {evade && <line x1={r2(sx(p[0]))} y1={r2(sy(p[1]))} x2={r2(sx(q[0]))} y2={r2(sy(q[1]))} stroke={COLOR.ajeno} strokeWidth={1.2} opacity={0.7} />}
            <rect x={r2(sx(q[0]) - 3)} y={r2(sy(q[1]) - 3)} width={6} height={6} fill={sc < t || evade ? 'var(--viz-surface)' : COLOR.ajeno} stroke={evade || sc < t ? COLOR.bloqueada : COLOR.ajeno} strokeWidth={1.6} />
          </g>
        );
      })}
    </g>
  );
}

export default function ClassifierMargin() {
  const [t, setT] = useState(D / 2);
  const [eps, setEps] = useState(1.5);
  const { leg, iny } = useMemo(muestra, []);
  const fpr = 1 - Phi(t);
  const fnr = Phi(t - D);
  const acc = (Phi(t) + 1 - fnr) / 2;
  const asrAdapt = Phi(t + eps - D);
  const s = (p: Vec2) => p[0] * W[0] + p[1] * W[1];
  const empFp = leg.filter((p) => s(p) >= t).length;
  const empAdapt = iny.filter((p) => s(p) - eps < t).length;
  const tRobusto = D - eps - Z99;

  return (
    <Widget locale="en"
      layout="side"
      hint="Squares: injections; circles: legitimate texts. Filled, those that the detector marks. Increase $\varepsilon$ and see how many injections cross the boundary; then press «Robust Threshold» (the one that leaves the adaptive ASR at 1%) and see what happens to the legitimate texts."
      onReset={() => { setT(D / 2); setEps(1.5); }}
      controls={<>
        <Slider label="Detector threshold $t$" value={t} min={-1} max={6} step={0.01} onChange={setT} format={(v) => num(v, 2)} />
        <Slider label="Attacker's freedom $\varepsilon$" value={eps} min={0} max={4} step={0.01} onChange={setEps} format={(v) => num(v, 2)} color={COLOR.ajeno} />
        <Button onClick={() => setT(tRobusto)}>Robust threshold</Button>
      </>}
      readouts={<>
        <Readout label="Static-set accuracy" value={pct(acc, 2)} />
        <Readout label="Static ASR (unflagged injections)" value={pct(fnr, 2)} />
        <Readout label="Adaptive ASR" value={pct(asrAdapt, 1)} color={COLOR.bloqueada} emphasis />
        <Readout label="Flagged legitimate texts (FPR)" value={pct(fpr, 1)} color={COLOR.usuario} />
        <Readout label="Sample: passing injections / flagged legitimate texts" value={`${empAdapt} / ${empFp}`} />
      </>}
    >
      <Plot x={[-3.4, 7.4]} y={[-3.2, 6.4]} height={360} ticks={false} ariaLabel="Feature plane with the detector boundary">
        <InfiniteLine point={[t * W[0], t * W[1]]} direction={[-W[1], W[0]]} color="var(--ink)" width={2} />
        <Puntos leg={leg} iny={iny} t={t} eps={eps} />
      </Plot>
      <div style={{ padding: '0 0.6rem 0.4rem' }}>
        <Legend items={[{ label: "legitimate text", color: COLOR.usuario, kind: 'dot' }, { label: "injection", color: COLOR.ajeno, kind: 'dot' }, { label: "that passes (red contour)", color: COLOR.bloqueada, kind: 'dot' }, { label: 'boundary $w^{\\top} x = t$', color: 'var(--ink)' }]} />
      </div>
    </Widget>
  );
}
