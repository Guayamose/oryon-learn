import { useMemo, useState } from 'react';
import { Button, Readout, Segmented, Slider, Widget, num, r2, rng, useNarrow } from '@/widgets/kit';
import { icpSample, icpTest } from './ICPModel';

const ICP_NAMES = ['X₁', 'X₂', 'D'];
const icpLabel = (mask: number) => {
  const names = ICP_NAMES.filter((_, j) => (mask & (1 << j)) !== 0);
  return names.length ? `{${names.join(', ')}}` : '∅';
};
const icpP = (p: number) => p < .001 ? '< 0,001' : num(p, 3);

export default function ICPInvariantEnvironments({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [strength, setStrength] = useState(1);
  const [n, setN] = useState(150);
  const [alpha, setAlpha] = useState(.05);
  const [seed, setSeed] = useState(272601);
  const [selected, setSelected] = useState(3);
  const narrow = useNarrow();
  const rows = useMemo(() => icpSample(n, strength, rng(seed).normal), [n, seed, strength]);
  const tests = useMemo(() => Array.from({ length: 8 }, (_, mask) => icpTest(rows, mask)), [rows]);
  const valid = tests.every(test => test !== null);
  const accepted = tests.filter(test => test !== null).filter(test => test.pCombined > alpha);
  const intersection = accepted.length ? accepted.reduce((mask, test) => mask & test.mask, 7) : 0;
  const chosen = tests[selected];
  const textStyle = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  return <Widget locale={locale} layout="bottom" onReset={() => { setStrength(1); setN(150); setAlpha(.05); setSeed(272601); setSelected(3); }}
    hint={en ? "Change environments and inspect which subsets retain a relationship compatible with invariance." : "Cambia los entornos y examina qué subconjuntos mantienen una relación compatible con invariancia."}
    controls={<>
      <Slider label={en ? "Intervention strength" : "Intensidad de las intervenciones"} min={0} max={1} step={.1} value={strength} onChange={setStrength} />
      <Segmented label={en ? "Observations per environment" : "Observaciones por entorno"} value={String(n)} onChange={value => setN(Number(value))} options={[60, 150, 300].map(value => ({ value: String(value), label: String(value) }))} />
      <Segmented label={en ? "Level α" : "Nivel α"} value={String(alpha)} onChange={value => setAlpha(Number(value))} options={[.01, .05, .1].map(value => ({ value: String(value), label: num(value, 2) }))} />
      <Button onClick={() => setSeed(value => value + 1)}>{en ? 'New sample' : 'Nueva muestra'}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "Non-rejected sets" : "Conjuntos no rechazados"} value={valid ? `${accepted.length} ${en ? 'of' : 'de'} 8` : (en ? 'Unavailable' : 'No disponible')} />
      <Readout label={en ? "ICP intersection" : "Intersección ICP"} value={valid ? icpLabel(intersection) : (en ? 'Unavailable' : 'No disponible')} emphasis />
      <Readout label={en ? "Parents in this model" : "Padres en este modelo"} value="{X₁, X₂}" />
    </>}>
    <p style={textStyle}>{en ? <>Three environments with {n} observations each. The model is Y = 1.4X₁ − X₂ + ε and D = 0.8Y + U + shift. Noises are independent normal; X₁ and X₂ cause Y and D is a descendant. At zero strength all three environments have the same distribution.</> : <>Tres entornos con {n} observaciones cada uno. El modelo es Y = 1,4X₁ − X₂ + ε y D = 0,8Y + U + desplazamiento. Los ruidos son normales independientes; X₁ y X₂ son causas de Y y D es un descendiente. Con intensidad cero, los tres entornos tienen la misma distribución.</>}</p>
    {!valid ? <p style={textStyle}>{en ? "The test cannot be computed due to insufficient rank or residual variance. Change the sample." : "No se puede calcular el contraste por falta de rango o varianza residual. Cambia la muestra."}</p> : <>
      <p style={textStyle}>{en ? <><strong>Eight candidate subsets.</strong> Length indicates the combined p-value, capped at one. Select a row for both tests. Threshold is α = {num(alpha, 2)}.</> : <><strong>Ocho subconjuntos candidatos.</strong> La longitud indica el p-valor combinado, limitado a uno. Selecciona una fila para ver los dos contrastes. El umbral es α = {num(alpha, 2)}.</>}</p>
      <div style={{ display: 'grid', gap: '0.35rem' }} role="group" aria-label={en ? "Invariance tests by subset" : "Contrastes de invariancia por subconjunto"}>
        {tests.map(test => {
          if (!test) return null;
          const keep = test.pCombined > alpha;
          return <button key={test.mask} type="button" onClick={() => setSelected(test.mask)} aria-pressed={selected === test.mask}
            style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(82px,100px) minmax(30px,1fr) 70px' : 'minmax(90px,120px) minmax(30px,1fr) 70px', alignItems: 'center', gap: '.5rem', padding: '.42rem .5rem', border: selected === test.mask ? '2px solid var(--viz-1)' : '1px solid var(--line)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', textAlign: 'left', cursor: 'pointer' }}>
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>{icpLabel(test.mask)}</span>
            <span aria-hidden="true" style={{ height: 12, background: 'var(--viz-grid)', borderRadius: 4, position: 'relative', overflow: 'hidden' }}>
              <span style={{ display: 'block', width: `${r2(100*test.pCombined)}%`, height: '100%', background: keep ? 'var(--viz-1)' : 'var(--viz-8)' }} />
              <span style={{ position: 'absolute', left: `${100*alpha}%`, top: 0, bottom: 0, width: 2, background: 'var(--ink)' }} />
            </span>
            <span style={{ fontSize: 'var(--text-sm)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{icpP(test.pCombined)}</span>
          </button>;
        })}
      </div>
      {chosen && <p style={textStyle}><strong>{icpLabel(chosen.mask)}:</strong> {en ? 'coefficient p' : 'p de coeficientes'} {icpP(chosen.pCoefficients)}; {en ? 'variance p' : 'p de varianzas'} {icpP(chosen.pVariances)}; {en ? 'combined' : 'combinado'} {icpP(chosen.pCombined)}. {chosen.pCombined > alpha ? (en ? 'This set is not rejected.' : 'No se rechaza este conjunto.') : (en ? 'This set is rejected.' : 'Se rechaza este conjunto.')}</p>}
      <p style={textStyle}>{en ? "A global F tests a common linear mean and two F tests compare variances; Bonferroni combines their p-values. Under independent normal errors and the other model assumptions, the intersection controls inclusion of false parents at the stated level. Non-rejection does not prove invariance; the intersection may be empty or contain errors in a sample. If every set is rejected, ∅ is returned by convention." : "Se contrasta una media lineal común con una F global y la igualdad de varianzas con dos F; Bonferroni combina sus p-valores. Bajo errores normales independientes y las demás hipótesis del modelo, la intersección controla la inclusión de falsos padres al nivel indicado. No rechazar no demuestra invariancia; la intersección puede ser vacía o contener errores en una muestra. Si todos los conjuntos se rechazan, se devuelve ∅ por convenio."}</p>
      <p style={textStyle}>{en ? <>In the simulated model Y’s relationship is maintained while interventions affect X₁, X₂ and D. Seed {seed}. Results change with the sample and do not guarantee recovery of all parents.</> : <>En el modelo simulado la relación de Y se mantiene, mientras las intervenciones afectan a X₁, X₂ y D. Semilla {seed}. Los resultados cambian con la muestra y no garantizan recuperar todos los padres.</>}</p>
    </>}
  </Widget>;
}
