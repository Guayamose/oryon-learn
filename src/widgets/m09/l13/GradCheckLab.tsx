import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, useWidth, useNarrow, r2, rng } from '@/widgets/kit';
import { makeGCData, kinkTheta, gcGrad, gcNumGrad, GC_NAMES, type Bug, type Precision } from './lib';
import { sci, sup } from './LogLog';
import { useMounted } from './useMounted';

/*
  Interactivo 4 de m09-l13: el verificador de gradientes y sus trampas.
  Pregunta: ¿cuándo detecta un verificador un gradiente mal programado y cuándo da falsas alarmas?
  Modelo explícito (lib.ts): red de una capa oculta con 3 ReLU, 2 entradas y 16 ejemplos generados con rng(11),
  pérdida cuadrática media + (λ/2)‖W‖² con λ = 1e-4; 13 parámetros. El gradiente analítico se calcula a mano, con el
  fallo que elige el lector; el numérico, con diferencias centradas en float64 o en float32 emulado (Math.fround
  tras cada operación). Barras: error relativo por componente; línea: el umbral de aceptación.
*/

const BUGS: { value: Bug; label: string }[] = [
  { value: 'none', label: 'Correcto' },
  { value: 'sign', label: 'Signo' },
  { value: 'factor2', label: 'Falta el 2' },
  { value: 'reg', label: 'Sin λW' },
  { value: 'kink', label: 'Pliegue' },
];
const THRESH: Record<Precision, number> = { f64: 1e-6, f32: 1e-2 };
const YMIN = 1e-16;
const YMAX = 10;

export default function GradCheckLab({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const data = useMemo(() => {
    const r = rng(11);
    return makeGCData(() => r.normal());
  }, []);
  const [bug, setBug] = useState<Bug>('reg');
  const [prec, setPrec] = useState<Precision>('f64');
  const [logh, setLogh] = useState(-6);
  const h = 10 ** logh;
  const theta = useMemo(() => (bug === 'kink' ? kinkTheta(data) : data.theta0), [data, bug]);
  const ga = useMemo(() => gcGrad(data, theta, bug), [data, theta, bug]);
  // las diferencias finitas son ruido de redondeo y dependen del último bit de Math.log, Math.cos... del motor:
  // se calculan solo en el cliente para que el HTML del servidor coincida con la hidratación
  const mounted = useMounted();
  const gn = useMemo(() => (mounted ? gcNumGrad(data, theta, h, prec) : ga.slice()), [mounted, data, theta, h, prec, ga]);
  const rel = ga.map((a, i) => {
    const b = gn[i];
    if (!Number.isFinite(b)) return NaN;
    const mm = Math.max(Math.abs(a), Math.abs(b));
    return mm === 0 ? 0 : Math.abs(a - b) / mm;
  });
  const T = THRESH[prec];
  // ¿rechazaría también el gradiente correcto con este h y esta precisión? Entonces un rechazo no prueba nada.
  const noiseFails = useMemo(() => {
    if (bug === 'none' || bug === 'kink') return false;
    const ok = gcGrad(data, theta, 'none');
    return ok.some((a, i) => {
      const b = gn[i];
      if (!Number.isFinite(b)) return true;
      const mm = Math.max(Math.abs(a), Math.abs(b));
      return mm !== 0 && Math.abs(a - b) / mm > T;
    });
  }, [data, theta, gn, bug, T]);
  const bad = rel.map((v) => !(v <= T));
  const nBad = bad.filter(Boolean).length;
  const score = rel.map((v) => (Number.isNaN(v) ? Infinity : v));
  const worst = score.indexOf(Math.max(...score));
  const maxRel = rel.some((v) => Number.isNaN(v)) ? NaN : Math.max(...rel);

  const verdict = (() => {
    const fails = nBad > 0;
    if (locale === 'en') {
      if (!mounted) return { tone: 'info' as const, text: 'Computing central differences…' };
      if (prec === 'f32' && rel.some((v) => Number.isNaN(v))) return { tone: 'warn' as const, text: 'In float32, $\\theta_j \\pm h$ rounds to $\\theta_j$ in some components: the effective step is 0 and the quotient is NaN. A useful float32 $h$ is about $u_{32}^{1/3} \\approx 4\\times 10^{-3}$.' };
      if (bug === 'none' && fails) return { tone: 'warn' as const, text: `False alarm: the gradient is correct but finite-difference error exceeds the threshold. ${prec === 'f32' ? 'In float32 rounding dominates at small steps.' : 'Check the step.'}` };
      if (bug === 'none') return { tone: 'good' as const, text: 'Correct and accepted: all errors are well below the threshold.' };
      if (bug === 'kink' && fails) return { tone: 'warn' as const, text: 'False alarm at the kink: a neuron preactivation is 0 in one example, and the central difference averages the two ReLU slopes. No $h$ fixes this: move the point.' };
      if (bug === 'reg' && !fails) return { tone: 'warn' as const, text: 'Missed error: the gradient omits $\\lambda\\mat{W}$, but ' + (prec === 'f32' ? 'the float32 threshold must be loose enough that the error fits within the noise.' : 'with this threshold the error fits within the noise.') };
      if (fails && noiseFails) return { tone: 'warn' as const, text: 'Rejected, but inconclusive: this $h$ and precision would also reject the correct gradient. Finite-difference noise exceeds the threshold; adjust $h$.' };
      if (fails) return { tone: 'good' as const, text: `Error detected in ${nBad} component${nBad === 1 ? '' : 's'}.` };
      return { tone: 'info' as const, text: 'The checker accepts this gradient.' };
    }
    if (!mounted) return { tone: 'info' as const, text: 'Calculando las diferencias centradas…' };
    if (prec === 'f32' && rel.some((v) => Number.isNaN(v)))
      return { tone: 'warn' as const, text: 'En float32, $\\theta_j \\pm h$ redondea a $\\theta_j$ en algunas componentes: el paso efectivo es 0 y el cociente da NaN. El $h$ útil en float32 ronda $u_{32}^{1/3} \\approx 4\\times 10^{-3}$.' };
    if (bug === 'none' && fails) return { tone: 'warn' as const, text: `Falsa alarma: el gradiente es correcto, pero el error de las diferencias finitas supera el umbral. ${prec === 'f32' ? 'En float32 el redondeo tapa todo con pasos pequeños.' : 'Revisa el paso.'}` };
    if (bug === 'none') return { tone: 'good' as const, text: 'Correcto y aceptado: todos los errores están muy por debajo del umbral.' };
    if (bug === 'kink' && fails) return { tone: 'warn' as const, text: 'Falsa alarma en el pliegue: la preactivación de una neurona es 0 en un ejemplo, y la diferencia centrada promedia las dos pendientes de la ReLU. Ningún $h$ lo arregla: mueve el punto.' };
    if (bug === 'reg' && !fails) return { tone: 'warn' as const, text: 'Fallo no detectado: el gradiente olvida el término $\\lambda\\mat{W}$, pero ' + (prec === 'f32' ? 'en float32 hay que aflojar tanto el umbral que el error cabe dentro del ruido.' : 'con este umbral su error cabe dentro del ruido.') };
    if (fails && noiseFails)
      return { tone: 'warn' as const, text: 'Rechazado, pero sin valor: con este $h$ y esta precisión también se rechazaría el gradiente correcto. El ruido de las diferencias finitas supera el umbral; ajusta $h$.' };
    if (fails) return { tone: 'good' as const, text: `Fallo detectado en ${nBad} componente${nBad === 1 ? '' : 's'}.` };
    return { tone: 'info' as const, text: 'El verificador acepta este gradiente.' };
  })();

  return (
    <Widget locale={locale}
      onReset={() => {
        setBug('reg');
        setPrec('f64');
        setLogh(-6);
      }}
      hint={tr("Elige un fallo y una precisión y mueve el paso $h$. Las barras rojas superan el umbral de aceptación (línea discontinua).", "Choose an error and precision and move step $h$. Red bars exceed the acceptance threshold (dashed line).")}
      controls={
        <>
          <Segmented label={tr("Gradiente analítico", "Analytic gradient")} value={bug} options={BUGS.map((b) => ({ ...b, label: locale === 'en' ? ({ none: 'Correct', sign: 'Sign', factor2: 'Missing 2', reg: 'Without λW', kink: 'Kink' })[b.value] : b.label }))} onChange={setBug} />
          <Segmented
            label={tr("Precisión de la pérdida", "Loss precision")}
            value={prec}
            options={[
              { value: 'f64', label: 'float64' },
              { value: 'f32', label: 'float32' },
            ]}
            onChange={setPrec}
          />
          <Slider label={tr("Paso $h$", "Step $h$")} value={logh} min={-10} max={-1} step={0.25} onChange={setLogh} format={(v) => `10${sup(Math.round(v * 100) / 100)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Máximo error relativo", "Maximum relative error")} value={mounted ? sci(maxRel) : '…'} emphasis />
          <Readout label={tr("Umbral de aceptación", "Acceptance threshold")} value={sci(T)} />
          <Readout label={tr("Componentes por encima", "Components above threshold")} value={mounted ? `${nBad} ${tr('de', 'of')} ${ga.length}` : '…'} />
          <Readout label={tr("Peor componente", "Worst component")} value={mounted ? GC_NAMES[worst] : '…'} />
          <Readout label={mounted ? `${tr('Analítico', 'Analytic')} (${GC_NAMES[worst]})` : tr("Analítico", "Analytic")} value={mounted ? sci(ga[worst], 3) : '…'} />
          <Readout label={mounted ? `${tr('Numérico', 'Numeric')} (${GC_NAMES[worst]})` : tr("Numérico", "Numeric")} value={mounted ? sci(gn[worst], 3) : '…'} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <Bars rel={rel} bad={bad} T={T} narrow={narrow} locale={locale} />
    </Widget>
  );
}

function Bars({ rel, bad, T, narrow, locale }: { rel: number[]; bad: boolean[]; T: number; narrow: boolean; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, width] = useWidth<HTMLDivElement>(520, 240);
  const height = narrow ? 240 : 290;
  const m = { top: 10, right: 10, bottom: 34, left: 42 };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;
  const L = Math.log10;
  const py = (v: number) => r2(m.top + (1 - (L(Math.min(Math.max(v, YMIN), YMAX)) - L(YMIN)) / (L(YMAX) - L(YMIN))) * ih);
  const bw = iw / rel.length;
  const yt = [-16, -12, -8, -4, 0];
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={height} role="img" aria-label={tr("Error relativo de cada componente del gradiente frente al umbral", "Relative error of each gradient component versus threshold")} style={{ display: 'block' }}>
        {yt.map((k) => (
          <g key={k}>
            <line x1={m.left} x2={m.left + iw} y1={py(10 ** k)} y2={py(10 ** k)} stroke="var(--viz-grid)" />
            <text x={m.left - 5} y={py(10 ** k) + 4} textAnchor="end" style={{ font: '11px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {k === 0 ? '1' : `10${sup(k)}`}
            </text>
          </g>
        ))}
        <text x={11} y={m.top + ih / 2} textAnchor="middle" transform={`rotate(-90 11 ${r2(m.top + ih / 2)})`} style={{ font: '11px var(--font-sans)', fill: 'var(--ink-2)' }}>
          {tr("error relativo", "relative error")}
        </text>
        {rel.map((v, i) => {
          const x = r2(m.left + i * bw + bw * 0.15);
          const w = r2(bw * 0.7);
          const isNaN_ = Number.isNaN(v);
          const top = isNaN_ ? m.top : py(v === 0 ? YMIN : v);
          return (
            <g key={i}>
              <rect x={x} y={top} width={w} height={r2(m.top + ih - top)} fill={bad[i] ? 'var(--viz-8)' : 'var(--viz-1)'} fillOpacity={isNaN_ ? 0.35 : 0.85} rx={2} />
              {isNaN_ && (
                <text x={r2(x + w / 2)} y={m.top + 12} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--viz-8)' }}>
                  NaN
                </text>
              )}
              <text x={r2(x + w / 2)} y={m.top + ih + 14} textAnchor="middle" style={{ font: `${narrow ? 9 : 11}px var(--font-sans)`, fill: 'var(--viz-text)' }}>
                {GC_NAMES[i]}
              </text>
            </g>
          );
        })}
        <line x1={m.left} x2={m.left + iw} y1={py(T)} y2={py(T)} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="6 4" />
        <text x={m.left + iw - 4} y={py(T) - 5} textAnchor="end" style={{ font: '11px var(--font-sans)', fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
          {tr('umbral', 'threshold')} {sci(T)}
        </text>
        <line x1={m.left} x2={m.left + iw} y1={m.top + ih} y2={m.top + ih} stroke="var(--viz-axis)" />
        <text x={m.left + iw / 2} y={height - 3} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--ink-2)' }}>
          {tr("parámetro", "parameter")}
        </text>
      </svg>
    </div>
  );
}
