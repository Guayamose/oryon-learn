import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Legend, Plot, Segmented, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { methods, objective } from './preferenceMath';

const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-8)'];
const names = ['DPO', 'IPO', 'SimPO', 'SLiC', 'ORPO'];
const formulae = [
  'DPO: softplus(−βx), derivada −βσ(−βx).',
  'IPO: (x − 1/(2τ))², derivada 2(x − 1/(2τ)).',
  'SimPO: softplus(γ − βx), derivada −βσ(γ − βx).',
  'Bisagra SLiC: max(0, γ − x), derivada −1 a la izquierda y 0 a la derecha; en la esquina se muestra 0 como subgradiente.',
  'ORPO: softplus(−[oddslog(−2+x) − oddslog(−2)]), oddslog(a) = a − log(1−exp(a)). Se fija la log-media de la rechazada en −2; la derivada respecto a x es −σ(−d)/(1−exp(−2+x)), donde d es la diferencia de oddslog.',
];
function Curves({ beta, tau, gamma, display, current, yMin, yMax }: { beta: number; tau: number; gamma: number; display: string; current: number; yMin: number; yMax: number }) {
  const { sx, sy } = usePlot();
  return <>{methods.map((method, j) => {
    const path = Array.from({ length: 141 }, (_, i) => {
      const x = -2+i/40, item = objective(method, x, beta, tau, gamma);
      return `${i ? 'L' : 'M'} ${sx(x)} ${sy(display === 'loss' ? item.loss : item.derivative)}`;
    }).join(' ');
    return <path key={method} d={path} fill="none" stroke={colors[j]} strokeWidth="2" />;
  })}<line x1={sx(current)} x2={sx(current)} y1={sy(yMin)} y2={sy(yMax)} stroke="var(--ink-3)" strokeDasharray="5 4" /></>;
}
export default function PreferenceLossZoo({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [beta, setBeta] = useState(1), [tau, setTau] = useState(.5), [gamma, setGamma] = useState(.5);
  const [x, setX] = useState(0), [view, setView] = useState('loss'), [selected, setSelected] = useState('dpo');
  const values = methods.flatMap(method => Array.from({ length: 141 }, (_, i) => {
    const item = objective(method, -2+i/40, beta, tau, gamma);
    return view === 'loss' ? item.loss : item.derivative;
  }));
  const min = Math.min(0, ...values), max = Math.max(0, ...values), pad = Math.max(.2, (max-min)*.05);
  const bottom = min-pad, top = max+pad;
  const chosen = methods.indexOf(selected as typeof methods[number]), current = objective(methods[chosen], x, beta, tau, gamma);
  return <Widget locale={locale} layout="bottom" hint={tr("Compara pérdidas o derivadas y observa qué ocurre cuando el margen sigue creciendo.")} onReset={() => { setBeta(1); setTau(.5); setGamma(.5); setX(0); setView('loss'); setSelected('dpo'); }}
    controls={<><Slider label={tr("β de DPO y SimPO")} value={beta} min={.2} max={2} step={.1} onChange={setBeta} /><Slider label={tr("τ de IPO")} value={tau} min={.25} max={2} step={.05} onChange={setTau} /><Slider label={tr("Margen γ de SimPO y SLiC")} value={gamma} min={0} max={1.5} step={.1} onChange={setGamma} /><Slider label={tr("Diferencia x")} value={x} min={-2} max={1.5} step={.05} onChange={setX} />
      <Segmented label={tr("Mostrar")} value={view} onChange={setView} options={[{ value: 'loss', label: tr("pérdidas") }, { value: 'gradient', label: tr("derivadas") }]} /><Segmented label={tr("Fórmula y lectura")} value={selected} onChange={setSelected} options={methods.map((value, i) => ({ value, label: names[i] }))} /></>}
    readouts={<><div><span>{""}{tr("Método")}{""}</span><br/><strong>{names[chosen]}</strong></div><div><span>{""}{tr("Pérdida")}{""}</span><br/><strong>{num(current.loss, 3)}</strong></div><div><span>{""}{tr("Derivada respecto a x")}{""}</span><br/><strong>{num(current.derivative, 3)}</strong></div></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{view === 'loss' ? tr("Pérdida") : tr("Derivada")} {" "}{tr("frente a la diferencia x.")}{""}</p>
    <Plot x={[-2, 1.5]} y={[bottom, top]} equal={false} height={280} margin={{left: 42, right: 20, bottom: 25, top: 20}} xStep={1} ariaLabel={tr("Comparación de pérdidas de preferencia o sus derivadas")}><Curves beta={beta} tau={tau} gamma={gamma} display={view} current={x} yMin={bottom} yMax={top} /></Plot>
    <Legend items={names.map((label, i) => ({ label, color: colors[i] }))} />
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>{tr(formulae[chosen])}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("La variable x no es el mismo estadístico para todos los métodos: DPO e IPO usan diferencia de log-ratios frente a la referencia; SimPO usa diferencia de log-probabilidades medias; SLiC usa diferencia de log-probabilidades; ORPO fija la log-media rechazada en −2 y toma x como diferencia de log-medias. La figura solo compara estas funciones explícitas, no garantiza una clasificación empírica de métodos. Se muestran únicamente la bisagra de SLiC y el término por pares de ORPO; sus objetivos completos añaden una pérdida de regularización o supervisada, respectivamente.")}{""}</p>
  </Widget>;
}
