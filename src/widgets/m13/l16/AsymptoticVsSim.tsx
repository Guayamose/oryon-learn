import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LineChart, num, useNarrow } from '@/widgets/kit';
import { exactRisk, hastieRisk, simulateMinNorm } from './lib';

/*
  Interactivo 4 de m13-l16: teoría asintótica frente a simulación finita.
  Pregunta: ¿cuánto se parece la fórmula de Hastie et al. (p, n → ∞) a lo que pasa con n = 10, 25 o 50?
  ¿Dónde está el mínimo global del riesgo?
  - Bien especificado (teorema 1): R(γ) = σ²γ/(1 − γ) si γ < 1; r²(1 − 1/γ) + σ²/(γ − 1) si γ > 1, con r² = 1.
  - Mal especificado con sesgo de aproximación polinómico (teorema 4 y ecuación 22): la fracción de señal
    capturada por las p características observadas es κ(γ) = 1 − (1 + γ)^(−a); lo no observado actúa como ruido
    extra r²(1 − κ) en entrenamiento y como sesgo irreducible r²(1 − κ) en test.
  Simulación: x ~ N(0, I_p), mínima norma por la ecuación normal del lado pequeño, 40 repeticiones por punto.
*/

const C_TH = 'var(--ink-2)';
const C_EX = 'var(--viz-1)';
const C_SIM = 'var(--viz-5)';
type Model = 'well' | 'mis';

export default function AsymptoticVsSim() {
  const narrow = useNarrow();
  const [lsnr, setLsnr] = useState(Math.log10(5));
  const [n, setN] = useState<'10' | '25' | '50'>('25');
  const [model, setModel] = useState<Model>('well');
  const [a, setA] = useState(1);
  const snr = 10 ** lsnr;
  const r2 = 1;
  const s2 = r2 / snr;
  const N = Number(n);
  const kappa = (g: number) => (model === 'well' ? 1 : 1 - (1 + g) ** -a);
  // riesgo con la sustitución r² → r²κ, σ² → σ² + r²(1 − κ), más el sesgo de mala especificación r²(1 − κ)
  const risk = (g: number, f: (gg: number, rr: number, ss: number) => number) => {
    const k = kappa(g);
    return r2 * (1 - k) + f(g, r2 * k, s2 + r2 * (1 - k));
  };

  const theory = useMemo(() => {
    const lo: [number, number][] = [];
    const hi: [number, number][] = [];
    for (let i = 0; i <= 300; i++) {
      const g = 10 ** (-1.3 + (2.6 * i) / 300);
      const v = risk(g, hastieRisk);
      if (g < 0.98) lo.push([g, Math.min(v, 3)]);
      if (g > 1.02) hi.push([g, Math.min(v, 3)]);
    }
    return { lo, hi };
  }, [snr, model, a]); // eslint-disable-line react-hooks/exhaustive-deps

  const exact = useMemo(() => {
    const out: [number, number][] = [];
    for (let p = 1; p <= 20 * N; p++) {
      const g = p / N;
      if (g < 0.05 || Math.abs(p - N) < 2) {
        if (Math.abs(p - N) < 2) out.push([g, NaN]);
        continue;
      }
      out.push([g, Math.min(risk(g, (gg, rr, ss) => exactRisk(N, p, rr, ss)), 3)]);
    }
    return out;
  }, [N, snr, model, a]); // eslint-disable-line react-hooks/exhaustive-deps

  const [sim, setSim] = useState<[number, number][]>([]);
  useEffect(() => {
    // con un pequeño retardo para no recalcular en cada paso del deslizador
    const t = setTimeout(() => {
      const ps = Array.from(new Set([0.2, 0.4, 0.6, 0.8, 1.3, 1.6, 2, 3, 5, 8, 12, 18].map((g) => Math.round(g * N)))).filter((p) => Math.abs(p - N) >= 2 && p >= 1);
      const pts: [number, number][] = ps.map((p, i) => {
        const g = p / N;
        const k = kappa(g);
        const v = simulateMinNorm(N, p, r2 * k, s2 + r2 * (1 - k), 40, 31 * i + 7 * N + 1);
        return [g, Math.min(r2 * (1 - k) + v, 3)];
      });
      // la línea no debe cruzar el pico: hueco entre la última γ < 1 y la primera γ > 1
      const cut = pts.findIndex((q) => q[0] > 1);
      if (cut > 0) pts.splice(cut, 0, [1, NaN]);
      setSim(pts);
    }, 120);
    return () => clearTimeout(t);
  }, [N, snr, model, a]); // eslint-disable-line react-hooks/exhaustive-deps

  // mínimo global de la curva asintótica (sobre la rejilla) y mínimo local en el régimen sobreparametrizado
  const all = [...theory.lo, ...theory.hi];
  const gmin = all.reduce((x, y) => (y[1] < x[1] ? y : x));
  const over = theory.hi.reduce((x, y) => (y[1] < x[1] ? y : x));
  const gStar = snr > 1 ? Math.sqrt(snr) / (Math.sqrt(snr) - 1) : Infinity;
  const nullRisk = r2;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setLsnr(Math.log10(5));
        setN('25');
        setModel('well');
        setA(1);
      }}
      hint="Compara las tres curvas con n = 10 y con n = 50. Baja la SNR por debajo de 1 y pasa al modelo mal especificado."
      controls={
        <>
          <Slider label="SNR $= r^2/\sigma^2$ (escala log)" value={lsnr} min={-0.6} max={1.4} step={0.01} onChange={setLsnr} format={() => num(snr, 2)} />
          <Segmented label="Tamaño $n$ de la simulación" value={n} onChange={setN} options={[{ value: '10', label: '10' }, { value: '25', label: '25' }, { value: '50', label: '50' }]} />
          <Segmented<Model> label="Modelo" value={model} onChange={setModel} options={[{ value: 'well', label: 'bien especificado' }, { value: 'mis', label: 'mal especificado' }]} />
          <Slider label="Decaimiento $a$ del sesgo de aproximación" value={a} min={0.1} max={3} step={0.05} onChange={setA} format={(v) => num(v, 2)} disabled={model === 'well'} />
        </>
      }
      readouts={
        <>
          <Readout label="Riesgo nulo $r^2$ (predecir 0)" value={num(nullRisk, 2)} />
          {model === 'well' && <Readout label="Mínimo local en $\gamma > 1$: $\gamma^* = \sqrt{\text{SNR}}/(\sqrt{\text{SNR}} - 1)$" value={snr > 1 ? `${num(gStar, 3)}, riesgo ${num(hastieRisk(gStar, r2, s2), 3)}` : 'no hay (SNR ≤ 1)'} />}
          {model === 'mis' && <Readout label="Mejor $\gamma > 1$ (rejilla)" value={`${num(over[0], 2)}, riesgo ${num(over[1], 3)}`} />}
          <Readout label="Mínimo global en la rejilla $\gamma \in [0.05, 20]$" value={`γ = ${num(gmin[0], 2)}, riesgo ${num(gmin[1], 3)}`} emphasis />
          <Callout tone={gmin[0] > 1 ? 'good' : 'info'}>
            <RichText
              text={
                model === 'well'
                  ? String.raw`Bien especificado: el mínimo global está siempre en $\gamma \to 0$ (más datos por parámetro), con riesgo $\to 0$. El segundo descenso solo da un mínimo local.`
                  : gmin[1] >= nullRisk * 0.999
                    ? String.raw`Con esta SNR y este $a$ ningún $\gamma$ mejora al riesgo nulo: predecir 0 es lo mejor que puede hacer la mínima norma.`
                    : gmin[0] > 1
                      ? 'Mal especificado con $a$ pequeño: cada característica nueva trae señal y el mínimo global pasa al régimen sobreparametrizado.'
                      : String.raw`Mal especificado, pero con $a$ grande pocas características ya capturan casi toda la señal: el mínimo sigue en $\gamma < 1$.`
              }
            />
          </Callout>
        </>
      }
    >
      <LineChart
        height={narrow ? 280 : 340}
        endDots={false}
        series={[
          { name: 'asintótica (γ < 1)', points: theory.lo, color: C_TH },
          { name: 'asintótica (γ > 1)', points: theory.hi, color: C_TH, dashed: true },
          { name: `exacta con n = ${N}`, points: exact, color: C_EX },
          { name: `simulación con n = ${N}`, points: sim, color: C_SIM },
          { name: 'riesgo nulo', points: [[0.05, nullRisk], [20, nullRisk]], color: 'var(--ink-3)', dashed: true },
        ]}
        x={{ label: 'γ = p/n (log)', log: true, domain: [0.05, 20] }}
        y={{ label: 'riesgo de test', domain: [0, 3] }}
      />
    </Widget>
  );
}
