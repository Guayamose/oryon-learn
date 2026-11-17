import { useMemo, useState } from 'react';
import { Button, Readout, Segmented, Slider, Widget, num, r2, rng, useNarrow } from '@/widgets/kit';
import { icpSample, icpTest } from './ICPModel';

const ICP_NAMES = ['X₁', 'X₂', 'D'];
const icpLabel = (mask: number) => {
  const names = ICP_NAMES.filter((_, j) => (mask & (1 << j)) !== 0);
  return names.length ? `{${names.join(', ')}}` : '∅';
};
const icpP = (p: number) => p < .001 ? '< 0,001' : num(p, 3);

export default function ICPInvariantEnvironments() {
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
  return <Widget layout="bottom" onReset={() => { setStrength(1); setN(150); setAlpha(.05); setSeed(272601); setSelected(3); }}
    hint="Cambia los entornos y examina qué subconjuntos mantienen una relación compatible con invariancia."
    controls={<>
      <Slider label="Intensidad de las intervenciones" min={0} max={1} step={.1} value={strength} onChange={setStrength} />
      <Segmented label="Observaciones por entorno" value={String(n)} onChange={value => setN(Number(value))} options={[60, 150, 300].map(value => ({ value: String(value), label: String(value) }))} />
      <Segmented label="Nivel α" value={String(alpha)} onChange={value => setAlpha(Number(value))} options={[.01, .05, .1].map(value => ({ value: String(value), label: num(value, 2) }))} />
      <Button onClick={() => setSeed(value => value + 1)}>Nueva muestra</Button>
    </>}
    readouts={<>
      <Readout label="Conjuntos no rechazados" value={valid ? `${accepted.length} de 8` : 'No disponible'} />
      <Readout label="Intersección ICP" value={valid ? icpLabel(intersection) : 'No disponible'} emphasis />
      <Readout label="Padres en este modelo" value="{X₁, X₂}" />
    </>}>
    <p style={textStyle}>Tres entornos con {n} observaciones cada uno. El modelo es Y = 1,4X₁ − X₂ + ε y D = 0,8Y + U + desplazamiento. Los ruidos son normales independientes; X₁ y X₂ son causas de Y y D es un descendiente. Con intensidad cero, los tres entornos tienen la misma distribución.</p>
    {!valid ? <p style={textStyle}>No se puede calcular el contraste por falta de rango o varianza residual. Cambia la muestra.</p> : <>
      <p style={textStyle}><strong>Ocho subconjuntos candidatos.</strong> La longitud indica el p-valor combinado, limitado a uno. Selecciona una fila para ver los dos contrastes. El umbral es α = {num(alpha, 2)}.</p>
      <div style={{ display: 'grid', gap: '0.35rem' }} role="group" aria-label="Contrastes de invariancia por subconjunto">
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
      {chosen && <p style={textStyle}><strong>{icpLabel(chosen.mask)}:</strong> p de coeficientes {icpP(chosen.pCoefficients)}; p de varianzas {icpP(chosen.pVariances)}; combinado {icpP(chosen.pCombined)}. {chosen.pCombined > alpha ? 'No se rechaza este conjunto.' : 'Se rechaza este conjunto.'}</p>}
      <p style={textStyle}>Se contrasta una media lineal común con una F global y la igualdad de varianzas con dos F; Bonferroni combina sus p-valores. Bajo errores normales independientes y las demás hipótesis del modelo, la intersección controla la inclusión de falsos padres al nivel indicado. No rechazar no demuestra invariancia; la intersección puede ser vacía o contener errores en una muestra. Si todos los conjuntos se rechazan, se devuelve ∅ por convenio.</p>
      <p style={textStyle}>En el modelo simulado la relación de Y se mantiene, mientras las intervenciones afectan a X₁, X₂ y D. Semilla {seed}. Los resultados cambian con la muestra y no garantizan recuperar todos los padres.</p>
    </>}
  </Widget>;
}
