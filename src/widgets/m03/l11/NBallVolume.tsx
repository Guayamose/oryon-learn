import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Region,
  Segment,
  Slider,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  LineChart,
  useNarrow,
  num,
  ROLE,
} from '@/widgets/kit';
import { ballVolume, logBallVolume, r9, PlotText } from './lib';

/*
  Interactivo 4 de m03-l11: la bola que se vacía.
  Pregunta: ¿qué pasa con el volumen de la bola unidad cuando la dimensión crece, y dónde está ese volumen?
  Con el deslizador de dimensión n se ven cuatro cosas a la vez: la densidad del radio de un punto uniforme en la
  bola, n r^{n−1}, con la cáscara de grosor ε sombreada; el volumen V_n (sube hasta n = 5 y cae a cero); la fracción
  del volumen en la cáscara, 1 − (1 − ε)^n; y la fracción del cubo [−1, 1]ⁿ que ocupa la bola, V_n/2ⁿ. Las lecturas
  traducen la cuadratura en rejilla (10ⁿ evaluaciones) a tiempo de cálculo.
*/

const LN10 = Math.log(10);
const EVALS_PER_SECOND = 1e9;

/** 10^x en notación científica legible: a × 10^b */
function sci(log10: number): string {
  const b = Math.floor(log10);
  const a = 10 ** (log10 - b);
  return b === 0 ? num(a, 2) : `${num(a, 2)}e${b}`.replace('-', '−');
}

function gridCost(n: number, k = 10, en = false): string {
  const log10evals = n * Math.log10(k);
  const log10s = log10evals - Math.log10(EVALS_PER_SECOND);
  if (log10s < 0) return `${sci(log10evals)} ${en ? 'evaluations, less than 1 s' : 'evaluaciones, menos de 1 s'}`;
  const years = log10s - Math.log10(3.156e7);
  if (years < 0) return `${sci(log10evals)} ${en ? 'evaluations' : 'evaluaciones'}, ${sci(log10s)} s`;
  return `${sci(log10evals)} ${en ? 'evaluations' : 'evaluaciones'}, ${sci(years)} ${en ? 'years' : 'años'}`;
}

const NS_LIN = Array.from({ length: 30 }, (_, i) => i + 1);
const NS_LOG = Array.from({ length: 120 }, (_, i) => i + 1);

export default function NBallVolume({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState(10);
  const [eps, setEps] = useState(0.05);
  const [scale, setScale] = useState<'lin' | 'log'>('lin');
  const narrow = useNarrow();

  const vol = ballVolume(n);
  const shell = 1 - (1 - eps) ** n;
  const cube = Math.exp(logBallVolume(n) - n * Math.LN2);
  const median = 2 ** (-1 / n);
  const nStar = Math.ceil(Math.log(0.05) / Math.log(1 - eps));

  const volSeries = useMemo(() => {
    const ns = scale === 'lin' ? NS_LIN : NS_LOG;
    return ns.map((k) => [k, ballVolume(k)] as [number, number]);
  }, [scale]);
  const shellSeries = useMemo(() => NS_LOG.map((k) => [k, r9(1 - (1 - eps) ** k)] as [number, number]), [eps]);
  const cubeSeries = useMemo(() => NS_LOG.map((k) => [k, r9(Math.exp(logBallVolume(k) - k * Math.LN2))] as [number, number]), []);

  const p = (r: number) => n * r ** (n - 1);
  const ymax = n === 1 ? 1.3 : Math.min(n, 140) * 1.08;
  const inLinear = n <= 30;

  const reset = () => {
    setN(10);
    setEps(0.05);
    setScale('lin');
  };
  const heading = { fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' } as const;
  const h = narrow ? 175 : 190;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase $n$ to 100 and watch the radial density concentrate near $r = 1$. Then narrow the shell with $\\varepsilon$." : "Sube $n$ hasta 100 y mira la densidad del radio pegarse a $r = 1$. Después estrecha la cáscara con $\\varepsilon$."}
      controls={
        <>
          <Slider label={en ? "Dimension $n$" : "Dimensión $n$"} value={n} min={1} max={120} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} color={ROLE.u} />
          <Slider label={en ? "Shell thickness $\\varepsilon$" : "Grosor de la cáscara $\\varepsilon$"} value={eps} min={0.01} max={0.3} step={0.01} onChange={setEps} color={ROLE.e1} format={(v) => `${num(v * 100, 0)} %`} />
          <Segmented label={en ? "Scale of $V_n$" : "Escala de $V_n$"} value={scale} options={[{ value: 'lin', label: en ? 'Linear, $n \\le 30$' : 'Lineal, $n \\le 30$' }, { value: 'log', label: en ? 'Logarithmic' : 'Logarítmica' }]} onChange={setScale} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Volume $V_n$ of the unit ball" : "Volumen $V_n$ de la bola unidad"} value={vol < 1e-3 ? sci(Math.log10(vol)) : num(vol, 4)} emphasis color={ROLE.u} />
          <Readout label={en ? "Volume in the shell $r > 1 - \\varepsilon$" : "Volumen en la cáscara $r > 1 - \\varepsilon$"} value={`${num(shell * 100, 2)} %`} emphasis color={ROLE.e1} />
          <Readout label={en ? "Median radius, $2^{-1/n}$" : "Radio mediano, $2^{-1/n}$"} value={num(median, 4)} />
          <Readout label={en ? "Fraction of the cube $[-1, 1]^n$ occupied by the ball" : "Fracción del cubo $[-1, 1]^n$ que ocupa la bola"} value={cube < 1e-3 ? sci(Math.log10(cube)) : num(cube, 4)} />
          <Readout label={en ? "Grid of 10 points per axis" : "Rejilla de 10 puntos por eje"} value={gridCost(n, 10, en)} />
          <Callout tone={shell > 0.9 ? 'warn' : 'info'}>
            <RichText
              text={en ? `With $\\varepsilon = ${num(eps, 2)}$, the shell contains over 95% of the volume from $n = ${nStar}$.${n >= 20 ? ' Almost every uniform point in the ball is close to its boundary, and a grid is no longer viable.' : ''}` : `Con $\\varepsilon = ${num(eps, 2)}$, la cáscara contiene más del 95 % del volumen a partir de $n = ${nStar}$.${n >= 20 ? ' Casi todo punto uniforme de la bola está pegado a su frontera, y una rejilla ya no es viable.' : ''}`}
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: narrow ? '0.7rem' : '0.8rem 1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={heading}>
            <RichText text={en ? "Radial density of a uniformly sampled point in the ball: $n\\,r^{n-1}$" : "Densidad del radio de un punto uniforme en la bola: $n\\,r^{n-1}$"} />
          </div>
          <Plot x={[0, 1.02]} y={[-ymax * 0.07, ymax]} equal={false} height={h + 40} xStep={0.25} margin={{ left: 28 }} xLabel="r" ariaLabel={en ? "Radial density of a uniformly sampled point in the unit ball" : "Densidad del radio de un punto uniforme en la bola unidad"}>
            <Region f={p} a={1 - eps} b={1} color={ROLE.e1} opacity={0.4} samples={80} />
            <FunctionGraph f={p} domain={[0, 1]} color="var(--ink)" width={2} samples={300} />
            <Segment from={[1 - eps, 0]} to={[1 - eps, p(1 - eps)]} color={ROLE.e1} width={1.4} dashed />
            <PlotText at={[1 - eps, ymax * 0.62]} offset={[-6, 0]} anchor="end">
              {`1 − ε = ${num(1 - eps, 2)}`}
            </PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={heading}>
            <RichText text={en ? "Volume $V_n = \\pi^{n/2} / \\Gamma(n/2 + 1)$" : "Volumen $V_n = \\pi^{n/2} / \\Gamma(n/2 + 1)$"} />
          </div>
          <LineChart
            height={h + 40}
            marker={scale === 'lin' && !inLinear ? undefined : n}
            series={[
              { name: 'V_n', points: volSeries, color: ROLE.u },
              ...(scale === 'lin' ? [{ name: en ? 'maximum, n = 5' : 'máximo, n = 5', points: [[5, ballVolume(5)]] as [number, number][], color: ROLE.w }] : []),
            ]}
            x={{ label: 'n', domain: scale === 'lin' ? [1, 30] : [1, 120] }}
            y={scale === 'lin' ? { label: 'V_n', domain: [0, 6] } : { domain: [1e-55, 10], log: true }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={heading}>
            <RichText text={en ? "Fraction of volume in the shell, $1 - (1 - \\varepsilon)^n$" : "Fracción del volumen en la cáscara, $1 - (1 - \\varepsilon)^n$"} />
          </div>
          <LineChart
            height={h}
            marker={n}
            endDots={false}
            series={[{ name: en ? 'in the shell' : 'en la cáscara', points: shellSeries, color: ROLE.e1 }]}
            x={{ label: 'n', domain: [1, 120] }}
            y={{ label: en ? 'fraction' : 'fracción', domain: [0, 1] }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={heading}>
            <RichText text={en ? "Fraction of the cube $[-1, 1]^n$ occupied by the ball, $V_n / 2^n$" : "Fracción del cubo $[-1, 1]^n$ ocupada por la bola, $V_n / 2^n$"} />
          </div>
          <LineChart
            height={h}
            marker={n}
            endDots={false}
            series={[{ name: 'V_n / 2^n', points: cubeSeries, color: ROLE.v }]}
            x={{ label: 'n', domain: [1, 120] }}
            y={{ domain: [1e-90, 1], log: true }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'shell of thickness $\\varepsilon$' : 'cáscara de grosor $\\varepsilon$', color: ROLE.e1, kind: 'area' },
            { label: en ? 'ball volume' : 'volumen de la bola', color: ROLE.u, kind: 'line' },
            { label: en ? 'ball inside the cube' : 'bola dentro del cubo', color: ROLE.v, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
