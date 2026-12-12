import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Plot, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { controller } from './rolloutMath';

type Row = { step: number; kl: number; beta: number };
function Lines({ adaptive, fixed, metric, target }: { adaptive: Row[]; fixed: Row[]; metric: 'kl' | 'beta'; target: number }) {
  const { sx, sy } = usePlot();
  const path = (rows: Row[]) => rows.map((row, i) => `${i ? 'L' : 'M'} ${sx(row.step)} ${sy(row[metric])}`).join(' ');
  return <>
    {metric === 'kl' && <line x1={sx(0)} x2={sx(80)} y1={sy(target)} y2={sy(target)} stroke="var(--ink-3)" strokeDasharray="5 4" />}
    <path d={path(fixed)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="2 3" />
    <path d={path(adaptive)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
  </>;
}

export default function KLControllerSim({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [target, setTarget] = useState(.4), [horizon, setHorizon] = useState(200);
  const adaptive = useMemo(() => controller(target, horizon, true), [target, horizon]);
  const fixed = useMemo(() => controller(target, horizon, false), [target, horizon]);
  const klMax = Math.max(1, target * 1.1, ...adaptive.map(x => x.kl), ...fixed.map(x => x.kl));
  const betaMax = Math.max(1.2, ...adaptive.map(x => x.beta), ...fixed.map(x => x.beta)) * 1.05;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia el objetivo y el horizonte para comparar β fijo y adaptativo.")} onReset={() => { setTarget(.4); setHorizon(200); }}
    controls={<><Slider label={tr("KL objetivo")} value={target} min={.1} max={.9} step={.05} onChange={setTarget} />
      <Slider label={tr("Horizonte")} value={horizon} min={10} max={1000} step={10} onChange={setHorizon} /></>}
    readouts={<><div><span>{""}{tr("KL final adaptativa")}{""}</span><br/><strong>{num(adaptive[80].kl, 3)}</strong></div><div><span>{""}{tr("β final adaptativo")}{""}</span><br/><strong>{num(adaptive[80].beta, 3)}</strong></div>
      <div><span>{""}{tr("KL final con β fijo")}{""}</span><br/><strong>{num(fixed[80].kl, 3)}</strong></div><div><span>{""}{tr("Recompensa final adaptativa")}{""}</span><br/><strong>{num(adaptive[80].reward, 3)}</strong></div><div><span>{""}{tr("Recompensa final con β fijo")}{""}</span><br/><strong>{num(fixed[80].reward, 3)}</strong></div></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? 'Solid: adaptive control; dotted: fixed β; dashed horizontal line: KL target. These trajectories come from an explicit toy dynamics, not a PPO run.' : 'Continua: control adaptativo; punteada: β fijo; horizontal discontinua: objetivo de KL. Las trayectorias proceden de una dinámica explícita de juguete, no de una ejecución PPO.'}</p>
    <Plot x={[0, 80]} y={[0, klMax]} equal={false} height={220} margin={{left: 36, bottom: 24}} xLabel={tr("actualización")} yLabel={tr("KL simulada")} ariaLabel={tr("KL simulada con coeficiente fijo y adaptativo")}><Lines adaptive={adaptive} fixed={fixed} metric="kl" target={target} /></Plot>
    <Plot x={[0, 80]} y={[0, betaMax]} equal={false} height={200} margin={{left: 36, bottom: 24}} xLabel={tr("actualización")} yLabel="β" ariaLabel={tr("Evolución simulada de beta")}><Lines adaptive={adaptive} fixed={fixed} metric="beta" target={target} /></Plot>
    <div style={{display:'flex',flexWrap:'wrap',gap:'.7rem'}}>{[{label:tr('control adaptativo'),color:'var(--viz-1)',dash:undefined},{label:tr('β fijo'),color:'var(--viz-2)',dash:'2 3'}].map(item=><span key={item.label} style={{display:'inline-flex',alignItems:'center',gap:'.3rem',fontSize:'var(--text-xs)'}}><svg width="28" height="10" aria-hidden="true"><line x1="0" x2="28" y1="5" y2="5" stroke={item.color} strokeWidth="2" strokeDasharray={item.dash}/></svg>{item.label}</span>)}</div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("En cada actualización, error = clip(KL/objetivo − 1, −0,2, 0,2); β se multiplica por 1 + error·min(10/horizonte, 1). La dinámica de la política se aproxima explícitamente por KL siguiente = KL + 0,25·(1,2/(1 + β) − KL). La recompensa simulada se define como R = log(1 + KL), creciente con KL: es otra elección del modelo didáctico, no una medición ni una fórmula de PPO. Ambos experimentos empiezan con β = 1 y KL = 0,2; el fijo no actualiza β. La respuesta puede oscilar o no alcanzar el objetivo en 80 pasos: esta simulación no demuestra estabilidad de PPO.")}{""}</p>
  </Widget>;
}
