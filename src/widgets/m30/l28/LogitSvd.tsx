import LogitSvdEnglish from './LogitSvd.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, LineChart } from '@/widgets/kit';
import svd14 from './svd-14m.json';
import svd70 from './svd-70m.json';

type Data = { name: string; h: number; V: number; grid: number[]; diff: Record<string, number[]>; logprobs: Record<string, number[]> };
const MODELS: Record<string, Data> = { '14m': svd14 as Data, '70m': svd70 as Data };
const FLOOR = -9;
/** Rango observado (salto de los valores singulares) con N suficientemente grande; ver la celda del laboratorio. */
const RANK: Record<string, { diff: number; logprobs: number }> = { '14m': { diff: 128, logprobs: 129 }, '70m': { diff: 511, logprobs: 512 } };

/**
 * Valores singulares (en log10 relativo al mayor) de la matriz de N vectores de logits o de log-probabilidades
 * que devuelve una API envolviendo Pythia-14m o Pythia-70m. Datos pregrabados por la celda del laboratorio.
 */
function LogitSvdSpanish() {
  const [model, setModel] = useState<'14m' | '70m'>('14m');
  const [kind, setKind] = useState<'diff' | 'logprobs'>('diff');
  const [gi, setGi] = useState(8);
  const [tau, setTau] = useState(-6);
  const [reveal, setReveal] = useState(false);
  const d = MODELS[model];
  const gridI = Math.min(gi, d.grid.length - 1);
  const N = d.grid[gridI];
  const s = d[kind][String(N)];
  const rank = s.filter((v) => v > tau).length;
  const pts = s.map((v, i) => [i + 1, Math.max(v, FLOOR)] as [number, number]);
  const expected = RANK[model][kind];
  const reset = () => {
    setModel('14m');
    setKind('diff');
    setGi(8);
    setTau(-6);
    setReveal(false);
  };
  return (
    <Widget
      layout="bottom"
      hint="Aumenta N: mientras N sea menor que el rango no hay desplome, porque todos los valores son señal. Cuando N lo supera aparece un desplome de varios órdenes de magnitud. Mueve el umbral y comprueba cuánto margen tiene la estimación del rango."
      onReset={reset}
      controls={
        <>
          <Segmented
            label="Modelo víctima"
            value={model}
            onChange={(v) => {
              setModel(v);
              setGi(Math.min(gi, MODELS[v].grid.length - 1));
            }}
            options={[
              { value: '14m', label: 'Pythia-14m' },
              { value: '70m', label: 'Pythia-70m' },
            ]}
          />
          <Segmented
            label="La API devuelve"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'diff', label: 'logits (módulo constante)' },
              { value: 'logprobs', label: 'log-probabilidades' },
            ]}
          />
          <Slider label="Consultas N" min={0} max={d.grid.length - 1} step={1} value={gridI} onChange={setGi} format={(v) => String(d.grid[Math.round(v)])} />
          <Slider label="Umbral para contar un valor singular (log10 de σ/σ1)" min={-9} max={-2} step={0.5} value={tau} onChange={setTau} format={(v) => `${v}`} />
          <Toggle label="Revelar la dimensión oculta" checked={reveal} onChange={setReveal} />
        </>
      }
      readouts={
        <>
          <Readout label="Consultas N" value={String(N)} />
          <Readout label="Rango estimado con el umbral" value={String(rank)} emphasis />
          <Readout label="Valores bajo 10^-7 (ruido)" value={String(s.filter((v) => v < -7).length)} />
          {reveal && <Readout label="h del modelo" value={`${d.h}`} color="var(--viz-8)" />}
          {reveal && <Readout label="Rango observado con N grande" value={String(expected)} color="var(--viz-8)" />}
        </>
      }
    >
      <LineChart
        height={290}
        series={[
          { name: 'valores singulares', points: pts, color: 'var(--viz-1)' },
          { name: 'umbral', points: [[1, tau], [Math.max(N, 2), tau]], color: 'var(--viz-2)', dashed: true },
        ]}
        endDots={false}
        marker={reveal ? expected + 0.5 : undefined}
        x={{ label: 'índice i del valor singular', domain: [0, Math.max(N + 2, 20)] }}
        y={{ label: 'log10(σ_i / σ_1)', domain: [FLOOR, 0] }}
      />
      <p style={{ margin: '8px 0 0', fontSize: '0.9em' }}>
        Matriz N × {d.V} de {kind === 'diff' ? 'diferencias de log-probabilidades (logits módulo una constante)' : 'log-probabilidades'} de prompts de 16 tokens aleatorios, calculada con la celda del laboratorio. Los valores singulares salen de la matriz de Gram en doble precisión: el suelo, entre 10^-7 y 10^-8, es ruido numérico (la API devuelve simple precisión), no señal.
        {reveal && ` La línea vertical marca el rango observado (${expected}) con N grande; la lección explica por qué puede ser h, h + 1 o h - 1.`}
      </p>
    </Widget>
  );
}


export default function LogitSvd({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <LogitSvdEnglish /> : <LogitSvdSpanish />;
}
