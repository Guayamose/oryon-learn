import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, Button, Player, useStepper, ROLE } from '@/widgets/kit';
import { rangeFinder, spectrum, N_SPEC, num, px, svgText, useElementWidth, type SpectrumKey } from './lib';

/*
  Interactivo 1 de m02-l25: atrapar el rango con azar.
  Pregunta: ¿por qué unas pocas proyecciones gaussianas bastan para encontrar el subespacio de los k mayores
  valores singulares, y cuándo no bastan?
  La matriz se representa en la base de sus vectores singulares (por invariancia rotacional es lo mismo que
  trabajar con A = UΣVᵀ). El lector elige el espectro, k, el sobremuestreo p y las iteraciones de potencia q, y
  recorre las etapas: Ω, Y = AΩ, (AAᵀ)ᵠAΩ y la SVD pequeña. Arriba, el peso de cada columna del sketch sobre cada
  dirección singular; en medio, la fracción ‖Qᵀe_j‖² capturada; abajo, el espectro verdadero, los σ̃ estimados y
  el error frente al óptimo de Eckart-Young σ_{k+1}.
*/

const SPECS: { value: SpectrumKey; label: string }[] = [
  { value: 'fast', label: 'Decae rápido' },
  { value: 'slow', label: 'Decae lento' },
  { value: 'noise', label: 'Rango bajo + ruido' },
];

const DEF = { spec: 'slow' as SpectrumKey, k: 10, p: 5, q: 0 };
const C_SKETCH = ROLE.u;
const C_EST = ROLE.w;
const C_OPT = 'var(--ink-2)';

export default function RandomizedRangeFinder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const stageLabel = (label: string) => en ? label.replace('Ω gaussiana', 'Gaussian Ω').replace('SVD pequeña (rango k)', 'Small SVD (rank k)') : label;
  const [spec, setSpec] = useState<SpectrumKey>(DEF.spec);
  const [k, setK] = useState(DEF.k);
  const [p, setP] = useState(DEF.p);
  const [q, setQ] = useState(DEF.q);
  const [seed, setSeed] = useState(11);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);

  const sig = useMemo(() => spectrum(spec), [spec]);
  const res = useMemo(() => rangeFinder(sig, k, p, q, seed), [sig, k, p, q, seed]);
  const total = res.stages.length;
  const stepper = useStepper(total, { interval: 1100, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(total - 1);
  }, [spec, k, p, q, seed, total, setStep, setPlaying]);
  const st = Math.min(stepper.step, total - 1);
  const stage = res.stages[st];
  const final = st === total - 1;

  const N = N_SPEC;
  const l = k + p;
  const sk1 = sig[k];
  const tailF = Math.sqrt(sig.slice(k).reduce((s, x) => s + x * x, 0));
  // cota de Halko, Martinsson y Tropp (q = 0, p ≥ 2) para E‖(I − QQᵀ)A‖₂, dividida por σ_{k+1}
  const hmt = p >= 2 ? ((1 + Math.sqrt(k / (p - 1))) * sk1 + ((Math.E * Math.sqrt(k + p)) / p) * tailF) / sk1 : null;
  const relTop = Math.abs(res.approx[0] - sig[0]) / sig[0];
  const relK = Math.abs(res.approx[k - 1] - sig[k - 1]) / sig[k - 1];
  const ratioK = res.errK / sk1;

  // geometría compartida por los tres paneles: el eje x es el índice j de la dirección singular
  const W = Math.max(280, width);
  const L = 44;
  const Rm = 10;
  const innerW = W - L - Rm;
  const xOf = (j: number) => L + ((j - 0.5) / N) * innerW; // j en 1..N, centro de la casilla
  const cw = innerW / N;

  // panel A: |columna| relativo, escala logarítmica en 3 décadas
  const rows = stage.cols.length;
  const rowH = rows > 24 ? 4 : 5;
  const hA = Math.max(rows, 1) * rowH + 22;
  const cells: { x: number; y: number; o: number }[] = [];
  stage.cols.forEach((c, r) => {
    let mx = 0;
    for (let j = 0; j < N; j++) mx = Math.max(mx, Math.abs(c[j]));
    for (let j = 0; j < N; j++) {
      const v = mx > 0 ? Math.abs(c[j]) / mx : 0;
      const o = v <= 1e-3 ? 0 : 1 + Math.log10(v) / 3;
      if (o > 0.04) cells.push({ x: j, y: r, o });
    }
  });

  // panel B: fracción capturada
  const cap = res.captured[st];
  const hB = 86;
  const bTop = 18;
  const bH = hB - bTop - 16;

  // panel C: espectro en escala log
  const hC = 198;
  const cTop = 14;
  const cBot = 34;
  const yMin = Math.log10(Math.min(...sig) / 3);
  const yMax = Math.log10(1.6);
  const yOf = (v: number) => cTop + ((yMax - Math.log10(Math.max(v, 10 ** yMin))) / (yMax - yMin)) * (hC - cTop - cBot);
  const decades = [];
  for (let e = Math.ceil(yMin); e <= 0; e++) decades.push(e);

  const tone = ratioK < 1.12 ? 'good' : ratioK > 1.6 ? 'warn' : 'info';
  const status = !final
    ? null
    : tone === 'good'
      ? { tone: 'good' as const, text: en ? `Randomized rank $k$ is ${num((ratioK - 1) * 100, 0)} % from the Eckart–Young optimum.` : `El rango $k$ aleatorizado está a un ${num((ratioK - 1) * 100, 0)} % del óptimo de Eckart-Young.` }
      : tone === 'warn'
        ? {
            tone: 'warn' as const,
            text:
              spec === 'fast'
                ? (en ? 'Error is far from $\\sigma_{k+1}$. With a fast-decaying spectrum, oversampling suffices: increase $p$.' : 'Error lejos de $\\sigma_{k+1}$. Con un espectro que decae deprisa basta sobremuestrear: sube $p$.')
                : q === 0
                  ? (en ? 'Error is far from $\\sigma_{k+1}$: the spectral tail weighs too much. Power iterations ($q$) help more than oversampling here.' : 'Error lejos de $\\sigma_{k+1}$: la cola del espectro pesa demasiado. Aquí rinden más las iteraciones de potencia ($q$) que el sobremuestreo.')
                  : (en ? 'Still far from optimal: increase $q$ or oversampling $p$.' : 'Todavía lejos del óptimo: sube $q$ o el sobremuestreo $p$.'),
          }
        : { tone: 'info' as const, text: (en ? 'Near optimal, but small $\\tilde\\sigma_i$ are still underestimated. Compare with $q$ one unit higher.' : 'Cerca del óptimo, pero los $\\tilde\\sigma_i$ pequeños aún se subestiman. Compara con $q$ una unidad mayor.') };

  const reset = () => {
    setSpec(DEF.spec);
    setK(DEF.k);
    setP(DEF.p);
    setQ(DEF.q);
    setSeed(11);
  };

  const kLine = xOf(k + 0.5);
  const lLine = xOf(Math.min(l, N) + 0.5);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change the spectrum, $k$, $p$ and $q$; play the stages to see how each product by $\\mat{A}$ concentrates the sketch in the leading directions." : "Cambia el espectro, $k$, $p$ y $q$; reproduce las etapas para ver cómo cada producto por $\\mat{A}$ concentra el sketch en las primeras direcciones."}
      controls={
        <>
          <Segmented label={en ? "Spectrum of $\\mat{A}$" : "Espectro de $\\mat{A}$"} value={spec} options={en ? SPECS.map(({ value }) => ({ value, label: value === 'fast' ? 'Fast decay' : value === 'slow' ? 'Slow decay' : 'Low rank + noise' })) : SPECS} onChange={setSpec} />
          <Slider label={en ? "Target rank $k$" : "Rango objetivo $k$"} value={k} min={2} max={25} step={1} onChange={setK} format={(v) => String(v)} />
          <Slider label={en ? "Oversampling $p$" : "Sobremuestreo $p$"} value={p} min={0} max={15} step={1} onChange={setP} format={(v) => String(v)} />
          <Slider label={en ? "Power iterations $q$" : "Iteraciones de potencia $q$"} value={q} min={0} max={4} step={1} onChange={setQ} format={(v) => String(v)} color={C_EST} />
          <Player stepper={stepper} label={(s) => stageLabel(res.stages[Math.min(s, total - 1)].label)} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another Ω" : "Otra Ω"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\|\\mat{A} - \\mat{Q}\\mat{Q}\\T\\mat{A}\\|_2 / \\sigma_{k+1}$ ($k + p$ columns)" : "$\\|\\mat{A} - \\mat{Q}\\mat{Q}\\T\\mat{A}\\|_2 / \\sigma_{k+1}$ ($k + p$ columnas)"} value={num(res.errRange / sk1, 3)} />
          <Readout label={en ? "$\\|\\mat{A} - \\tilde{\\mat{A}}_k\\|_2 / \\sigma_{k+1}$ (rank $k$)" : "$\\|\\mat{A} - \\tilde{\\mat{A}}_k\\|_2 / \\sigma_{k+1}$ (rango $k$)"} value={num(ratioK, 3)} emphasis />
          <Readout label={en ? "$\\|\\mat{A} - \\tilde{\\mat{A}}_k\\|_F$ versus optimal" : "$\\|\\mat{A} - \\tilde{\\mat{A}}_k\\|_F$ frente al óptimo"} value={`${num(res.errKF / tailF, 3)} ×`} />
          <Readout label={en ? "Relative error of $\\tilde\\sigma_1$ and $\\tilde\\sigma_k$" : "Error relativo de $\\tilde\\sigma_1$ y de $\\tilde\\sigma_k$"} value={`${num(relTop * 100, 1)} %,  ${num(relK * 100, 1)} %`} />
          <Readout label={en ? "Matrix-vector products with $\\mat{A}$ or $\\mat{A}\\T$" : "Productos matriz-vector con $\\mat{A}$ o $\\mat{A}\\T$"} value={`${(2 * q + 1) * l}`} />
          {q === 0 && <Readout label={en ? "HMT bound for $\\E\\|\\cdot\\|_2 / \\sigma_{k+1}$" : "Cota de HMT para $\\E\\|\\cdot\\|_2 / \\sigma_{k+1}$"} value={hmt === null ? (en ? 'requires p ≥ 2' : 'requiere p ≥ 2') : num(hmt, 2)} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, width: '100%' }}>
        <svg width={W} height={hA} role="img" aria-label={en ? "Weight of each sketch column on each singular direction" : "Peso de cada columna del sketch sobre cada dirección singular"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={L} y={11} style={{ ...svgText, fontWeight: 600 }}>
            {W < 560 ? `${stageLabel(stage.label)}: ${en ? "weight per direction j" : "peso por dirección j"}` : `${stageLabel(stage.label)}: ${en ? "weight of each column on singular direction j" : "peso de cada columna sobre la dirección singular j"}`}
          </text>
          <g transform="translate(0, 18)">
            {cells.map((c) => (
              <rect key={`${c.y}-${c.x}`} x={px(L + c.x * cw)} y={c.y * rowH} width={px(cw + 0.3)} height={rowH - 0.6} fill={C_SKETCH} fillOpacity={px(c.o * 0.92)} />
            ))}
            <text x={L - 6} y={px((rows * rowH) / 2)} textAnchor="end" dominantBaseline="middle" style={svgText}>
              {`${rows} col.`}
            </text>
            <line x1={px(kLine)} x2={px(kLine)} y1={-2} y2={rows * rowH + 2} stroke="var(--ink-2)" strokeDasharray="3 3" strokeWidth={1} />
          </g>
        </svg>

        <svg width={W} height={hB} role="img" aria-label={en ? "Captured fraction of each singular direction" : "Fracción capturada de cada dirección singular"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={L} y={11} style={{ ...svgText, fontWeight: 600 }}>
            {W < 560 ? (final ? (en ? 'eⱼ retained at rank k' : 'eⱼ conservada en el rango k') : (en ? 'eⱼ captured, ‖Qᵀeⱼ‖²' : 'eⱼ capturada, ‖Qᵀeⱼ‖²')) : final ? (en ? 'fraction of each eⱼ retained by the rank-k approximation' : 'fracción de cada eⱼ que conserva la aproximación de rango k') : (en ? 'fraction of each eⱼ in the generated space, ‖Qᵀeⱼ‖²' : 'fracción de cada eⱼ dentro del espacio generado, ‖Qᵀeⱼ‖²')}
          </text>
          <line x1={L} x2={W - Rm} y1={bTop + bH} y2={bTop + bH} stroke="var(--viz-axis)" />
          <line x1={L} x2={W - Rm} y1={bTop} y2={bTop} stroke="var(--viz-grid)" strokeDasharray="2 3" />
          <text x={L - 6} y={bTop} textAnchor="end" dominantBaseline="middle" style={svgText}>
            1
          </text>
          <text x={L - 6} y={bTop + bH} textAnchor="end" dominantBaseline="middle" style={svgText}>
            0
          </text>
          {cap.map((c, j) => (
            <rect key={j} x={px(L + j * cw + cw * 0.12)} y={px(bTop + bH * (1 - Math.min(1, c)))} width={px(cw * 0.76)} height={px(bH * Math.min(1, c))} fill={final ? C_EST : C_SKETCH} fillOpacity={0.85} />
          ))}
          <line x1={px(kLine)} x2={px(kLine)} y1={bTop - 4} y2={bTop + bH + 4} stroke="var(--ink-2)" strokeDasharray="3 3" strokeWidth={1} />
          <text x={px(kLine + 4)} y={bTop + bH + 12} style={svgText}>
            k
          </text>
          {p > 0 && lLine < W - Rm - 4 && (
            <>
              <line x1={px(lLine)} x2={px(lLine)} y1={bTop - 4} y2={bTop + bH + 4} stroke="var(--ink-3)" strokeDasharray="1 3" strokeWidth={1} />
              <text x={px(lLine + 4)} y={bTop + bH + 12} style={svgText}>
                k + p
              </text>
            </>
          )}
        </svg>

        <svg width={W} height={hC} role="img" aria-label={en ? "True spectrum, estimated singular values and error" : "Espectro verdadero, valores singulares estimados y error"} style={{ display: 'block', maxWidth: '100%' }}>
          {decades.map((e) => (
            <g key={e}>
              <line x1={L} x2={W - Rm} y1={px(yOf(10 ** e))} y2={px(yOf(10 ** e))} stroke="var(--viz-grid)" />
              <text x={L - 6} y={px(yOf(10 ** e))} textAnchor="end" dominantBaseline="middle" style={svgText}>
                {e === 0 ? '1' : `1e${e}`.replace('-', '−')}
              </text>
            </g>
          ))}
          {sig.map((s, j) => (
            <line key={j} x1={px(xOf(j + 1))} x2={px(xOf(j + 1))} y1={px(yOf(10 ** yMin))} y2={px(yOf(s))} stroke="var(--ink-3)" strokeWidth={Math.max(1, cw * 0.45)} strokeOpacity={0.45} />
          ))}
          {final &&
            res.approx.map((s, i) => <circle key={i} cx={px(xOf(i + 1))} cy={px(yOf(s))} r={Math.max(2.5, Math.min(4, cw * 0.9))} fill={C_EST} stroke="var(--viz-surface)" strokeWidth={1} />)}
          {/* óptimo σ_{k+1} y error obtenido */}
          <line x1={L} x2={W - Rm} y1={px(yOf(sk1))} y2={px(yOf(sk1))} stroke={C_OPT} strokeDasharray="5 4" strokeWidth={1.25} />
          {final && <line x1={L} x2={W - Rm} y1={px(yOf(res.errK))} y2={px(yOf(res.errK))} stroke={C_EST} strokeWidth={1.75} />}
          <text x={W - Rm - 2} y={px(yOf(sk1) + (final && res.errK > sk1 * 1.25 ? 11 : -7))} textAnchor="end" style={{ ...svgText, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            {en ? "σₖ₊₁ (optimal)" : "σₖ₊₁ (óptimo)"}
          </text>
          {final && res.errK > sk1 * 1.08 && (
            <text x={W - Rm - 2} y={px(yOf(res.errK) - 7)} textAnchor="end" style={{ ...svgText, fill: C_EST, fontWeight: 600, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              {en ? "resulting error" : "error obtenido"}
            </text>
          )}
          <line x1={px(kLine)} x2={px(kLine)} y1={cTop - 4} y2={hC - cBot + 4} stroke="var(--ink-2)" strokeDasharray="3 3" strokeWidth={1} />
          <line x1={L} x2={W - Rm} y1={hC - cBot} y2={hC - cBot} stroke="var(--viz-axis)" />
          {[1, 20, 40, 60, 80, 100, 120].map((j) => (
            <text key={j} x={px(xOf(j))} y={hC - cBot + 14} textAnchor="middle" style={svgText}>
              {j}
            </text>
          ))}
          <text x={W - Rm} y={hC - 1} textAnchor="end" style={svgText}>
            {en ? "singular direction index j" : "índice j de la dirección singular"}
          </text>
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: (en ? 'sketch (stage columns)' : 'sketch (columnas de la etapa)'), color: C_SKETCH, kind: 'area' },
              { label: (en ? 'true $\\sigma_j$' : '$\\sigma_j$ verdaderos'), color: 'var(--ink-3)', kind: 'line' },
              { label: (en ? 'estimated $\\tilde\\sigma_i$ and resulting error' : '$\\tilde\\sigma_i$ estimados y error obtenido'), color: C_EST, kind: 'dot' },
              { label: (en ? 'optimal $\\sigma_{k+1}$' : 'óptimo $\\sigma_{k+1}$'), color: C_OPT, kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
