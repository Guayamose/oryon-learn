import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, FunctionGraph, Segment, PointMark, Draggable, Select, Segmented, Toggle, Readout, Legend, Callout, RichText, useNarrow, rng, usePlot, type Vec2 } from '@/widgets/kit';
import { SIMPLEX_V, fmt, fromXY, klD, toXY, tvD, useMounted, PlotText, panelTitle, px } from './lib';

/*
  Interactivo 4 de m07-l12: Pinsker en el símplex.
  Pregunta: ¿cuánto obliga una KL pequeña a que dos distribuciones se parezcan, y cuándo es ajustada la cota?
  A la izquierda, el símplex de las distribuciones de 3 resultados con dos puntos arrastrables p y q. A la
  derecha, 1500 pares aleatorios en el plano (TV, KL), la curva de Pinsker KL = 2·TV² (ninguno queda por
  debajo) y, opcionalmente, la de Bretagnolle-Huber KL = −log(1 − TV²), mejor cuando la TV se acerca a 1.
  El par del lector es el punto grande; el segmento vertical mide la holgura. La cota es casi exacta para
  pares cercanos que se diferencian en dos resultados con q repartida mitad y mitad entre ellos.
*/

type Dir = 'pq' | 'qp';
type PresetKey = 'base' | 'tight' | 'vertex' | 'hole';
const PRESETS: Record<PresetKey, { label: string; p: number[]; q: number[] }> = {
  base: { label: 'Punto de partida', p: [0.5, 0.3, 0.2], q: [0.2, 0.3, 0.5] },
  tight: { label: 'Casi ajustada', p: [0.54, 0.46, 0], q: [0.46, 0.54, 0] },
  vertex: { label: 'Cerca de un vértice', p: [0.92, 0.04, 0.04], q: [0.8, 0.1, 0.1] },
  hole: { label: 'q con un cero', p: [0.4, 0.4, 0.2], q: [0.5, 0.5, 0] },
};
const KMAX = 3;
const C_P = 'var(--viz-1)';
const C_Q = 'var(--viz-2)';
const C_PIN = 'var(--viz-8)';
const C_BH = 'var(--viz-7)';

function Dots({ pts }: { pts: Vec2[] }) {
  const { sx, sy } = usePlot();
  let d = '';
  for (const [x, y] of pts) {
    const X = px(sx(x));
    const Y = px(sy(Math.min(y, KMAX)));
    d += `M${X - 1.6},${Y}a1.6,1.6 0 1,0 3.2,0a1.6,1.6 0 1,0 -3.2,0`;
  }
  return <path d={d} fill="var(--ink-3)" opacity={0.42} />;
}

export default function PinskerSimplex({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState<number[]>(PRESETS.base.p);
  const [q, setQ] = useState<number[]>(PRESETS.base.q);
  const [preset, setPreset] = useState<PresetKey>('base');
  const [dir, setDir] = useState<Dir>('pq');
  const [bh, setBh] = useState(false);
  const mounted = useMounted();
  const narrow = useNarrow();

  // nube de pares aleatorios (Dirichlet(1,1,1)); solo en el cliente
  const cloud = useMemo(() => {
    if (!mounted) return [] as Vec2[];
    const r = rng(12);
    const dir3 = () => {
      const g = [0, 1, 2].map(() => -Math.log(1 - r.uniform()));
      const s = g[0] + g[1] + g[2];
      return g.map((v) => v / s);
    };
    const pts: Vec2[] = [];
    for (let i = 0; i < 1500; i++) {
      const a = dir3();
      const b = dir3();
      pts.push([tvD(a, b), klD(a, b)]);
    }
    return pts;
  }, [mounted]);

  const [A, B] = dir === 'pq' ? [p, q] : [q, p];
  const TV = tvD(p, q);
  const KL = klD(A, B);
  const pin = 2 * TV * TV;
  const ratio = TV > 1e-9 ? KL / pin : NaN;
  const bhB = TV < 1 ? -Math.log(1 - TV * TV) : Infinity;

  const reset = (k: PresetKey = 'base') => {
    setP(PRESETS[k].p);
    setQ(PRESETS[k].q);
    setPreset(k);
    setDir('pq');
  };

  const status = (() => {
    if (!Number.isFinite(KL))
      return { tone: 'warn' as const, text: en ? `$\\KL = \\infty$: ${dir === 'pq' ? 'q' : 'p'} assigns probability 0 to an outcome produced by ${dir === 'pq' ? 'p' : 'q'}. Pinsker holds trivially and there is no inverse bound: TV may be small with infinite KL.` : `$\\KL = \\infty$: ${dir === 'pq' ? 'q' : 'p'} da probabilidad 0 a un resultado que ${dir === 'pq' ? 'p' : 'q'} produce. Pinsker se cumple trivialmente y no hay cota inversa: la TV puede ser pequeña con KL infinita.` };
    if (TV < 1e-6) return { tone: 'good' as const, text: en ? '$p = q$: both divergences are 0.' : '$p = q$: las dos divergencias son 0.' };
    if (ratio < 1.05) return { tone: 'good' as const, text: en ? `Nearly tight: KL is only ${fmt((ratio - 1) * 100, 1)}% greater than $2\\,\\mathrm{TV}^2$. This occurs for close pairs differing in two outcomes that share almost all mass equally.` : `Casi ajustada: la KL es solo un ${fmt((ratio - 1) * 100, 1)} % mayor que $2\\,\\mathrm{TV}^2$. Ocurre con pares cercanos que difieren en dos resultados que se reparten casi toda la masa, mitad y mitad.` };
    if (bh && bhB > pin) return { tone: 'info' as const, text: en ? 'Here the Bretagnolle-Huber bound improves on Pinsker: near TV 1, $2\\,\\mathrm{TV}^2 \\le 2$ is weak while $-\\log(1 - \\mathrm{TV}^2)$ grows without bound.' : 'Aquí la cota de Bretagnolle-Huber es mejor que la de Pinsker: con TV cerca de 1, $2\\,\\mathrm{TV}^2 \\le 2$ se queda corta y $-\\log(1 - \\mathrm{TV}^2)$ crece sin límite.' };
    return { tone: 'info' as const, text: en ? `KL is ${fmt(ratio, 2)} times $2\\,\\mathrm{TV}^2$. Find a case where the ratio approaches 1.` : `La KL es ${fmt(ratio, 2)} veces $2\\,\\mathrm{TV}^2$. Busca el caso en que el cociente se acerca a 1.` };
  })();

  const xy = (v: number[]) => toXY(v);
  const kPlot = Math.min(KL, KMAX);
  const hPl = narrow ? 260 : 290;

  return (
    <Widget
      onReset={() => reset('base')}
      hint={en ? "Drag p and q around the triangle. The large point in the (TV, KL) plane never crosses the red curve: find where it touches." : "Arrastra p y q por el triángulo. El punto grande del plano (TV, KL) nunca cruza la curva roja: busca dónde la toca."}
      controls={
        <>
          <Select label={en ? "Example" : "Ejemplo"} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({base:'Starting point', tight:'Nearly tight', vertex:'Near a vertex', hole:'q has a zero'} as Record<PresetKey,string>)[k] : PRESETS[k].label }))} onChange={(k) => reset(k)} />
          <Segmented
            label={en ? "KL direction" : "Dirección de la KL"}
            value={dir}
            onChange={setDir}
            options={[
              { value: 'pq', label: '$\\KL(p\\,\\|\\,q)$' },
              { value: 'qp', label: '$\\KL(q\\,\\|\\,p)$' },
            ]}
          />
          <Toggle label={en ? "Bretagnolle-Huber bound" : "Cota de Bretagnolle-Huber"} checked={bh} onChange={setBh} color={C_BH} />
        </>
      }
      readouts={
        <>
          <Readout label="$p$" value={p.map((v) => fmt(v, 2)).join(', ')} color={C_P} />
          <Readout label="$q$" value={q.map((v) => fmt(v, 2)).join(', ')} color={C_Q} />
          <Readout label="TV" value={fmt(TV)} emphasis />
          <Readout label={`$\\KL(${dir === 'pq' ? 'p\\,\\|\\,q' : 'q\\,\\|\\,p'})$ (nats)`} value={fmt(KL)} emphasis />
          <Readout label="Pinsker: $2\,\mathrm{TV}^2$" value={fmt(pin)} color={C_PIN} />
          <Readout label={en ? "Ratio $\\KL / 2\\,\\mathrm{TV}^2$" : "Cociente $\\KL / 2\\,\\mathrm{TV}^2$"} value={Number.isFinite(ratio) ? fmt(ratio) : (en ? 'n/a' : 'no aplica')} />
          <Readout label={en ? "Maximum TV from Pinsker" : "TV máxima según Pinsker"} value={Number.isFinite(KL) ? fmt(Math.sqrt(KL / 2)) : '∞'} />
          {bh && <Readout label="Bretagnolle-Huber: $-\log(1 - \mathrm{TV}^2)$" value={fmt(bhB)} color={C_BH} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.85fr) minmax(0, 1.15fr)', gap: '0.6rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Three-outcome simplex (each vertex is certainty in one)' : 'Símplex de 3 resultados (cada vértice es la certeza en uno)'}</div>
          <Plot x={[-0.12, 1.12]} y={[-0.12, 0.97]} height={narrow ? 250 : 270} grid={false} axes={false} ticks={false} ariaLabel={en ? "Simplex with distributions p and q" : "Símplex con las distribuciones p y q"}>
            <Polygon points={SIMPLEX_V} fill="var(--accent)" fillOpacity={0.05} stroke="var(--line-strong)" width={1.25} />
            <Segment from={xy(p)} to={xy(q)} color="var(--ink-3)" width={1.25} dashed />
            {SIMPLEX_V.map((v, i) => (
              <PlotText key={i} at={v} offset={[i === 0 ? -6 : i === 1 ? 6 : 0, i === 2 ? -11 : 9]} anchor={i === 0 ? 'end' : i === 1 ? 'start' : 'middle'} style={{ fontSize: 12 }}>
                {String(i + 1)}
              </PlotText>
            ))}
            <Draggable value={xy(p)} onChange={(v) => { setP(fromXY(v)); }} constrain={(v) => toXY(fromXY(v))} color={C_P} r={8} label="p" labelOffset={[11, -11]} name={en ? "distribution p" : "distribución p"} />
            <Draggable value={xy(q)} onChange={(v) => { setQ(fromXY(v)); }} constrain={(v) => toXY(fromXY(v))} color={C_Q} r={8} label="q" labelOffset={[11, -11]} name={en ? "distribution q" : "distribución q"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Each gray point is a random pair: $(\\mathrm{TV}, \\KL)$" : "Cada punto gris es un par aleatorio: $(\\mathrm{TV}, \\KL)$"} />
          </div>
          <Plot x={[0, 1]} y={[0, KMAX]} equal={false} height={hPl} xStep={0.2} yStep={0.5} grid="major" xLabel="TV" yLabel="KL" margin={{ left: 30, bottom: 20 }} ariaLabel={en ? "TV versus KL plane with Pinsker curve" : "Plano TV frente a KL con la curva de Pinsker"}>
            <Dots pts={cloud} />
            <FunctionGraph f={(t) => 2 * t * t} color={C_PIN} width={2.5} domain={[0, 1]} />
            {bh && <FunctionGraph f={(t) => (t < 1 ? -Math.log(1 - t * t) : NaN)} color={C_BH} width={2.25} dashed domain={[0, 0.9999]} samples={600} />}
            <Segment from={[TV, Math.min(pin, KMAX)]} to={[TV, kPlot]} color="var(--ink)" width={2} opacity={0.75} />
            <PointMark at={[TV, kPlot]} color="var(--ink)" r={6.5} />
            {!Number.isFinite(KL) && (
              <PlotText at={[TV, KMAX]} offset={[0, 12]} style={{ fontSize: 14, fill: 'var(--ink)' }}>
                ∞
              </PlotText>
            )}
          </Plot>
          <Legend
            items={[
              { label: en ? 'random pairs' : 'pares aleatorios', color: 'var(--ink-3)', kind: 'dot' },
              { label: 'Pinsker: $\\KL = 2\\,\\mathrm{TV}^2$', color: C_PIN },
              ...(bh ? [{ label: 'Bretagnolle-Huber', color: C_BH, kind: 'dash' as const }] : []),
              { label: en ? 'your pair' : 'tu par', color: 'var(--ink)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
