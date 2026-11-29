import DefenseCostEnglish from './DefenseCost.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';
import { D, attackLabels, attackProbabilities, legitMAE } from './lib';

type Mode = 'exact' | 'round' | 'label';
const NS = [11, 14, 18, 25, 35, 50, 70, 100, 160, 250, 400];
const BITS = [4, 6, 8, 10, 12, 14, 16, 20, 24, 30];
const LOG_FLOOR = 1e-12;
const clamp = (e: number) => Math.max(e, LOG_FLOOR);
const sci = (e: number) => (e < LOG_FLOOR ? '< 1e-12' : e.toExponential(1));

/**
 * Robar una logística de d = 10 variables a través de una API con la salida degradada. Un ataque por ecuaciones sobre
 * probabilidades exactas o redondeadas y un ataque por bisección con solo la etiqueta; el error mide la distancia
 * entre las direcciones unitarias de w y de su estimación.
 */
function DefenseCostSpanish() {
  const [mode, setMode] = useState<Mode>('round');
  const [n, setN] = useState(100);
  const [k, setK] = useState(3);
  const [bits, setBits] = useState(16);

  const curves = useMemo(() => {
    const exact = NS.map((q) => [q, clamp(attackProbabilities(q, null).error)] as [number, number]);
    const rounded = (kk: number) => NS.map((q) => [q, clamp(attackProbabilities(q, kk).error)] as [number, number]);
    const label = BITS.map((b) => {
      const r = attackLabels(20, b);
      return [r.queries, clamp(r.error)] as [number, number];
    });
    return { exact, rounded, label };
  }, []);
  const roundedK = useMemo(() => NS.map((q) => [q, clamp(attackProbabilities(q, k).error)] as [number, number]), [k]);

  const now = useMemo(() => {
    if (mode === 'exact') return { queries: n, error: attackProbabilities(n, null).error };
    if (mode === 'round') return { queries: n, error: attackProbabilities(n, k).error };
    const r = attackLabels(20, bits);
    return { queries: r.queries, error: r.error };
  }, [mode, n, k, bits]);
  const mae = useMemo(() => (mode === 'round' ? legitMAE(k) : 0), [mode, k]);

  const series = [
    { name: 'probabilidad exacta', points: curves.exact, color: 'var(--viz-1)' },
    { name: `redondeada a ${k} decimales`, points: roundedK, color: 'var(--viz-2)' },
    { name: 'solo etiqueta (20 puntos frontera, b bits)', points: curves.label, color: 'var(--viz-3)' },
  ];
  const reset = () => {
    setMode('round');
    setN(100);
    setK(3);
    setBits(16);
  };
  return (
    <Widget
      layout="bottom"
      hint="Prueba a redondear: el error del atacante sube, pero basta con más consultas para recuperarlo. Después pasa a solo etiqueta y compara las consultas necesarias para el mismo error."
      onReset={reset}
      controls={
        <>
          <Segmented
            label="Salida de la API"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'exact', label: 'probabilidad exacta' },
              { value: 'round', label: 'redondeada' },
              { value: 'label', label: 'solo etiqueta' },
            ]}
          />
          <Slider label="Consultas n (ataque por ecuaciones)" min={11} max={400} step={1} value={n} onChange={setN} format={(v) => String(Math.round(v))} disabled={mode === 'label'} />
          <Slider label="Decimales k de la probabilidad" min={1} max={8} step={1} value={k} onChange={setK} format={(v) => String(Math.round(v))} disabled={mode !== 'round'} />
          <Slider label="Pasos de bisección b" min={4} max={30} step={1} value={bits} onChange={setBits} format={(v) => String(Math.round(v))} disabled={mode !== 'label'} />
        </>
      }
      readouts={
        <>
          <Readout label="Consultas del atacante" value={String(now.queries)} />
          <Readout label="Error de dirección de w" value={sci(now.error)} emphasis color={mode === 'exact' ? 'var(--viz-1)' : mode === 'round' ? 'var(--viz-2)' : 'var(--viz-3)'} />
          <Readout label="Cifras correctas" value={now.error < LOG_FLOOR ? '12 o más' : num(Math.max(0, -Math.log10(now.error)), 1)} />
          <Readout label="Coste al usuario legítimo (error medio de p)" value={mode === 'round' ? sci(mae) : mode === 'exact' ? '0' : 'pierde las probabilidades'} />
        </>
      }
    >
      <LineChart
        height={270}
        series={series}
        endDots={false}
        marker={now.queries}
        x={{ label: 'consultas del atacante', log: true, domain: [10, 800], ticks: 5 }}
        y={{ log: true, domain: [LOG_FLOOR, 2], ticks: 6, format: (v) => v.toExponential(0) }}
      />
      <p style={{ margin: '8px 0 0', fontSize: '0.9em' }}>
        Víctima: regresión logística con d = {D} variables y ‖w‖ = 3. El atacante consulta x ~ N(0, 0.25 I), calcula el log-odds de la probabilidad devuelta y ajusta por mínimos cuadrados; con la etiqueta busca por bisección 20 puntos de la frontera y ajusta el hiperplano. Por debajo de 10^-12 el error depende del redondeo de cada máquina y se muestra como suelo; las consultas con probabilidad saturada tras redondear se descartan.
      </p>
    </Widget>
  );
}


export default function DefenseCost({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <DefenseCostEnglish /> : <DefenseCostSpanish />;
}
