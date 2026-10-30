import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Polygon,
  PointMark,
  Curve,
  Slider,
  Toggle,
  Segmented,
  Select,
  Readout,
  Callout,
  RichText,
  Legend,
  rng,
  useNarrow,
  usePlot,
  type Vec2,
} from '@/widgets/kit';
import { ClientOnly, PlotText, entropy, logsumexp, num, panelTitleStyle, px, softmaxT, useMounted } from './lib';

/*
  Interactivo 2 de m07-l13: la temperatura como precio de la entropía.
  Pregunta: ¿qué distribución sobre 6 opciones con puntuaciones fijas s equilibra mejor puntuación esperada y
  entropía? Para cada T la respuesta es la softmax q_T ∝ exp(s/T). En el plano (E_q[s], H(q)) todas las
  distribuciones caen bajo una frontera, que es exactamente la familia de Gibbs; cada T es el punto donde la recta
  de pendiente −1/T (las rectas E + T·H = cte) toca la frontera. En modo «fijar entropía» el lector impone H(q) = H₀
  y lee la T necesaria: la temperatura es el multiplicador de Lagrange de esa restricción.
*/

type PresetKey = 'lm' | 'tie';
const PRESETS: Record<PresetKey, { label: string; names: string[]; s: number[] }> = {
  lm: { label: 'Logits de un modelo', names: ['gato', 'perro', 'zorro', 'lobo', 'coche', 'nube'], s: [2.2, 1.7, 1.1, 0.6, -0.4, -1.2] },
  tie: { label: 'Tres casi empatadas', names: ['A', 'B', 'C', 'D', 'E', 'F'], s: [1.0, 0.95, 0.9, -0.6, -1.1, -1.6] },
};
const LOG6 = Math.log(6);

/** β con H(q_β) = h en la rama del signo dado (H decrece con |β|). */
function betaForEntropy(s: number[], h: number, sign: 1 | -1): number {
  let lo = 0;
  let hi = 400;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (entropy(softmaxT(s, sign * mid)) > h) lo = mid;
    else hi = mid;
  }
  return sign * (lo + hi) / 2;
}

function Cloud({ pts }: { pts: Vec2[] }) {
  const { sx, sy } = usePlot();
  return (
    <g fill="var(--ink-3)" opacity={0.28}>
      {pts.map((p, i) => (
        <circle key={i} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={1.6} />
      ))}
    </g>
  );
}

export default function SoftmaxTemperature() {
  const [preset, setPreset] = useState<PresetKey>('lm');
  const [mode, setMode] = useState<'T' | 'H'>('T');
  const [logT, setLogT] = useState(0);
  const [neg, setNeg] = useState(false);
  const [h0, setH0] = useState(1.0);
  const narrow = useNarrow();
  const mounted = useMounted();

  const { names, s } = PRESETS[preset];
  const sign: 1 | -1 = neg ? -1 : 1;
  const beta = mode === 'T' ? sign / 10 ** logT : betaForEntropy(s, h0, sign);
  const T = 1 / beta;
  const q = softmaxT(s, beta);
  const E = q.reduce((a, v, i) => a + v * s[i], 0);
  const H = entropy(q);
  const logZ = logsumexp(s.map((v) => beta * v));

  const smin = Math.min(...s);
  const smax = Math.max(...s);
  // margen izquierdo dentro del dominio para las etiquetas del eje vertical (el Plot recorta fuera del área)
  const x0 = smin - 0.15;
  const xr: [number, number] = [smin - 0.15 - 0.12 * (smax - smin + 0.4), smax + 0.25];
  const yr: [number, number] = [-0.42, LOG6 + 0.2];

  const frontier = useMemo(() => {
    const up: Vec2[] = [];
    const down: Vec2[] = [];
    for (let i = 0; i <= 240; i++) {
      const u = (5.5 * i) / 240;
      for (const [arr, b] of [[up, Math.sinh(u)], [down, -Math.sinh(u)]] as [Vec2[], number][]) {
        const p = softmaxT(s, b);
        arr.push([p.reduce((a, v, j) => a + v * s[j], 0), entropy(p)]);
      }
    }
    return { up, down };
  }, [preset]); // eslint-disable-line react-hooks/exhaustive-deps

  // nube de distribuciones al azar (solo en el cliente)
  const cloud = useMemo(() => {
    if (!mounted) return [] as { pt: Vec2; obj: number }[];
    const r = rng(11);
    const out: { pt: Vec2; obj: number }[] = [];
    for (let n = 0; n < 1400; n++) {
      const c = 0.3 + 4 * r.uniform();
      const w = s.map(() => Math.pow(-Math.log(1 - r.uniform()), c));
      const tot = w.reduce((a, v) => a + v, 0);
      const p = w.map((v) => v / tot);
      const e = p.reduce((a, v, j) => a + v * s[j], 0);
      out.push({ pt: [e, entropy(p)], obj: 0 });
    }
    return out;
  }, [mounted, preset]); // eslint-disable-line react-hooks/exhaustive-deps
  const bestCloud = cloud.length ? Math.max(...cloud.map((c) => beta * c.pt[0] + c.pt[1])) : NaN;

  const reset = () => {
    setPreset('lm');
    setMode('T');
    setLogT(0);
    setNeg(false);
    setH0(1.0);
  };

  const status = (() => {
    if (Math.abs(T) < 0.12) return { tone: 'info' as const, text: `Con $T$ tan pequeña la softmax es casi un ${neg ? 'argmín' : 'argmáx'}: toda la masa va a la opción de ${neg ? 'menor' : 'mayor'} puntuación y la entropía se desploma.` };
    if (Math.abs(T) > 8) return { tone: 'info' as const, text: 'Con $T$ grande la entropía vale casi $\\log 6$: la puntuación apenas importa y $q$ se acerca a la uniforme (el punto más alto de la frontera).' };
    if (neg) return { tone: 'warn' as const, text: 'Con $T < 0$ se recorre la rama izquierda de la frontera: máxima entropía para una puntuación esperada baja.' };
    return { tone: 'good' as const, text: 'La recta de pendiente $-1/T$ toca la frontera justo en $q_T$: ninguna distribución de la nube supera $E + T\\,H$ en ese valor.' };
  })();

  const barMax = Math.max(0.5, Math.max(...q) > 0.9 ? 1.05 : Math.max(...q) * 1.15);
  // recta tangente H = H0 − β (E − E0)
  const tangent: [Vec2, Vec2] = [
    [xr[0], H - beta * (xr[0] - E)],
    [xr[1], H - beta * (xr[1] - E)],
  ];

  return (
    <Widget
      onReset={reset}
      hint="Mueve la temperatura y mira dónde toca la recta a la frontera. En «Fijar entropía» eliges $H_0$ y el interactivo encuentra la $T$ que la produce."
      controls={
        <>
          <Select label="Puntuaciones" value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: PRESETS[k].label }))} onChange={setPreset} />
          <Segmented
            label="Qué fijas"
            options={[
              { value: 'T', label: 'Temperatura' },
              { value: 'H', label: 'Entropía' },
            ]}
            value={mode}
            onChange={(m) => {
              if (m === 'H') setH0(Math.min(LOG6 - 0.02, Math.max(0.05, H)));
              else setLogT(Math.max(-1.3, Math.min(1.3, Math.log10(Math.abs(T)))));
              setMode(m);
            }}
          />
          {mode === 'T' ? (
            <Slider label="Temperatura $\abs{T}$" value={logT} min={-1.3} max={1.3} step={0.01} onChange={setLogT} format={(v) => num(10 ** v, 10 ** v < 1 ? 3 : 2)} />
          ) : (
            <Slider label="Entropía objetivo $H_0$ (nats)" value={h0} min={0.05} max={1.77} step={0.01} onChange={setH0} />
          )}
          <Toggle label="Temperatura negativa" checked={neg} onChange={setNeg} />
        </>
      }
      readouts={
        <>
          <Readout label="$T$" value={num(T, 3)} emphasis={mode === 'H'} />
          <Readout label="$\E_q[s]$" value={num(E, 4)} />
          <Readout label="$\Ent(q)$" value={`${num(H, 4)} nats`} />
          <Readout label="$\E_q[s]/T + \Ent(q)$" value={num(beta * E + H, 5)} emphasis />
          <Readout label="$\log \sum_x e^{s_x/T}$" value={num(logZ, 5)} emphasis />
          <Readout label="Mejor de la nube" value={Number.isFinite(bestCloud) ? num(bestCloud, 5) : '…'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.85fr) minmax(0, 1.15fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitleStyle}>
            <RichText text="$q_T(x) \propto e^{s_x/T}$" />
          </div>
          <Plot x={[0.4, 6.6]} y={[-0.2 * barMax, barMax]} equal={false} height={narrow ? 210 : 290} grid={false} axes={false} ticks={false} ariaLabel="Distribución softmax con temperatura">
            <Segment from={[0.4, 0]} to={[6.6, 0]} color="var(--viz-axis)" width={1.25} />
            <Segment from={[0.4, 1 / 6]} to={[6.6, 1 / 6]} color="var(--ink-3)" width={1} dashed />
            <PlotText at={[6.6, 1 / 6]} anchor="end" offset={[-2, -8]} style={{ fontWeight: 400, fontSize: 10.5 }}>
              uniforme
            </PlotText>
            {q.map((v, i) => (
              <g key={i}>
                <Polygon points={[[i + 1 - 0.32, 0], [i + 1 + 0.32, 0], [i + 1 + 0.32, v], [i + 1 - 0.32, v]]} fill="var(--viz-2)" fillOpacity={0.85} stroke="var(--viz-2)" width={1} />
                <PlotText at={[i + 1, v]} offset={[0, -9]} style={{ fontSize: 10.5 }}>
                  {num(v, 2)}
                </PlotText>
                <PlotText at={[i + 1, 0]} offset={[0, 11]} style={{ fontSize: narrow ? 10 : 11 }}>
                  {names[i]}
                </PlotText>
                <PlotText at={[i + 1, 0]} offset={[0, 25]} style={{ fontSize: 10, fontWeight: 400, fill: 'var(--ink-3)' }}>
                  {num(s[i], 2)}
                </PlotText>
              </g>
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitleStyle}>
            <RichText text="Cada distribución es un punto $(\E_q[s],\ \Ent(q))$" />
          </div>
          <ClientOnly minHeight={narrow ? 250 : 290}>
          <Plot x={xr} y={yr} equal={false} height={narrow ? 250 : 290} grid={false} axes={false} ticks={false} ariaLabel="Plano puntuación esperada frente a entropía">
            {[0, 0.5, 1, 1.5].map((v) => (
              <g key={v}>
                <Segment from={[x0, v]} to={[xr[1], v]} color={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={v === 0 ? 1.25 : 1} />
                <PlotText at={[xr[0], v]} anchor="start" offset={[2, 0]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
                  {v.toFixed(1)}
                </PlotText>
              </g>
            ))}
            {[-1, 0, 1, 2].filter((v) => v >= x0 && v <= xr[1]).map((v) => (
              <PlotText key={v} at={[v, 0]} offset={[0, 11]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
                {v === 0 ? '0' : num(v, 0)}
              </PlotText>
            ))}
            <Segment from={[x0, LOG6]} to={[xr[1], LOG6]} color="var(--ink-3)" width={1} dashed />
            <PlotText at={[xr[1], LOG6]} anchor="end" offset={[-2, -8]} style={{ fontWeight: 400, fontSize: 10.5 }}>
              log 6
            </PlotText>
            <PlotText at={[xr[0], yr[1]]} anchor="start" offset={[2, 9]} style={{ fontWeight: 400, fontSize: 10.5 }}>
              H (nats)
            </PlotText>
            <Cloud pts={cloud.map((c) => c.pt)} />
            <Curve points={frontier.down} color="var(--ink-2)" width={1.75} dashed />
            <Curve points={frontier.up} color="var(--accent)" width={2.5} />
            {mode === 'H' && <Segment from={[xr[0], h0]} to={[xr[1], h0]} color="var(--viz-3)" width={1.5} />}
            <Segment from={tangent[0]} to={tangent[1]} color="var(--viz-2)" width={1.75} />
            <PointMark at={[E, H]} color="var(--viz-2)" r={6} />
            <PlotText at={[xr[1], 0]} anchor="end" offset={[-2, 24]} style={{ fontWeight: 400, fontSize: 10.5 }}>
              puntuación esperada →
            </PlotText>
          </Plot>
          </ClientOnly>
          <Legend
            items={[
              { label: 'frontera, $T > 0$', color: 'var(--accent)', kind: 'line' },
              { label: 'frontera, $T < 0$', color: 'var(--ink-2)', kind: 'dash' },
              { label: 'recta de pendiente $-1/T$', color: 'var(--viz-2)', kind: 'line' },
              { label: 'distribuciones al azar', color: 'var(--ink-3)', kind: 'dot' },
              ...(mode === 'H' ? [{ label: 'entropía objetivo $H_0$', color: 'var(--viz-3)', kind: 'line' as const }] : []),
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
