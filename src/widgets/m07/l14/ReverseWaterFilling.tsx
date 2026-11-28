import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, InfiniteLine, Slider, Segmented, Readout, Legend, Callout, RichText, Player, useStepper, useNarrow, usePlot, rng, num, type Vec2 } from '@/widgets/kit';
import { px, waterFill } from './lib';

/*
  Interactivo 2 de m07-l14: llenado de agua inverso.
  Pregunta: con un presupuesto total de distorsión, ¿cómo se reparte entre las componentes de un vector gaussiano?
  Barras: varianzas σ_i² (arrastrables). El «agua» sube hasta el nivel θ: cada componente sufre distorsión
  min(θ, σ_i²), y las que quedan sumergidas se descartan (tasa 0). Lo que asoma sobre el agua es lo que se codifica.
  Derecha: la curva R(D) total frente a repartir los bits a partes iguales, y una nube 2D de las dos componentes
  mayores (girada, como datos correlacionados) con su reconstrucción por el canal de prueba óptimo.
*/

type Key = 'decae' | 'iso' | 'dos';
const PRESETS: Record<Key, number[]> = {
  decae: [4, 2.6, 1.7, 1.1, 0.7, 0.45, 0.28, 0.18],
  iso: [1.3, 1.3, 1.3, 1.3, 1.3, 1.3, 1.3, 1.3],
  dos: [4, 3.4, 0.3, 0.25, 0.2, 0.15, 0.12, 0.1],
};
const N = 61;
const TH_MIN = 0.02;
const VMAX = 4.6;
const START = 30;

// barras (unidades del viewBox)
const BW = 340;
const BH = 236;
const BASE = 196;
const TOPV = 26;
const SC = (BASE - TOPV) / VMAX;
const BX0 = 30;
const BX1 = BW - 58;

const ANG = Math.PI / 6;
const CLOUD = (() => {
  const g = rng(14);
  return Array.from({ length: 140 }, () => [g.normal(), g.normal(), g.normal(), g.normal()]);
})();

function Dots({ pts, color, r = 2.2, opacity = 1 }: { pts: Vec2[]; color: string; r?: number; opacity?: number }) {
  const { sx, sy } = usePlot();
  return (
    <g opacity={opacity}>
      {pts.map((p, i) => (
        <circle key={i} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={r} fill={color} />
      ))}
    </g>
  );
}

export default function ReverseWaterFilling({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('decae');
  const [vars, setVars] = useState<number[]>(PRESETS.decae);
  const stepper = useStepper(N, { interval: 160 });
  // estado inicial que ya enseña algo: un nivel intermedio con componentes descartadas
  useEffect(() => stepper.setStep(START), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [drag, setDrag] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const thetaAt = (k: number) => VMAX * (TH_MIN / VMAX) ** (k / (N - 1));
  const step = stepper.step;
  const theta = thetaAt(step);
  const wf = waterFill(vars, theta);
  const n = vars.length;
  const kept = vars.filter((v) => v > theta).length;
  const tot = vars.reduce((s, v) => s + v, 0);

  // a la misma tasa, bits repartidos por igual: D_i = σ_i² 2^{−2R/n}
  const eqD = (R: number) => vars.reduce((s, v) => s + v * 2 ** ((-2 * R) / n), 0);
  const Deq = eqD(wf.R);

  const curve = useMemo<Vec2[]>(() => {
    const pts: Vec2[] = [];
    const vm = Math.max(...vars);
    for (let i = 0; i <= 160; i++) {
      const t = vm * (0.004 / vm) ** (i / 160);
      const w = waterFill(vars, t);
      pts.push([w.D, w.R]);
    }
    return pts;
  }, [vars]);
  const Rtop = Math.max(10, Math.ceil(waterFill(vars, thetaAt(N - 1)).R / 2) * 2 + 2);
  const curveEq = useMemo<Vec2[]>(() => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= 120; i++) {
      const R = (Rtop * i) / 120;
      pts.push([eqD(R), R]);
    }
    return pts;
  }, [vars, Rtop]); // eslint-disable-line react-hooks/exhaustive-deps

  // nube 2D: las dos componentes mayores, giradas ANG
  const order = vars.map((v, i) => [v, i] as [number, number]).sort((a, b) => b[0] - a[0]);
  const [s1, i1] = order[0];
  const [s2, i2] = order[1];
  const d1 = wf.Di[i1];
  const d2 = wf.Di[i2];
  const a1 = 1 - d1 / s1;
  const a2 = 1 - d2 / s2;
  const c = Math.cos(ANG);
  const sn = Math.sin(ANG);
  const rot = (u: number, v: number): Vec2 => [c * u - sn * v, sn * u + c * v];
  const src: Vec2[] = CLOUD.map((z) => rot(Math.sqrt(s1) * z[0], Math.sqrt(s2) * z[1]));
  const rec: Vec2[] = CLOUD.map((z) => {
    const u = Math.sqrt(s1) * z[0];
    const v = Math.sqrt(s2) * z[1];
    return rot(a1 * u + Math.sqrt(Math.max(0, a1 * d1)) * z[2], a2 * v + Math.sqrt(Math.max(0, a2 * d2)) * z[3]);
  });
  const ext = Math.max(3.2, 2.6 * Math.sqrt(s1));

  const setVar = (i: number, v: number) => {
    const next = vars.slice();
    next[i] = Math.min(VMAX, Math.max(0.05, Math.round(v * 100) / 100));
    setVars(next);
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag === null || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const y = ((e.clientY - r.top) * BH) / r.height;
    setVar(drag, (BASE - y) / SC);
  };

  const slot = (BX1 - BX0) / n;
  const by = (v: number) => px(BASE - Math.min(VMAX, v) * SC);

  const note =
    kept === 0
      ? { tone: 'info' as const, text: en ? 'Water covers every bar: nothing is sent, $\\hat{\\vb{X}} = 0$ and distortion is total variance.' : 'El agua cubre todas las barras: no se envía nada, $\\hat{\\vb{X}} = 0$ y la distorsión es la varianza total.' }
      : kept < n
        ? { tone: 'good' as const, text: en ? `${n - kept} of ${n} components are discarded: their variance is below $\\theta$ and encoding them does not pay. All ${kept} encoded components have the same distortion $\\theta = ${num(theta, 3)}$. Dividing the same ${num(wf.R, 2)} bits equally would give $D = ${num(Deq, 3)}$, ${num((100 * (Deq - wf.D)) / wf.D, 0)}% more.` : `Se descartan ${n - kept} de ${n} componentes: su varianza es menor que $\\theta$ y codificarlas no compensa. Las ${kept} que se codifican sufren todas la misma distorsión $\\theta = ${num(theta, 3)}$. Repartir los mismos ${num(wf.R, 2)} bits a partes iguales daría $D = ${num(Deq, 3)}$, un ${num((100 * (Deq - wf.D)) / wf.D, 0)} % más.` }
        : { tone: 'info' as const, text: en ? `The level is below every bar: each component is encoded at distortion $\\theta$ and rate $\\tfrac12\\log_2(\\sigma_i^2/\\theta)$. Larger ones get more bits but all lose the same amount.` : `El nivel está por debajo de todas las barras: cada componente se codifica con distorsión $\\theta$ y tasa $\\tfrac12\\log_2(\\sigma_i^2/\\theta)$. Las grandes reciben más bits, pero todas pierden lo mismo.` };

  const reset = () => {
    setKey('decae');
    setVars(PRESETS.decae);
    stepper.setPlaying(false);
    stepper.setStep(START);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? String.raw`Press ▶ to lower water level $\theta$ (more bits, less distortion) or move it with the control. Drag a bar top to change its variance.` : String.raw`Pulsa ▶ para bajar el nivel del agua $\theta$ (más bits, menos distorsión) o muévelo con el control. Arrastra la parte alta de una barra para cambiar su varianza.`}
      controls={
        <>
          <Segmented
            label={en ? 'Variances' : 'Varianzas'}
            value={key}
            onChange={(k) => {
              setKey(k);
              setVars(PRESETS[k]);
            }}
            options={[
              { value: 'decae', label: en ? 'Decaying spectrum' : 'Espectro que decae' },
              { value: 'dos', label: en ? 'Two dominant' : 'Dos dominantes' },
              { value: 'iso', label: en ? 'Isotropic' : 'Isótropo' },
            ]}
          />
          <Slider label={en ? String.raw`Water level, $\theta$ (logarithmic scale)` : String.raw`Nivel del agua, $\theta$ (escala logarítmica)`} value={step} min={0} max={N - 1} step={1} onChange={(v) => stepper.setStep(Math.round(v))} format={() => num(theta, 3)} color="var(--viz-5)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`Level $\theta$` : String.raw`Nivel $\theta$`} value={num(theta, 3)} color="var(--viz-5)" />
          <Readout label={en ? String.raw`Total distortion $D = \sum_i \min(\theta, \sigma_i^2)$` : String.raw`Distorsión total $D = \sum_i \min(\theta, \sigma_i^2)$`} value={num(wf.D, 3)} />
          <Readout label={en ? 'Total rate $R(D)$' : 'Tasa total $R(D)$'} value={`${num(wf.R, 3)} bits`} emphasis color="var(--viz-1)" />
          <Readout label={en ? 'Encoded components' : 'Componentes codificadas'} value={en ? `${kept} of ${n}` : `${kept} de ${n}`} emphasis />
          <Readout label={en ? 'Same bits equally: $D$' : 'Mismos bits a partes iguales: $D$'} value={num(Deq, 3)} color="var(--viz-2)" />
          <Readout label={en ? String.raw`Total variance $\sum_i \sigma_i^2$` : String.raw`Varianza total $\sum_i \sigma_i^2$`} value={num(tot, 2)} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
            <RichText text={en ? String.raw`Variances $\sigma_i^2$, level $\theta$ and bits per component` : String.raw`Varianzas $\sigma_i^2$, nivel $\theta$ y bits por componente`} />
          </div>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${BW} ${BH}`}
            style={{ display: 'block', width: '100%', height: 'auto', touchAction: 'none' }}
            role="img"
            aria-label={en ? 'Bars showing component variances and reverse water level' : 'Barras con las varianzas de las componentes y el nivel del agua del llenado inverso'}
            onPointerMove={onMove}
            onPointerUp={() => setDrag(null)}
            onPointerLeave={() => setDrag(null)}
          >
            {[1, 2, 3, 4].map((t) => (
              <g key={t}>
                <line x1={BX0} x2={BX1} y1={by(t)} y2={by(t)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={BX0 - 5} y={Number(by(t)) + 4} fontSize={10} textAnchor="end" fill="var(--viz-text)">
                  {t}
                </text>
              </g>
            ))}
            {vars.map((v, i) => {
              const w = slot * 0.62;
              const x = BX0 + slot * i + (slot - w) / 2;
              const wet = Math.min(theta, v);
              const on = v > theta;
              return (
                <g key={i}>
                  <rect x={px(x)} y={by(v)} width={px(w)} height={px(v * SC)} fill="none" stroke="var(--ink-3)" strokeWidth={1} rx={2} />
                  {on && <rect x={px(x)} y={by(v)} width={px(w)} height={px((v - theta) * SC)} fill="var(--viz-1)" opacity={0.9} rx={2} />}
                  <rect x={px(x)} y={by(wet)} width={px(w)} height={px(wet * SC)} fill="var(--viz-3)" opacity={0.55} />
                  <rect
                    x={px(x - 3)}
                    y={px(Number(by(v)) - 9)}
                    width={px(w + 6)}
                    height={18}
                    fill="transparent"
                    style={{ cursor: 'ns-resize' }}
                    onPointerDown={(e) => {
                      (e.target as Element).setPointerCapture?.(e.pointerId);
                      setDrag(i);
                    }}
                    onPointerUp={() => setDrag(null)}
                  />
                  <text x={px(x + w / 2)} y={px(Math.min(Number(by(v)), Number(by(theta))) - 6)} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={on ? 'var(--ink)' : 'var(--ink-3)'}>
                    {on ? num(wf.Ri[i], 2) : '0'}
                  </text>
                  <text x={px(x + w / 2)} y={BASE + 14} textAnchor="middle" fontSize={10} fill="var(--ink-2)">
                    {num(v, 2)}
                  </text>
                </g>
              );
            })}
            <line x1={BX0} x2={BX1 + 4} y1={by(theta)} y2={by(theta)} stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="5 3" />
            <text x={BX1 + 7} y={px(Number(by(theta)) - 3)} fontSize={11} fontWeight={600} fill="var(--viz-5)">
              θ =
            </text>
            <text x={BX1 + 7} y={px(Number(by(theta)) + 11)} fontSize={11} fontWeight={600} fill="var(--viz-5)">
              {num(theta, 3)}
            </text>
            <text x={BW / 2} y={BH - 6} textAnchor="middle" fontSize={10.5} fill="var(--ink-2)">
              {en ? 'above each bar: bits; below: σ²' : 'número sobre cada barra: bits; debajo: σ²'}
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <div>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
              <RichText text={en ? 'Vector $R(D)$ curve' : 'Curva $R(D)$ del vector'} />
            </div>
            <Plot x={[0, tot * 1.02]} y={[0, Rtop]} equal={false} height={narrow ? 190 : 200} grid="major" margin={{ left: 40, bottom: 34, top: 8, right: 10 }} xLabel={en ? 'total D' : 'D total'} yLabel="bits" ariaLabel={en ? 'Gaussian vector rate-distortion curve versus equal bit allocation' : 'Curva tasa-distorsión del vector gaussiano frente al reparto uniforme de bits'}>
              <Curve points={curveEq} color="var(--viz-2)" width={2} dashed />
              <Curve points={curve} color="var(--viz-1)" width={3} />
              <Segment from={[wf.D, wf.R]} to={[Deq, wf.R]} color="var(--viz-2)" width={2} />
              <PointMark at={[wf.D, wf.R]} color="var(--viz-5)" r={6} />
            </Plot>
          </div>
          <div>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
              <RichText text={en ? 'The two largest components in original coordinates' : 'Las dos componentes mayores, en coordenadas originales'} />
            </div>
            <Plot x={[-ext, ext]} y={[-ext * 0.7, ext * 0.7]} equal height={narrow ? 210 : 220} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={en ? 'Point cloud of source and reconstruction' : 'Nube de puntos de la fuente y de su reconstrucción'}>
              <InfiniteLine point={[0, 0]} direction={[c, sn]} color="var(--ink-3)" width={1} dashed />
              <InfiniteLine point={[0, 0]} direction={[-sn, c]} color="var(--ink-3)" width={1} dashed />
              <Dots pts={src} color="var(--ink-3)" r={2} opacity={0.55} />
              <Dots pts={rec} color="var(--viz-5)" r={2.3} />
            </Plot>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'encoded: variance of $\\hat X_i$, $\\sigma_i^2 - \\theta$' : 'se codifica: varianza de $\\hat X_i$, $\\sigma_i^2 - \\theta$', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'distortion $D_i = \\min(\\theta, \\sigma_i^2)$' : 'distorsión $D_i = \\min(\\theta, \\sigma_i^2)$', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'optimal $R(D)$' : '$R(D)$ óptima', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'same bits per component' : 'mismos bits por componente', color: 'var(--viz-2)', kind: 'dash' },
            { label: en ? 'source' : 'fuente', color: 'var(--ink-3)', kind: 'dot' },
            { label: en ? 'reconstruction' : 'reconstrucción', color: 'var(--viz-5)', kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player stepper={stepper} label={() => `θ = ${num(theta, 3)}`} />
      </div>
    </Widget>
  );
}
