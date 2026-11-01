import { useMemo, useState } from 'react';
import { Legend, Plot, PointMark, Slider, Widget, num, usePlot, type Vec2 } from '@/widgets/kit';
import data from './guidance-data.json';

function logTilt(x: number, w: number): number {
  const variance = data.std * data.std;
  const logits = data.centers.map(center => -.5 * (x-center)**2 / variance);
  const peak = Math.max(...logits);
  const norm = peak + Math.log(logits.reduce((a, value) => a+Math.exp(value-peak),0));
  return logits[data.class] + w*(logits[data.class]-norm);
}

function Contours({ w, xmin, xmax }: { w: number; xmin: number; xmax: number }) {
  const { sx, sy } = usePlot();
  const levels = [.15,.35,.65];
  const grid = Array.from({length: 181},(_,i) => xmin+(xmax-xmin)*i/180);
  const logp = grid.map(x => logTilt(x,w));
  const max = Math.max(...logp);
  const paths = levels.flatMap((fraction, level) => {
    const parts: string[][] = []; let current: string[] = [];
    grid.forEach((x,i) => {
      const height = 2*(logp[i]-max-Math.log(fraction));
      if (height >= 0) {
        if (!current.length && i > 0) {
          const previous = 2*(logp[i-1]-max-Math.log(fraction));
          const edge = grid[i-1] + (x-grid[i-1])*(-previous)/(height-previous);
          current.push(`${sx(edge)},${sy(0)}`);
        }
        current.push(`${sx(x)},${sy(data.std*Math.sqrt(height))}`);
      } else if (current.length) {
        const previous = 2*(logp[i-1]-max-Math.log(fraction));
        const edge = grid[i-1] + (x-grid[i-1])*previous/(previous-height);
        current.push(`${sx(edge)},${sy(0)}`);
        parts.push(current); current = [];
      }
    });
    if (current.length) parts.push(current);
    return parts.flatMap((upper,j) => {
      const lower = upper.map(value => {
        const [x,y] = value.split(',').map(Number);
        return `${x},${2*sy(0)-y}`;
      });
      return [<polyline key={`${level}-${j}-up`} points={upper.join(' ')} fill="none" stroke="var(--viz-2)" strokeOpacity={.65+.15*level} strokeWidth="1.4" />,
              <polyline key={`${level}-${j}-down`} points={lower.join(' ')} fill="none" stroke="var(--viz-2)" strokeOpacity={.65+.15*level} strokeWidth="1.4" />];
    });
  });
  return <>{paths}</>;
}

export default function GuidanceScale2D() {
  const [w, setW] = useState(0);
  const record = data.records[w];
  const xmin = -2.6, xmax = useMemo(() => Math.max(3.8,...record.samples.map(p=>p[0]))+.4,[record]);
  return <Widget layout="bottom" hint="Cambia la fuerza y compara la inclinada con los puntos generados." onReset={()=>setW(0)}
    controls={<Slider label="Guía w" value={w} min={0} max={10} step={1} onChange={setW} />}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>Media x, sampler</span><br/><strong>{num(record.mean_generated,3)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>Media x, inclinada</span><br/><strong>{num(record.mean_tilted,3)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>KS en x, 128 puntos</span><br/><strong>{num(record.ks,3)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .6rem'}}>Los contornos representan la densidad inclinada en t=0; los puntos muestran el resultado de integrar la EDO guiada.</p>
    <div style={{maxWidth:580,margin:'0 auto'}}><Plot x={[xmin,xmax]} y={[-2.7,2.7]} height={340} equal xLabel="x₁" yLabel="x₂" ariaLabel="Muestras de guía y contornos de densidad inclinada">
      <Contours w={w} xmin={xmin} xmax={xmax} />
      {record.samples.map((p,i)=><PointMark key={i} at={p as Vec2} color="var(--viz-1)" r={2.4} />)}
    </Plot></div>
    <Legend items={[{label:'EDO guiada',color:'var(--viz-1)'},{label:'Contornos de la inclinada',color:'var(--viz-2)'}]}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>Modelo explícito: tres clases gaussianas equiprobables, medias (−1,3; 0), (0; 0), (1,3; 0), desviación 0,65. Clase solicitada: la última. Se usa w=0 para el score condicional y la escala alternativa es 1+w. Los 128 estados iniciales se muestrean de la inclinada terminal mediante CDF; la integración RK45 usa scores exactos. La coordenada y se transporta analíticamente porque es independiente de la clase.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Los puntos proceden de <code>export_guidance.py</code>, con semillas 2101 y 2102; los contornos usan el modelo analítico. Las curvas se normalizan respecto de su máximo, no comparan masas entre niveles. Una muestra finita no demuestra igualdad de leyes: la guía da el score de cada inclinada instantánea, pero sus dinámicas no tienen por qué conservar esa familia de marginales.</p>
  </Widget>;
}
