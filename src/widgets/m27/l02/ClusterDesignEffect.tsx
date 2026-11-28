import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct, r2, rng } from '@/widgets/kit';
import { simulateClusters } from './cluster-model.mjs';

const REPEATS = 1600;

/** Tasas de rechazo simuladas bajo una nula verdadera, con las mismas muestras para cada método. */
export default function ClusterDesignEffect({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [groups, setGroups] = useState('8');
  const [size, setSize] = useState('50');
  const [rhoX, setRhoX] = useState(.5);
  const [rhoU, setRhoU] = useState(.1);
  const [seed, setSeed] = useState(1);
  const G = Number(groups), m = Number(size);
  const result = useMemo(() => simulateClusters({ groups: G, size: m, rhoX, rhoU, repetitions: REPEATS, seed: 270200+seed, rng }), [G,m,rhoX,rhoU,seed]);
  const scale = Math.min(1, Math.max(.15, ...result.intervals.map((v: number[]) => v[1])) * 1.08);
  const rows = [
    { label: english ? 'Classical' : 'Clásico', color: 'var(--viz-1)' },
    { label: 'HC1', color: 'var(--viz-2)' },
    { label: english ? 'Cluster CR1' : 'CR1 por grupo', color: 'var(--viz-3)' },
  ];
  return <Widget layout="bottom" hint={english ? "Compare the effect of increasing observations per group with increasing the number of groups." : "Compara el efecto de aumentar observaciones por grupo con el de aumentar el número de grupos."}
    onReset={() => { setGroups('8'); setSize('50'); setRhoX(.5); setRhoU(.1); setSeed(1); }}
    controls={<>
      <Segmented label={english ? "Number of groups G" : "Número de grupos G"} value={groups} onChange={setGroups} options={['8','15','30','50'].map(value => ({ value, label: value }))} />
      <Segmented label={english ? "Observations per group m" : "Observaciones por grupo m"} value={size} onChange={setSize} options={['10','25','50'].map(value => ({ value, label: value }))} />
      <Slider label={english ? "Within-group regressor correlation" : "Correlación del regresor dentro del grupo"} min={0} max={.8} step={.1} value={rhoX} onChange={setRhoX} />
      <Slider label={english ? "Within-group error correlation" : "Correlación del error dentro del grupo"} min={0} max={.8} step={.1} value={rhoU} onChange={setRhoU} />
      <Slider label={english ? "Seed" : "Semilla"} min={1} max={5} step={1} value={seed} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={english ? "Observations" : "Observaciones"} value={String(G*m)} />
      <Readout label={english ? "Approximate Moulton factor" : "Factor de Moulton aproximado"} value={num(result.approxFactor,2)} />
      <Readout label={english ? "Mean conditional factor" : "Factor condicional medio"} value={num(result.conditionalFactor,2)} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? <> In {REPEATS} independent simulated samples the true slope is zero. Each dot shows the rejection proportion of a nominal 5% two-sided test; its bar is a 95% Wilson Monte Carlo interval. All three methods use the same samples.</> : <> En {REPEATS} muestras simuladas independientes, la pendiente verdadera es cero. Cada punto muestra la proporción de rechazos de un contraste bilateral nominal del 5 %; la barra es su intervalo de Monte Carlo de Wilson al 95 %. Los tres métodos usan las mismas muestras.</>}</p>
    <div aria-label={english ? "Simulated rejection rates and Monte Carlo intervals" : "Tasas simuladas de rechazo e intervalos de Monte Carlo"}>
      {rows.map((row, i) => {
        const rate = result.rates[i], [lo, hi] = result.intervals[i];
        return <div key={row.label} style={{margin:'0.8rem 0'}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:'0.5rem',flexWrap:'wrap',fontSize:'var(--text-sm)',color:'var(--ink)'}}>
            <strong>{row.label}</strong><span>{pct(rate,1)}; {english ? 'CI' : 'IC'} [{pct(lo,1)}, {pct(hi,1)}]</span>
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
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "The vertical mark indicates 5%. Classical and HC1 tests use the normal quantile; CR1 uses correction G/(G−1) · (N−1)/(N−2) and t with G−1 degrees of freedom. None guarantees exact size with few groups." : <> La marca vertical indica el 5 %. El test clásico y HC1 usan el cuantil normal; CR1 usa la corrección G/(G−1) · (N−1)/(N−2) y t con G−1 grados de libertad. Ninguno garantiza tamaño exacto con pocos grupos.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Independent normal components are generated for each group: X=√ρX A+√(1−ρX) a and u=√ρu B+√(1−ρu) b; Y=u. Uppercase letters are shared by the group and lowercase letters individual. Regress Y on a constant and X; the model is exogenous by construction." : <> Para cada grupo se generan componentes normales independientes: X=√ρX A+√(1−ρX) a y u=√ρu B+√(1−ρu) b; Y=u. Las letras mayúsculas son comunes al grupo y las minúsculas, individuales. Regresamos Y sobre una constante y X; el modelo tiene exogeneidad por construcción.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "The approximate factor 1+(m−1)ρXρu compares slope variances under an ideal balanced design. In finite samples, when estimating the intercept, the exact factor conditional on each X is 1+ρu[Σg(Σi(Xgi−X̄))²/Σgi(Xgi−X̄)²−1]; its mean over replicates is shown. These are variance factors; standard error is multiplied by their square root." : <> El factor aproximado 1+(m−1)ρXρu compara varianzas de la pendiente bajo un diseño equilibrado ideal. En muestras finitas, al estimar el intercepto, el factor exacto condicionado en cada X es 1+ρu[Σg(Σi(Xgi−X̄))²/Σgi(Xgi−X̄)²−1]; se muestra su media sobre las réplicas. Son factores de varianza, no de error estándar: este último se multiplica por su raíz cuadrada.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "In this balanced model, setting either correlation to zero removes approximate Moulton inflation. This does not imply clustering is irrelevant in other designs or that CR1 always over-rejects: group count, design and simulation randomness matter." : <> En este modelo equilibrado, al anular cualquiera de las dos correlaciones desaparece la inflación aproximada de Moulton. Esto no afirma que la agrupación sea irrelevante en otros diseños ni que CR1 rechace siempre de más: el número de grupos, el diseño y el azar de la simulación importan.</>}</p>
  </Widget>;
}
