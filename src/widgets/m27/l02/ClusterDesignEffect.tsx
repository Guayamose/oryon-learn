import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct, r2, rng } from '@/widgets/kit';
import { simulateClusters } from './cluster-model.mjs';

const REPEATS = 1600;

/** Tasas de rechazo simuladas bajo una nula verdadera, con las mismas muestras para cada método. */
export default function ClusterDesignEffect() {
  const [groups, setGroups] = useState('8');
  const [size, setSize] = useState('50');
  const [rhoX, setRhoX] = useState(.5);
  const [rhoU, setRhoU] = useState(.1);
  const [seed, setSeed] = useState(1);
  const G = Number(groups), m = Number(size);
  const result = useMemo(() => simulateClusters({ groups: G, size: m, rhoX, rhoU, repetitions: REPEATS, seed: 270200+seed, rng }), [G,m,rhoX,rhoU,seed]);
  const scale = Math.min(1, Math.max(.15, ...result.intervals.map((v: number[]) => v[1])) * 1.08);
  const rows = [
    { label: 'Clásico', color: 'var(--viz-1)' },
    { label: 'HC1', color: 'var(--viz-2)' },
    { label: 'CR1 por grupo', color: 'var(--viz-3)' },
  ];
  return <Widget layout="bottom" hint="Compara el efecto de aumentar observaciones por grupo con el de aumentar el número de grupos."
    onReset={() => { setGroups('8'); setSize('50'); setRhoX(.5); setRhoU(.1); setSeed(1); }}
    controls={<>
      <Segmented label="Número de grupos G" value={groups} onChange={setGroups} options={['8','15','30','50'].map(value => ({ value, label: value }))} />
      <Segmented label="Observaciones por grupo m" value={size} onChange={setSize} options={['10','25','50'].map(value => ({ value, label: value }))} />
      <Slider label="Correlación del regresor dentro del grupo" min={0} max={.8} step={.1} value={rhoX} onChange={setRhoX} />
      <Slider label="Correlación del error dentro del grupo" min={0} max={.8} step={.1} value={rhoU} onChange={setRhoU} />
      <Slider label="Semilla" min={1} max={5} step={1} value={seed} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label="Observaciones" value={String(G*m)} />
      <Readout label="Factor de Moulton aproximado" value={num(result.approxFactor,2)} />
      <Readout label="Factor condicional medio" value={num(result.conditionalFactor,2)} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>En {REPEATS} muestras simuladas independientes, la pendiente verdadera es cero. Cada punto muestra la proporción de rechazos de un contraste bilateral nominal del 5 %; la barra es su intervalo de Monte Carlo de Wilson al 95 %. Los tres métodos usan las mismas muestras.</p>
    <div aria-label="Tasas simuladas de rechazo e intervalos de Monte Carlo">
      {rows.map((row, i) => {
        const rate = result.rates[i], [lo, hi] = result.intervals[i];
        return <div key={row.label} style={{margin:'0.8rem 0'}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:'0.5rem',flexWrap:'wrap',fontSize:'var(--text-sm)',color:'var(--ink)'}}>
            <strong>{row.label}</strong><span>{pct(rate,1)}; IC [{pct(lo,1)}, {pct(hi,1)}]</span>
          </div>
          <div style={{position:'relative',height:'1.3rem'}}>
            <div style={{position:'absolute',top:'50%',width:'100%',height:2,background:'var(--line)'}} />
            <div style={{position:'absolute',top:'5%',left:`${r2(100*.05/scale)}%`,height:'90%',width:1,background:'var(--ink-2)'}} />
            <div style={{position:'absolute',top:'50%',left:`${r2(100*lo/scale)}%`,width:`${r2(100*(hi-lo)/scale)}%`,height:4,background:row.color,transform:'translateY(-50%)'}} />
            <div style={{position:'absolute',top:'50%',left:`${r2(100*rate/scale)}%`,width:10,height:10,borderRadius:'50%',background:row.color,transform:'translate(-50%, -50%)'}} />
          </div>
        </div>;
      })}
      <div style={{display:'flex',justifyContent:'space-between',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}><span>0 %</span><span>{pct(scale,0)}</span></div>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>La marca vertical indica el 5 %. El test clásico y HC1 usan el cuantil normal; CR1 usa la corrección G/(G−1) · (N−1)/(N−2) y t con G−1 grados de libertad. Ninguno garantiza tamaño exacto con pocos grupos.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Para cada grupo se generan componentes normales independientes: X=√ρX A+√(1−ρX) a y u=√ρu B+√(1−ρu) b; Y=u. Las letras mayúsculas son comunes al grupo y las minúsculas, individuales. Regresamos Y sobre una constante y X; el modelo tiene exogeneidad por construcción.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>El factor aproximado 1+(m−1)ρXρu compara varianzas de la pendiente bajo un diseño equilibrado ideal. En muestras finitas, al estimar el intercepto, el factor exacto condicionado en cada X es 1+ρu[Σg(Σi(Xgi−X̄))²/Σgi(Xgi−X̄)²−1]; se muestra su media sobre las réplicas. Son factores de varianza, no de error estándar: este último se multiplica por su raíz cuadrada.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>En este modelo equilibrado, al anular cualquiera de las dos correlaciones desaparece la inflación aproximada de Moulton. Esto no afirma que la agrupación sea irrelevante en otros diseños ni que CR1 rechace siempre de más: el número de grupos, el diseño y el azar de la simulación importan.</p>
  </Widget>;
}
