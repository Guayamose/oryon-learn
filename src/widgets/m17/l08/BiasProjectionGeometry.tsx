import { useState } from 'react';
import { Readout, Slider, Toggle, Widget, num, pct } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

const POINTS = [
  {label:'A1', group:1, delta:-.2}, {label:'A2', group:1, delta:0}, {label:'A3', group:1, delta:.2},
  {label:'B1', group:-1, delta:-.2}, {label:'B2', group:-1, delta:0}, {label:'B3', group:-1, delta:.2},
];

export function calculateProjection(intensity: number, neutralize: boolean) {
  return POINTS.map(p => ({...p, x:neutralize ? 0 : p.group, y:p.group * intensity + p.delta}));
}

export default function BiasProjectionGeometry({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [correlation, setCorrelation] = useState(.7), [neutralize, setNeutralize] = useState(false);
  // Construcción explícita: (grupo, grupo × intensidad + desviación fija).
  const points = calculateProjection(correlation, neutralize);
  const correct = points.filter(p => (p.y > 0 ? 1 : -1) === p.group).length;
  const maxProjection = Math.max(...points.map(p => Math.abs(p.x)));
  const x = (v:number) => 200 + 120*v, y = (v:number) => 155 - 100*v;
  const reset = () => {setCorrelation(.7);setNeutralize(false);};
  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Projection of a direction in a geometric example' : 'Proyección de una dirección en un ejemplo geométrico'} onReset={reset}
    hint={english ? 'Remove the first coordinate and check whether the second still separates the groups in this example.' : 'Elimina la primera coordenada y comprueba si la segunda todavía separa los grupos de este ejemplo.'}>
    <div style={{display:'grid',gap:8}}>
      <Slider label={english ? 'Pattern intensity in the control direction' : 'Intensidad del patrón en la dirección de control'} min={0} max={1} step={.1} value={correlation} onChange={setCorrelation} format={v=>num(v,1)}/>
      <Toggle label={english ? 'Remove the component along g' : 'Eliminar la componente en g'} checked={neutralize} onChange={setNeutralize}/>
    </div>
    <div style={{display:'flex',gap:20,flexWrap:'wrap',marginTop:12}}><Readout label={english ? 'Maximum absolute projection onto g' : 'Máxima proyección absoluta sobre g'} value={num(maxProjection,1)}/><Readout label={english ? 'Accuracy of threshold on h for these six points' : 'Acierto del umbral en h, sobre estas seis piezas'} value={pct(correct/points.length,0)}/></div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{english ? 'A toy model, not occupation data or a measurement of people: each A point has first coordinate +1 and each B has −1. The second coordinate is group × intensity plus a fixed offset of −0.2, 0, or +0.2. The control classifier assigns A if that coordinate is positive and B otherwise.' : 'Modelo de juguete, no datos de profesiones ni medida de personas: cada pieza A tiene primera coordenada +1 y cada B tiene −1. Su segunda coordenada es grupo × intensidad más una desviación fija de −0,2, 0 o +0,2. El clasificador de control asigna A si esa segunda coordenada es positiva y B en otro caso.'}</p>
    <svg viewBox="0 0 400 315" role="img" aria-label={english ? 'Six synthetic points in the plane: first coordinate g, second coordinate h' : 'Seis puntos sintéticos en el plano: primera coordenada g, segunda coordenada h'} style={{display:'block',width:'100%',height:'auto',maxWidth:560}}>
      <line x1="50" x2="350" y1={y(0)} y2={y(0)} stroke="var(--line)"/><line x1={x(0)} x2={x(0)} y1="25" y2="285" stroke="var(--line)"/>
      {points.map(p=><g key={p.label}>{p.group===1?<circle cx={x(p.x)} cy={y(p.y)} r="8" fill="var(--viz-1)"/>:<rect x={x(p.x)-5} y={y(p.y)-5} width="10" height="10" fill="var(--viz-2)"/>}<text x={x(p.x)+(p.group===1?-11:11)} y={y(p.y)+4} textAnchor={p.group===1?'end':'start'} fontSize="12" fill="var(--ink)">{p.label}</text></g>)}
      <text x="350" y={y(0)+17} textAnchor="end" fill="var(--ink)" fontSize="11">g</text><text x={x(0)+9} y="30" fill="var(--ink)" fontSize="11">h</text>
    </svg>
    <p aria-live="polite" style={{fontSize:'var(--text-sm)'}}>{english ? 'Each point is transformed by' : 'Cada punto se transforma mediante'} (x,y) → ({neutralize?'0':'x'},y). {english ? 'The projection onto g ' : 'La proyección sobre g '}{neutralize?(english ? 'is zero for all points' : 'es cero para todos'):(english ? 'still contains the first coordinate' : 'todavía contiene la primera coordenada')}; {english ? 'the threshold on h gets' : 'el umbral sobre h acierta'} {correct} {english ? 'of' : 'de'} {points.length} {english ? 'examples in this constructed model correct.' : 'ejemplos de este modelo construido.'}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{english ? 'Removing a coordinate is an algebraic guarantee about that direction, not a guarantee about every classifier or association. The intensity builds cases where the control threshold retains information or ceases to separate it; the result here is not a measurement of bias in a corpus. The work by Gonen and Goldberg cited in the text studies real embeddings using its own protocol.' : 'Eliminar una coordenada es una garantía algebraica sobre esa dirección, no una garantía sobre todo clasificador o asociación. La intensidad permite construir casos en los que el umbral de control conserva información o deja de separarla; el resultado aquí no es una medición de sesgo en un corpus. El trabajo de Gonen y Goldberg citado en el texto estudia embeddings reales con su propio protocolo.'}</p>
  </Widget>;
}
