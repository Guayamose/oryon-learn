import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num, r2, type Series } from '@/widgets/kit';

const MAX_HORIZON = 60;

/** v₁ es la varianza del próximo retorno, ya conocida en el instante de predicción. */
function forecasts(first: number, longRun: number, persistence: number, horizon: number): number[] {
  const result: number[] = [];
  let v = first;
  for (let h = 1; h <= horizon; h++) {
    result.push(v);
    v = (1 - persistence) * longRun + persistence * v;
  }
  return result;
}

export default function VolTermStructure() {
  const [persistence, setPersistence] = useState(0.96);
  const [initialPercent, setInitialPercent] = useState(2);
  const [longPercent, setLongPercent] = useState(1);
  const [horizon, setHorizon] = useState(21);
  const data = useMemo(() => {
    const longRun = (longPercent / 100) ** 2;
    const first = (initialPercent / 100) ** 2;
    const chosen = forecasts(first, longRun, persistence, MAX_HORIZON);
    const below = forecasts(longRun * 0.25, longRun, persistence, MAX_HORIZON);
    const above = forecasts(longRun * 2.25, longRun, persistence, MAX_HORIZON);
    let total = 0;
    const cumulative = chosen.map((v) => { total += v; return total; });
    const term: Series[] = [
      { name: 'Nivel elegido', color: 'var(--viz-1)', points: chosen.map((v, i) => [i + 1, 100 * Math.sqrt(v)]) },
      { name: 'Mitad del nivel de largo plazo', color: 'var(--viz-3)', points: below.map((v, i) => [i + 1, 100 * Math.sqrt(v)]) },
      { name: '1.5 veces el nivel de largo plazo', color: 'var(--viz-5)', points: above.map((v, i) => [i + 1, 100 * Math.sqrt(v)]) },
      { name: 'Largo plazo', color: 'var(--ink-3)', dashed: true, points: [[1, longPercent], [MAX_HORIZON, longPercent]] },
    ];
    const accumulated: Series[] = [
      { name: 'GARCH: sumar varianzas', color: 'var(--viz-1)', points: cumulative.map((v, i) => [i + 1, 100 * Math.sqrt(v)]) },
      { name: 'Referencia: congelar σ₁', color: 'var(--viz-2)', dashed: true, points: cumulative.map((_, i) => [i + 1, initialPercent * Math.sqrt(i + 1)]) },
    ];
    return { longRun, first, chosen, cumulative, term, accumulated };
  }, [initialPercent, longPercent, persistence]);
  const varianceSum = data.cumulative[horizon - 1];
  const halfLife = Math.log(0.5) / Math.log(persistence);

  return <Widget
    hint="Empieza por encima y por debajo del nivel de largo plazo; después acerca la persistencia a uno y cambia el horizonte."
    onReset={() => { setPersistence(0.96); setInitialPercent(2); setLongPercent(1); setHorizon(21); }}
    controls={<>
      <Slider label="Persistencia α + β" value={persistence} min={0.5} max={0.99} step={0.01} onChange={setPersistence} format={(v) => num(v, 2)} />
      <Slider label="Volatilidad prevista a un paso (%)" value={initialPercent} min={0.2} max={4} step={0.1} onChange={setInitialPercent} format={(v) => num(v, 1)} />
      <Slider label="Volatilidad de largo plazo (%)" value={longPercent} min={0.2} max={2} step={0.1} onChange={setLongPercent} format={(v) => num(v, 1)} />
      <Slider label="Horizonte en sesiones H" value={horizon} min={1} max={MAX_HORIZON} step={1} onChange={setHorizon} />
    </>}
    readouts={<>
      <Readout label={`Volatilidad prevista en h = ${horizon}`} value={`${num(100 * Math.sqrt(data.chosen[horizon - 1]), 3)} %`} emphasis />
      <Readout label="Desviación del retorno acumulado" value={`${num(100 * Math.sqrt(varianceSum), 3)} %`} emphasis />
      <Readout label="Volatilidad diaria equivalente" value={`${num(100 * Math.sqrt(varianceSum / horizon), 3)} %`} />
      <Readout label="Suma de varianzas, escala decimal" value={num(varianceSum, 6)} />
      <Readout label="Semivida de la desviación de varianza" value={`${num(halfLife, 1)} sesiones`} />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Raíz de la varianza prevista de cada retorno futuro, en porcentaje diario.</p>
      <LineChart series={data.term} x={{ label: 'sesión futura h' }} marker={r2(horizon)} height={220} endDots={false} hover={false} />
      <p style={{ margin: '0.5rem 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Desviación típica acumulada hasta cada horizonte, en porcentaje.</p>
      <LineChart series={data.accumulated} x={{ label: 'sesiones acumuladas H' }} marker={r2(horizon)} height={220} endDots={false} hover={false} />
      <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        Sea v₁ = σ²ₜ₊₁, la varianza del próximo retorno conocida en t, y v̄ = ω/(1−α−β). La primera curva usa el v₁ elegido; las otras dos parten de la mitad y de 1.5 veces la volatilidad de largo plazo. Para h ≥ 1, Eₜ[σ²ₜ₊ₕ] = v̄ + (α+β)^(h−1)(v₁−v̄). Su raíz no es, en general, Eₜ[σₜ₊ₕ].
      </p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        La varianza acumulada se calcula sumando las H varianzas previstas; su raíz es la desviación típica de la suma de retornos si la media futura es constante o determinista y las innovaciones son diferencias de martingala. La referencia discontinua congela la volatilidad del primer paso: no es el pronóstico GARCH. Para una media futura dinámica o autocovarianzas, la varianza del retorno acumulado requiere términos adicionales.
      </p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        El modelo supone ω &gt; 0, α,β ≥ 0, perturbaciones estandarizadas independientes con media 0 y segundo momento 1, y α+β &lt; 1. El control fija v̄ y la persistencia, de modo que ω = (1−α−β)v̄. La semivida log(1/2)/log(α+β) describe la reversión de la desviación de varianza. La escala diaria equivalente es √(Σvₕ/H); ninguna cifra se anualiza. H = 21 representa aquí 21 sesiones, no todos los meses de calendario.
      </p>
    </div>
  </Widget>;
}
