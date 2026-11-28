import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Curve, Region, Segment, PointMark, Slider, Select, Segmented, Toggle, Readout, LiveTex, Legend, Callout, RichText, useNarrow, type Vec2 } from '@/widgets/kit';
import { GENS, GEN_IDS, LN2, fmt, gaussDivs, integrand, nlogpdf, PlotText, panelTitle, type GenId } from './lib';

/*
  Interactivo 1 de m07-l12: el zoo de divergencias f.
  Pregunta: ¿en qué se diferencian KL, KL inversa, variación total, Hellinger², χ² y Jensen-Shannon si todas
  son Σ q f(p/q)?
  El lector elige el generador f (se dibuja su gráfica, con la tangente en t = 1), separa dos gaussianas
  P = N(0, 1) y Q = N(Δ, σ²) y ve el integrando q·f(p/q) cuya área es la divergencia. Abajo, las seis
  divergencias frente a Δ: TV, H² y JS se saturan (1, 2, log 2), KL crece como Δ²/2 y χ² explota como e^{Δ²}.
  En escala logarítmica se ve el comportamiento local común, D_f ≈ f''(1)/2 · χ², salvo la TV, que es lineal.
*/

const DMAX = 5;
const NPTS = 81;
const LOG_LO = -3;
const LOG_HI = 2.5;

export default function FDivergenceZoo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const genName = (id: GenId) => en ? ({kl:'KL', rkl:'Reverse KL', tv:'Total variation', h2:'Hellinger²', chi2:'Pearson χ²', js:'Jensen-Shannon'} as Record<GenId,string>)[id] : GENS[id].name;
  const [gen, setGen] = useState<GenId>('kl');
  const [delta, setDelta] = useState(1.5);
  const [s, setS] = useState(1);
  const [scale, setScale] = useState<'lin' | 'log'>('lin');
  const [shift, setShift] = useState(false);
  const narrow = useNarrow();
  const G = GENS[gen];

  // curvas de las seis divergencias frente a Δ (dependen solo de σ)
  const curves = useMemo(() => {
    const out: Record<GenId, Vec2[]> = { kl: [], rkl: [], tv: [], h2: [], chi2: [], js: [] };
    for (let i = 0; i < NPTS; i++) {
      const d = (DMAX * i) / (NPTS - 1);
      const v = gaussDivs(d, s).pq;
      for (const id of GEN_IDS) out[id].push([d, v[id]]);
    }
    return out;
  }, [s]);

  const cur = useMemo(() => gaussDivs(delta, s), [delta, s]);
  const vpq = cur.pq[gen];
  const vqp = cur.qp[gen];
  const chi = cur.pq.chi2;
  const localRatio = Number.isFinite(G.d2) && chi > 0 && Number.isFinite(chi) ? vpq / ((G.d2 / 2) * chi) : NaN;

  const lp = (x: number) => nlogpdf(x, 0, 1);
  const lq = (x: number) => nlogpdf(x, delta, s);
  const integ = (x: number) => integrand(gen, lp(x), lq(x), shift);

  // escala del panel de densidades: que quepan p, q y la mayor parte del integrando
  const yMaxDens = useMemo(() => {
    let m = Math.max(0.4, 1 / (s * Math.sqrt(2 * Math.PI)));
    for (let x = -5; x <= 9; x += 0.05) m = Math.max(m, Math.min(1.1, integ(x)));
    return Math.min(1.15, m * 1.12);
  }, [gen, delta, s, shift]); // eslint-disable-line react-hooks/exhaustive-deps
  const yMinDens = useMemo(() => {
    let m = 0;
    for (let x = -5; x <= 9; x += 0.05) m = Math.min(m, integ(x));
    return Math.max(-0.45, m * 1.15 - 0.03);
  }, [gen, delta, s, shift]); // eslint-disable-line react-hooks/exhaustive-deps

  const fShown = (t: number) => G.f(t) - (shift ? G.d1 * (t - 1) : 0);
  const tr = (v: number) => (scale === 'lin' ? v : v > 0 ? Math.log10(v) : NaN);
  const yDomC: [number, number] = scale === 'lin' ? [0, 3] : [LOG_LO, LOG_HI];

  const reset = () => {
    setGen('kl');
    setDelta(1.5);
    setS(1);
    setScale('lin');
    setShift(false);
  };

  const status = (() => {
    if (!Number.isFinite(vpq))
      return { tone: 'warn' as const, text: en ? `$${G.sym}(P\\,\\|\\,Q) = \\infty$: the $q$ tail falls so quickly that $\\int p^2/q$ diverges. In the other direction it is ${fmt(vqp)}.` : `$${G.sym}(P\\,\\|\\,Q) = \\infty$: la cola de $q$ cae tan deprisa que $\\int p^2/q$ diverge. En la otra dirección vale ${fmt(vqp)}.` };
    if (Number.isFinite(G.bound) && vpq > 0.95 * G.bound)
      return { tone: 'warn' as const, text: en ? `Saturated: ${genName(gen)} is within 5% of its maximum (${gen === 'js' ? '$\\log 2$' : G.bound}). Separating the Gaussians further barely changes it.` : `Saturada: ${G.name} está a menos de un 5 % de su máximo (${gen === 'js' ? '$\\log 2$' : G.bound}). Separar más las gaussianas apenas la cambia.` };
    if (Math.abs(vpq - vqp) > 1e-3 * Math.max(1, Math.abs(vpq)))
      return { tone: 'info' as const, text: en ? `Asymmetric: with $\\sigma \\neq 1$, $${G.sym}(P\\,\\|\\,Q) \\neq ${G.sym}(Q\\,\\|\\,P)$. Try Hellinger, TV or Jensen-Shannon: they are unchanged by swapping.` : `Asimétrica: con $\\sigma \\neq 1$, $${G.sym}(P\\,\\|\\,Q) \\neq ${G.sym}(Q\\,\\|\\,P)$. Prueba Hellinger, TV o Jensen-Shannon: no cambian al intercambiar.` };
    if (gen === 'tv') return { tone: 'info' as const, text: en ? 'TV is not differentiable at $t = 1$: near $\\Delta = 0$ it grows linearly, not as $\\Delta^2$. Check on a logarithmic scale.' : 'La TV no es derivable en $t = 1$: cerca de $\\Delta = 0$ crece linealmente, no como $\\Delta^2$. Compruébalo en escala logarítmica.' };
    return { tone: 'info' as const, text: en ? 'The shaded (signed) area is the divergence. Enable the nonnegative form: the integrand changes, the area does not.' : 'El área sombreada (con signo) es la divergencia. Activa la forma no negativa: el integrando cambia, el área no.' };
  })();

  const hDens = narrow ? 170 : 190;
  const hF = narrow ? 170 : 190;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Choose a generator and separate the Gaussians. See which curves flatten and which explode; change σ to break symmetry." : "Elige un generador y separa las gaussianas. Mira qué curvas se aplanan y cuáles se disparan; cambia σ para romper la simetría."}
      controls={
        <>
          <Select label={en ? "Generator f" : "Generador f"} value={gen} options={GEN_IDS.map((id) => ({ value: id, label: genName(id) }))} onChange={setGen} />
          <Slider label={en ? "Separation $\\Delta$" : "Separación $\\Delta$"} value={delta} min={0} max={DMAX} step={0.05} onChange={setDelta} color="var(--viz-2)" />
          <Slider label={en ? "Deviation $\\sigma$ of $Q$" : "Desviación $\\sigma$ de $Q$"} value={s} min={0.75} max={2} step={0.05} onChange={setS} color="var(--viz-2)" />
          <Segmented
            label={en ? "Vertical scale" : "Escala vertical"}
            value={scale}
            onChange={setScale}
            options={[
              { value: 'lin', label: en ? 'Linear' : 'Lineal' },
              { value: 'log', label: en ? 'Logarithmic' : 'Logarítmica' },
            ]}
          />
          <Toggle label={en ? "Nonnegative form $f(t) - f'(1)(t - 1)$" : "Forma no negativa $f(t) - f'(1)(t - 1)$"} checked={shift} onChange={setShift} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`f(t) = ${G.tex}${shift && G.d1 !== 0 ? (G.d1 > 0 ? ' - (t - 1)' : ' + (t - 1)') : ''}`} />
          <Readout label={`$${G.sym}(P\\,\\|\\,Q)$`} value={fmt(vpq)} emphasis color={G.color} />
          <Readout label={`$${G.sym}(Q\\,\\|\\,P)$`} value={fmt(vqp)} />
          <Readout label={en ? "Upper bound" : "Cota superior"} value={Number.isFinite(G.bound) ? (gen === 'js' ? `log 2 = ${fmt(LN2)}` : fmt(G.bound, 0)) : (en ? 'none' : 'ninguna')} />
          <Readout label="$f''(1)$" value={Number.isFinite(G.d2) ? fmt(G.d2, 2) : (en ? 'does not exist' : 'no existe')} />
          <Readout label="$D_f \,/\, \tfrac{f''(1)}{2}\chi^2$" value={Number.isFinite(localRatio) ? fmt(localRatio) : (en ? 'n/a' : 'no aplica')} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.8fr) minmax(0, 1.2fr)', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Generator $f(t)$ with $t = p/q$" : "El generador $f(t)$, con $t = p/q$"} />
          </div>
          <Plot x={[0, 4]} y={[-1.2, 2.6]} equal={false} height={hF} xStep={1} yStep={1} ariaLabel={en ? "Graph of generator f" : "Gráfica del generador f"}>
            {!shift && G.d1 !== 0 && <FunctionGraph f={(t) => G.d1 * (t - 1)} color="var(--ink-3)" width={1.25} dashed />}
            <FunctionGraph f={fShown} domain={[0.001, 4]} color={G.color} width={2.75} samples={300} />
            <PointMark at={[1, 0]} color="var(--ink)" r={4.5} />
            <PlotText at={[1, 0]} anchor="start" offset={[10, 16]}>
              f(1) = 0
            </PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Densities $p$, $q$ and integrand $q\\,f(p/q)$: its area is $D_f$" : "Densidades $p$, $q$ y el integrando $q\\,f(p/q)$: su área es $D_f$"} />
          </div>
          <Plot x={[-5, 9]} y={[yMinDens, yMaxDens]} equal={false} height={hDens} xStep={2} ticks ariaLabel={en ? "P and Q densities and divergence integrand" : "Densidades de P y Q y el integrando de la divergencia"}>
            <Region f={(x) => Math.max(yMinDens, Math.min(yMaxDens, integ(x)))} a={-5} b={9} color={G.color} opacity={0.3} samples={280} />
            <FunctionGraph f={(x) => Math.exp(lp(x))} color="var(--viz-1)" width={2} samples={240} />
            <FunctionGraph f={(x) => Math.exp(lq(x))} color="var(--viz-2)" width={2} samples={240} />
            <FunctionGraph f={(x) => Math.max(yMinDens - 1, Math.min(yMaxDens + 1, integ(x)))} color={G.color} width={1.25} samples={280} />
          </Plot>
          <Legend
            items={[
              { label: '$p = \\mathcal{N}(0, 1)$', color: 'var(--viz-1)' },
              { label: '$q = \\mathcal{N}(\\Delta, \\sigma^2)$', color: 'var(--viz-2)' },
              { label: '$q\\,f(p/q)$', color: G.color, kind: 'area' },
            ]}
          />
        </div>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
        <RichText text={en ? `The six divergences $D_f(P\\,\\|\\,Q)$ versus separation $\\Delta$ (in nats${scale === 'log' ? ', logarithmic axis' : ''})` : `Las seis divergencias $D_f(P\\,\\|\\,Q)$ frente a la separación $\\Delta$ (en nats${scale === 'log' ? ', eje logarítmico' : ''})`} />
      </div>
      <Plot x={[0, DMAX]} y={yDomC} equal={false} height={narrow ? 210 : 240} xStep={1} yStep={scale === 'lin' ? 0.5 : 1} ticks={scale === 'lin'} grid="major" margin={{ left: 34 }} ariaLabel={en ? "Divergences versus separation" : "Divergencias frente a la separación"}>
        {scale === 'log' &&
          [-3, -2, -1, 0, 1, 2].map((e) => (
            <PlotText key={e} at={[0, e]} anchor="start" offset={[4, -7]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {e === 0 ? '1' : e === 1 ? '10' : e === 2 ? '100' : e === -1 ? '0.1' : e === -2 ? '0.01' : '0.001'}
            </PlotText>
          ))}
        {scale === 'log' &&
          [1, 2, 3, 4, 5].map((d) => (
            <PlotText key={`x${d}`} at={[d, LOG_LO]} anchor={d === DMAX ? 'end' : 'middle'} offset={[d === DMAX ? -3 : 0, -8]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {String(d)}
            </PlotText>
          ))}
        {scale === 'lin' && (
          <>
            <Segment from={[0, LN2]} to={[DMAX, LN2]} color="var(--viz-7)" width={1} dashed opacity={0.6} />
            <Segment from={[0, 1]} to={[DMAX, 1]} color="var(--viz-3)" width={1} dashed opacity={0.6} />
            <Segment from={[0, 2]} to={[DMAX, 2]} color="var(--viz-4)" width={1} dashed opacity={0.6} />
          </>
        )}
        {GEN_IDS.filter((id) => id !== gen).map((id) => (
          <Curve key={id} points={curves[id].map(([d, v]) => [d, tr(v)] as Vec2)} color={GENS[id].color} width={1.6} opacity={0.6} />
        ))}
        <Curve points={curves[gen].map(([d, v]) => [d, tr(v)] as Vec2)} color={G.color} width={3.2} />
        <Segment from={[delta, yDomC[0]]} to={[delta, yDomC[1]]} color="var(--ink-3)" width={1} />
        {GEN_IDS.map((id) => {
          const v = tr(cur.pq[id]);
          return Number.isFinite(v) && v <= yDomC[1] && v >= yDomC[0] ? <PointMark key={id} at={[delta, v]} color={GENS[id].color} r={id === gen ? 5.5 : 3.5} /> : null;
        })}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend items={GEN_IDS.map((id) => ({ label: genName(id), color: GENS[id].color, kind: 'line' as const }))} />
      </div>
    </Widget>
  );
}
