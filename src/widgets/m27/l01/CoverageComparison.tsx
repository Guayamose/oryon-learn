import { useMemo, useState } from 'react';
import { Histogram, Readout, Segmented, Slider, Widget, num, pct, rng } from '@/widgets/kit';
import { simulateCoverage } from './coverage-model.mjs';

type Kind = 'homocedastica' | 'heterocedastica' | 'colas';
const REPEATS = 3000;
const Z = 1.959963984540054;

/** Coberturas de dos intervalos construidos sobre las mismas muestras. */
export default function CoverageComparison() {
  const [kind, setKind] = useState<Kind>('heterocedastica');
  const [n, setN] = useState(200);
  const [seed, setSeed] = useState(1);
  const result = useMemo(() => simulateCoverage({ kind, n, repetitions: REPEATS, seed: 270100+seed, rng }), [kind,n,seed]);
  const normalized = useMemo(() => Array.from(result.slopes as Float64Array, value => Math.sqrt(n)*(value-1)), [result,n]);
  const outside = normalized.filter(value => Math.abs(value)>8).length;
  const asymptoticSD = kind === 'heterocedastica' ? Math.sqrt(3) : 1;
  const density = (x: number) => Math.exp(-x*x/(2*asymptoticSD**2))/(asymptoticSD*Math.sqrt(2*Math.PI));
  const pairedHalf = Z*result.pairedDifferenceSE;
  const pairedLow = Math.max(-1,result.pairedDifference-pairedHalf);
  const pairedHigh = Math.min(1,result.pairedDifference+pairedHalf);
  const rows: Array<{ label: string; value: number; interval: number[]; color: string }> = [
    { label: 'Clásico', value: result.classicCoverage, interval: result.classicInterval, color: 'var(--viz-1)' },
    { label: 'HC0', value: result.hc0Coverage, interval: result.hc0Interval, color: 'var(--viz-2)' },
  ];
  return <Widget layout="bottom" hint="Cambia el error y el tamaño de muestra para comparar coberturas sobre las mismas réplicas."
    onReset={() => { setKind('heterocedastica'); setN(200); setSeed(1); }}
    controls={<>
      <Segmented label="Distribución del error" value={kind} onChange={setKind} options={[
        { value: 'homocedastica', label: 'Varianza constante' },
        { value: 'heterocedastica', label: 'Varianza creciente' },
        { value: 'colas', label: 'Colas pesadas' },
      ]} />
      <Slider label="Observaciones por réplica" value={n} min={50} max={500} step={50} onChange={setN} />
      <Slider label="Semilla" value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label="Cobertura clásica" value={pct(result.classicCoverage,1)} emphasis />
      <Readout label="Cobertura HC0" value={pct(result.hc0Coverage,1)} emphasis />
      <Readout label="HC0 menos clásica" value={`${num(100*result.pairedDifference,1)} puntos porcentuales`} />
      <Readout label="n × error cuadrático medio de la pendiente" value={num(result.scaledMSE,2)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Cada muestra contiene {n} pares independientes. El histograma recoge √n(β̂₁−1) de {REPEATS} regresiones con intercepto; la curva compara con su límite normal para el modelo elegido.</p>
    <Histogram values={normalized} bins={32} domain={[-8,8]} density height={220} name="Pendientes simuladas"
      color="var(--viz-1)" x={{ label: '√n(β̂₁−1)' }}
      overlay={{ f: density, name: 'Normal asintótica', color: 'var(--viz-2)' }} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>El gráfico recorta a [−8, 8]: {outside} de {REPEATS} pendientes quedan fuera. La densidad sigue normalizada por todas las réplicas.</p>
    <p style={{ color: 'var(--ink)', fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: '0.3rem' }}>Cobertura e intervalo Wilson del 95 % por simulación</p>
    <div aria-label="Comparación de coberturas y sus intervalos de Monte Carlo">
      {rows.map(row => <div key={row.label} style={{ display: 'grid', gridTemplateColumns: '4.5rem minmax(0, 1fr)', gap: '0.5rem', alignItems: 'center', margin: '0.45rem 0' }}>
        <span style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{row.label}</span>
        <div style={{ height: '1.4rem', position: 'relative' }}>
          <div style={{ position: 'absolute', top: '50%', width: '100%', height: 2, background: 'var(--line)' }} />
          <div style={{ position: 'absolute', top: '50%', left: '95%', height: '1.3rem', width: 1, transform: 'translateY(-50%)', background: 'var(--ink-2)' }} />
          <div style={{ position: 'absolute', top: '50%', left: `${100*row.interval[0]}%`, width: `${100*(row.interval[1]-row.interval[0])}%`, height: 4, transform: 'translateY(-50%)', background: row.color }} />
          <div style={{ position: 'absolute', top: '50%', left: `${100*row.value}%`, width: 10, height: 10, transform: 'translate(-50%, -50%)', borderRadius: '50%', background: row.color }} />
        </div>
        <span style={{ gridColumn: '1 / -1', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{pct(row.value,1)}; IC Monte Carlo [{pct(row.interval[0],1)}, {pct(row.interval[1],1)}]</span>
      </div>)}
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginLeft: '5rem' }}><span>0 %</span><span>100 %</span></div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>La marca vertical señala el 95 % nominal. Diferencia HC0 menos clásico: {num(100*result.pairedDifference,1)} puntos porcentuales; intervalo normal pareado aproximado [{num(100*pairedLow,1)}, {num(100*pairedHigh,1)}]. Los dos intervalos se calculan sobre cada misma muestra, por eso la incertidumbre de la diferencia usa los desacuerdos emparejados.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Modelo: X y ε independientes, X normal estándar, Y=1+X+u. El error u es ε normal, Xε normal condicionalmente o una t de 3 grados de libertad dividida por √3, según el control. Los intervalos usan el cuantil normal 1,96; el clásico estima varianza residual común y HC0 usa residuos al cuadrado. El modelo de colas tiene varianza finita y cuarto momento infinito.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Con u=Xε, √n(β̂₁−1) tiene varianza límite 3, pero el error estándar clásico converge al valor basado en 1: su cobertura límite es {pct(0.7421913594639308,1)}. En los otros dos casos su límite es 95 %. Son límites del modelo, no garantías para una muestra finita: HC0 también puede infracubrir.</p>
  </Widget>;
}
