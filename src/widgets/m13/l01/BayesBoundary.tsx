import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useCallback, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Plot, Contours, Draggable, InfiniteLine, Legend, num, type Vec2 } from '@/widgets/kit';

/** Clasificador de Bayes para gaussianas bidimensionales y exceso frente a una recta. */
export default function BayesBoundary({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [a, setA] = useState<Vec2>([-1, 0]);
  const [b, setB] = useState<Vec2>([1, 0]);
  const [sx, setSx] = useState(1);
  const [sy, setSy] = useState(1);
  const [prior, setPrior] = useState(0.5);
  const [t, setT] = useState(0.7);
  const [angle, setAngle] = useState(0);
  const [shade, setShade] = useState<'excess' | 'bayes'>('excess');
  const densities = useCallback((x: number, y: number) => {
    const p0 = (1 - prior) * Math.exp(-((x - a[0]) ** 2 + (y - a[1]) ** 2) / 2) / (2 * Math.PI);
    const p1 = prior * Math.exp(-(((x - b[0]) / sx) ** 2 + ((y - b[1]) / sy) ** 2) / 2) / (2 * Math.PI * sx * sy);
    return [p0, p1] as const;
  }, [a, b, sx, sy, prior]);
  const boundary = useCallback((x: number, y: number) => { const [p0, p1] = densities(x, y); return p1 - p0; }, [densities]);
  const excess = useCallback((x: number, y: number) => {
    const [p0, p1] = densities(x, y);
    return ((x * Math.cos(angle) + y * Math.sin(angle) >= t) !== (p1 >= p0)) ? Math.abs(p1 - p0) / Math.max(p0 + p1, 1e-30) : 0;
  }, [densities, t, angle]);
  const conditionalError = useCallback((x: number, y: number) => {
    const [p0, p1] = densities(x, y);
    return Math.min(p0, p1) / Math.max(p0 + p1, 1e-30);
  }, [densities]);
  const risks = useMemo(() => {
    const N = 200, lo = -10, step = 20 / N;
    const ca = Math.cos(angle), sa = Math.sin(angle);
    let bayes = 0, own = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = lo + (i + 0.5) * step, y = lo + (j + 0.5) * step;
      const [p0, p1] = densities(x, y);
      bayes += Math.min(p0, p1) * step * step;
      own += (x * ca + y * sa >= t ? p0 : p1) * step * step;
    }
    return { bayes, own };
  }, [densities, t, angle]);
  const constrain = (p: Vec2): Vec2 => [Math.max(-3, Math.min(3, p[0])), Math.max(-3, Math.min(3, p[1]))];
  return <Widget locale={locale} onReset={() => { setA([-1, 0]); setB([1, 0]); setSx(1); setSy(1); setPrior(0.5); setT(0.7); setAngle(0); setShade('excess'); }}
    hint={tr("Arrastra las medias y cambia las covarianzas, la prior y tu umbral. Alterna la incertidumbre de Bayes y el desacuerdo ponderado.", "Drag the means and change the covariances, prior and your threshold. Switch between Bayes uncertainty and weighted disagreement.")}
    controls={<><Segmented label={tr("Sombreado", "Shading")} value={shade} onChange={setShade} options={[{value:'excess',label:tr("Exceso", "Excess")}, {value:'bayes',label:tr("Error de Bayes", "Bayes error")}]} /><Slider label={tr("Desviación horizontal clase 1", "Class 1 horizontal deviation")} min={0.4} max={2} step={0.1} value={sx} onChange={setSx} /><Slider label={tr("Desviación vertical clase 1", "Class 1 vertical deviation")} min={0.4} max={2} step={0.1} value={sy} onChange={setSy} /><Slider label={tr("Probabilidad previa clase 1", "Class 1 prior probability")} min={0.05} max={0.95} step={0.05} value={prior} onChange={setPrior} /><Slider label={tr("Desplazamiento de tu frontera $t$", "Your boundary offset $t$")} min={-3} max={3} step={0.1} value={t} onChange={setT} /><Slider label={tr("Ángulo de la normal (radianes)", "Normal angle (radians)")} min={-3.14} max={3.14} step={0.01} value={angle} onChange={setAngle} /></>}
    readouts={<><Readout label={tr("Riesgo de Bayes (cuadratura aproximada)", "Bayes risk (approximate quadrature)")} value={num(risks.bayes, 3)} /><Readout label={tr("Riesgo de tu regla", "Risk of your rule")} value={num(risks.own, 3)} /><Readout label={tr("Riesgo en exceso", "Excess risk")} value={num(risks.own - risks.bayes, 3)} emphasis /></>}>
    <div style={{ maxWidth: 400, margin: '0 auto' }}><Plot x={[-4, 4]} y={[-4, 4]} grid axes ariaLabel={tr("Fronteras de Bayes y regla elegida", "Bayes boundary and chosen rule")}>
      <g opacity={0.18}><Contours f={shade === 'excess' ? excess : conditionalError} levels={shade === 'excess' ? [0.05, 0.25, 0.5, 0.75] : [0.05, 0.15, 0.25, 0.4]} color={shade === 'excess' ? 'var(--viz-1)' : 'var(--viz-2)'} width={0} fillRamp={() => shade === 'excess' ? 'var(--viz-1)' : 'var(--viz-2)'} resolution={80} /></g>
      <Contours f={boundary} levels={[0]} color="var(--ink-2)" width={2} resolution={100} />
      <InfiniteLine point={[t * Math.cos(angle), t * Math.sin(angle)]} direction={[-Math.sin(angle), Math.cos(angle)]} color="var(--viz-8)" dashed width={2} />
      <Draggable value={a} onChange={setA} constrain={constrain} color="var(--viz-2)" label="\mu_0" snap={0.1} name={tr("media de la clase 0", "class 0 mean")} />
      <Draggable value={b} onChange={setB} constrain={constrain} color="var(--viz-3)" label="\mu_1" snap={0.1} name={tr("media de la clase 1", "class 1 mean")} />
    </Plot></div>
    <Legend items={[{label:tr("frontera de Bayes", "Bayes boundary"), color:'var(--ink-2)',kind:'line'}, {label:tr("tu frontera", "your boundary"),color:'var(--viz-8)',kind:'dash'}, {label:shade === 'excess' ? tr("desacuerdo ponderado", "weighted disagreement") : tr("error condicional de Bayes", "conditional Bayes error"),color:shade === 'excess' ? 'var(--viz-1)' : 'var(--viz-2)',kind:'area'}]} />
  </Widget>;
}
