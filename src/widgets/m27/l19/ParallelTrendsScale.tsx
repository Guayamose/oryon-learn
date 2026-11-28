import { useState } from 'react';
import { Legend, Readout, Select, Slider, Widget, fmt, r2, useWidth } from '@/widgets/kit';

type Scale = 'levels' | 'logs';
type Model = { control0: number; treated0: number; change: number; effect: number };

/** Contrafactual tratado paralelo en niveles, con resultado observado positivo. */
export function scaleModel(model: Model) {
  const { control0, treated0, change, effect } = model;
  const control1 = control0 + change;
  const untreated1 = treated0 + change;
  const treated1 = untreated1 + effect;
  const didLevel = (treated1-treated0)-(control1-control0);
  const didLog = Math.log(treated1/treated0)-Math.log(control1/control0);
  const trueLogEffect = Math.log(treated1/untreated1);
  const untreatedLogDifference = Math.log(untreated1/treated0)-Math.log(control1/control0);
  return { control1, untreated1, treated1, didLevel, didLog, trueLogEffect, untreatedLogDifference };
}

export default function ParallelTrendsScale({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [control0, setControl0] = useState(2);
  const [treated0, setTreated0] = useState(10);
  const [change, setChange] = useState(2);
  const [effect, setEffect] = useState(1);
  const [scale, setScale] = useState<Scale>('levels');
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const model = scaleModel({ control0, treated0, change, effect });
  const transform = scale === 'logs' ? Math.log : (v: number) => v;
  const c0 = transform(control0), c1 = transform(model.control1),
    t0 = transform(treated0), t1 = transform(model.treated1), cf = transform(model.untreated1);
  const low = Math.min(c0,c1,t0,t1,cf), high = Math.max(c0,c1,t0,t1,cf);
  const pad = Math.max(scale === 'logs' ? .15 : 1, (high-low)*.15);
  const lo = low-pad, hi = high+pad, height = 260, top = 18, bottom = 40, left = 50, right = 22;
  const x0 = left+8, x1 = width-right-8;
  const sy = (v: number) => top + (hi-v)*(height-top-bottom)/(hi-lo);
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  return <Widget locale={locale} layout="bottom" ariaLabel={en ? "Parallel trends in levels and logarithms" : "Tendencias paralelas en niveles y en logaritmos"}
    hint={en ? "Change the scale and compare untreated trends with observed differences." : "Cambia la escala y compara las tendencias sin tratamiento y las diferencias observadas."}
    onReset={() => { setControl0(2); setTreated0(10); setChange(2); setEffect(1); setScale('levels'); }}
    controls={<><Select label={en ? "Chart scale" : "Escala del gráfico"} value={scale} onChange={setScale} options={[
      { value: 'levels', label: en ? 'Levels' : 'Niveles' }, { value: 'logs', label: en ? 'Natural logarithms' : 'Logaritmos naturales' },
    ]} />
      <Slider label={en ? "Initial control" : "Control inicial"} min={1} max={10} step={.5} value={control0} onChange={setControl0} />
      <Slider label={en ? "Initial treated" : "Tratado inicial"} min={1} max={20} step={.5} value={treated0} onChange={setTreated0} />
      <Slider label={en ? "Common change without treatment" : "Cambio común sin tratamiento"} min={0} max={5} step={.5} value={change} onChange={setChange} />
      <Slider label={en ? "Additive treatment effect" : "Efecto aditivo del tratamiento"} min={0} max={6} step={.5} value={effect} onChange={setEffect} /></>}
    readouts={<><Readout label={en ? "Observed DiD in levels" : "DiD observado en niveles"} value={fmt(model.didLevel, 3)} />
      <Readout label={en ? "Observed DiD in logarithms" : "DiD observado en logaritmos"} value={fmt(model.didLog, 3)} emphasis />
      <Readout label={en ? "True effect in levels" : "Efecto verdadero en niveles"} value={fmt(effect, 3)} />
      <Readout label={en ? "True effect in logarithms" : "Efecto verdadero en logaritmos"} value={fmt(model.trueLogEffect, 3)} />
      <Readout label={en ? "Difference in untreated changes in log" : "Diferencia de cambios sin tratamiento en log"} value={fmt(model.untreatedLogDifference, 3)} /></>}>
    <p style={paragraph}>{en ? "Observed control and the treated group’s untreated counterfactual increase by the same amount in levels. The solid treated line also includes the effect; the two observed trajectories are not assumed parallel." : "El control observado y el contrafactual no tratado del grupo tratado aumentan la misma cantidad en niveles. La línea continua del tratado incorpora además el efecto; no se supone que las dos trayectorias observadas sean paralelas."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height={height} viewBox={'0 0 '+width+' '+height} role="img" aria-label={en ? "Observed control and treated compared with untreated counterfactual" : "Control y tratado observados comparados con el contrafactual sin tratamiento"}>
        {[0,.5,1].map(k => { const v=lo+(hi-lo)*k; return <g key={k}>
          <line x1={left} x2={width-right} y1={r2(sy(v))} y2={r2(sy(v))} stroke="var(--line)" />
          <text x={left-7} y={r2(sy(v)+4)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{fmt(v, 1)}</text>
        </g>; })}
        <line x1={x0} y1={r2(sy(c0))} x2={x1} y2={r2(sy(c1))} stroke="var(--viz-1)" strokeWidth="2.5" />
        <line x1={x0} y1={r2(sy(t0))} x2={x1} y2={r2(sy(t1))} stroke="var(--viz-2)" strokeWidth="2.5" />
        <line x1={x0} y1={r2(sy(t0))} x2={x1} y2={r2(sy(cf))} stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4" />
        {[[x0,c0,'var(--viz-1)'],[x1,c1,'var(--viz-1)'],[x0,t0,'var(--viz-2)'],[x1,t1,'var(--viz-2)']].map(([x,y,color],i) =>
          <circle key={i} cx={x as number} cy={r2(sy(y as number))} r="5" fill={color as string} stroke="var(--surface)" strokeWidth="1" />)}
        <circle cx={x1} cy={r2(sy(cf))} r="5" fill="var(--surface)" stroke="var(--viz-2)" strokeWidth="2" />
        <text x={x0} y={height-14} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en ? 'Before' : 'Antes'}</text>
        <text x={x1} y={height-14} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en ? 'After' : 'Después'}</text>
      </svg>
    </div>
    <Legend items={[{ label: en ? 'Observed control' : 'Control observado', color: 'var(--viz-1)' }, { label: en ? 'Observed treated' : 'Tratado observado', color: 'var(--viz-2)' }, { label: en ? 'Treated without treatment' : 'Tratado sin tratamiento', color: 'var(--viz-2)', kind: 'dash' }]} />
    <p style={paragraph}>{en ? <>Explicit model: control {fmt(control0, 1)} → {fmt(model.control1, 1)}; treated without treatment {fmt(treated0, 1)} → {fmt(model.untreated1, 1)}; observed treated {fmt(treated0, 1)} → {fmt(model.treated1, 1)}. All outcomes are positive, so the logarithm is defined. The additive effect is {fmt(effect, 1)}.</> : <>Modelo explícito: control {fmt(control0, 1)} → {fmt(model.control1, 1)}; tratado sin tratamiento {fmt(treated0, 1)} → {fmt(model.untreated1, 1)}; tratado observado {fmt(treated0, 1)} → {fmt(model.treated1, 1)}. Todos los resultados son positivos, por lo que el logaritmo está definido. El efecto aditivo es {fmt(effect, 1)}.</>}</p>
    <p style={paragraph}>{en ? "In logarithms, observed DiD equals the true effect on that scale plus the difference in untreated changes. It can therefore have the opposite sign to the true effect: equal changes in levels do not imply equal changes in logs. In the initial model level DiD is positive and log DiD is negative, although the true log effect is positive." : "En logaritmos, el DiD observado es el efecto verdadero en esa escala más la diferencia entre los cambios sin tratamiento. Por eso puede tener signo contrario al efecto verdadero: la igualdad de cambios en niveles no implica igualdad de cambios en logaritmos. En el modelo inicial, el DiD en niveles es positivo y el DiD logarítmico es negativo, aunque el efecto logarítmico verdadero es positivo."}</p>
  </Widget>;
}
