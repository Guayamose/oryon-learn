import { useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, LineChart } from '@/widgets/kit';
import svd14 from './svd-14m.json';
import svd70 from './svd-70m.json';

type Data = { name: string; h: number; V: number; grid: number[]; diff: Record<string, number[]>; logprobs: Record<string, number[]> };
const MODELS: Record<string, Data> = { '14m': svd14 as Data, '70m': svd70 as Data };
const FLOOR = -9;
/** Rango observado (salto de los singular values) con N suficientemente grande; ver la celda del laboratorio. */
const RANK: Record<string, { diff: number; logprobs: number }> = { '14m': { diff: 128, logprobs: 129 }, '70m': { diff: 511, logprobs: 512 } };

/**
 * Valores singulares (en log10 relativo al mayor) de la matriz de N vectores de logits o de log-probabilities
 * que devuelve una API envolviendo Pythia-14m o Pythia-70m. Datos pregrabados por la celda del laboratorio.
 */
export default function LogitSvd() {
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
    <Widget locale="en"
      layout="bottom"
      hint="Increase N: below the rank, all singular values carry signal and no drop is visible. Once N exceeds the rank, the values drop by several orders of magnitude. Move the threshold to check the rank estimate's margin."
      onReset={reset}
      controls={
        <>
          <Segmented
            label="Victim model"
            value={model}
            onChange={(v) => {
              setModel(v);
              setGi(Math.min(gi, MODELS[v].grid.length - 1));
            }}
            options={[
              { value: '14m', label: "Pythia-14m" },
              { value: '70m', label: "Pythia-70m" },
            ]}
          />
          <Segmented
            label="The API returns"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'diff', label: "logits (modulo a constant)" },
              { value: 'logprobs', label: 'log-probabilities' },
            ]}
          />
          <Slider label="Queries N" min={0} max={d.grid.length - 1} step={1} value={gridI} onChange={setGi} format={(v) => String(d.grid[Math.round(v)])} />
          <Slider label="Threshold for counting a singular value (log10 of σ/σ1)" min={-9} max={-2} step={0.5} value={tau} onChange={setTau} format={(v) => `${v}`} />
          <Toggle label="Reveal the hidden dimension" checked={reveal} onChange={setReveal} />
        </>
      }
      readouts={
        <>
          <Readout label="Queries N" value={String(N)} />
          <Readout label="Estimated rank at this threshold" value={String(rank)} emphasis />
          <Readout label="Values below 10^-7 (noise)" value={String(s.filter((v) => v < -7).length)} />
          {reveal && <Readout label="h of the model" value={`${d.h}`} color="var(--viz-8)" />}
          {reveal && <Readout label="Observed rank for large N" value={String(expected)} color="var(--viz-8)" />}
        </>
      }
    >
      <LineChart
        height={290}
        series={[
          { name: 'singular values', points: pts, color: 'var(--viz-1)' },
          { name: "threshold", points: [[1, tau], [Math.max(N, 2), tau]], color: 'var(--viz-2)', dashed: true },
        ]}
        endDots={false}
        marker={reveal ? expected + 0.5 : undefined}
        x={{ label: "index i of the singular value", domain: [0, Math.max(N + 2, 20)] }}
        y={{ label: 'log10(σ_i / σ_1)', domain: [FLOOR, 0] }}
      />
      <p style={{ margin: '8px 0 0', fontSize: '0.9em' }}>
        N × {d.V} matrix of {kind === 'diff' ? "log-probabilities differences (logits modulo a constant)" : 'log-probabilities'} from random 16-token prompts, calculated with the laboratory cell. The singular values come from the double precision Gram matrix: the floor, between 10^-7 and 10^-8, is numerical noise (the API returns single precision), not signal.
        {reveal && ` The vertical line marks the observed rank (${expected}) for large N; the lesson explains why it can be h, h + 1, or h - 1.`}
      </p>
    </Widget>
  );
}
