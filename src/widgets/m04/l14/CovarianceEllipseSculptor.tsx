import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, Select, Segmented, Toggle, Button, Readout, LiveTex, Legend, RichText, clamp, type Vec2 } from '@/widgets/kit';
import { PointCloud, PlotText, Region2, panelTitle, twoCols, useNarrow, num, covFromShape, eigSym2, ellipsePoints, bmat2, coverage, chi2Radius, chi2Sample, stdSample2, type M2 } from './lib';

/*
  Interactivo 1 de m04-l14: escultor de covarianzas.
  Pregunta: ¿qué porcentaje de una gaussiana cabe dentro de la elipse de Mahalanobis de radio 1, 2 y 3?
  El lector arrastra los extremos de los ejes de la elipse (direcciones y longitudes de los autovectores de Σ).
  La nube es la imagen por L = U Λ^{1/2} de una muestra fija de N(0, I): cada punto conserva su distancia de
  Mahalanobis, así que las coberturas empíricas NO cambian al esculpir Σ (solo cambian con la muestra y con la dimensión).
  Panel derecho: la cobertura teórica P(χ²_d ≤ r²) para la dimensión d elegida, la empírica y la regla 68-95-99.7 de d = 1.
*/

const N = 800;
const R_COLORS = ['var(--viz-2)', 'var(--viz-1)', 'var(--viz-3)'];
const OUT_COLOR = 'var(--viz-8)';
const ONE_D = [0.6827, 0.9545, 0.9973];

interface Shape {
  s1: number;
  s2: number;
  phi: number;
}
const PRESETS: Record<string, { label: string; shape: Shape }> = {
  pos: { label: 'Correlación positiva', shape: { s1: 1.5, s2: 0.6, phi: 0.6 } },
  neg: { label: 'Correlación negativa', shape: { s1: 1.45, s2: 0.7, phi: -0.8 } },
  axes: { label: 'Alineada con los ejes', shape: { s1: 1.4, s2: 0.8, phi: 0 } },
  thin: { label: 'Casi degenerada', shape: { s1: 1.6, s2: 0.15, phi: 0.4 } },
  round: { label: 'Redonda (Σ = σ²I)', shape: { s1: 1, s2: 1, phi: 0 } },
};

const fmtPct = (p: number) => {
  const v = 100 * p;
  return `${num(v, v < 0.1 ? 3 : v < 1 ? 2 : 1)} %`;
};

export default function CovarianceEllipseSculptor({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const presetEn: Record<string, string> = {"Correlación positiva":"Positive correlation","Correlación negativa":"Negative correlation","Alineada con los ejes":"Axis-aligned","Casi degenerada":"Nearly degenerate","Redonda (Σ = σ²I)":"Round (Σ = σ²I)"};
  const narrow = useNarrow();
  const [preset, setPreset] = useState('pos');
  const [shape, setShape] = useState<Shape>(PRESETS.pos.shape);
  const [dim, setDim] = useState<'1' | '2' | '3' | '5' | '10'>('2');
  const [seed, setSeed] = useState(11);
  const [showAxes, setShowAxes] = useState(true);
  const [showShells, setShowShells] = useState(true);

  const { s1, s2, phi } = shape;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const L: M2 = [c * s1, -s * s2, s * s1, c * s2]; // columnas: ejes escalados (raíz de autovectores)
  const S = covFromShape(s1, s2, phi);
  const rho = S[1] / Math.sqrt(S[0] * S[3]);
  const eig = eigSym2(S[0], S[1], S[3]);
  const d = Number(dim);

  const z = useMemo(() => stdSample2(N, seed), [seed]);
  const pts = useMemo(() => z.map((p) => [L[0] * p[0] + L[1] * p[1], L[2] * p[0] + L[3] * p[1]] as Vec2), [z, s1, s2, phi]); // eslint-disable-line react-hooks/exhaustive-deps
  const norms2 = useMemo(() => (d === 2 ? z.map((p) => p[0] * p[0] + p[1] * p[1]) : chi2Sample(N, d, seed * 7 + d)), [z, d, seed]);
  const colors = useMemo(
    () =>
      z.map((p) => {
        const r = Math.hypot(p[0], p[1]);
        return r <= 1 ? R_COLORS[0] : r <= 2 ? R_COLORS[1] : r <= 3 ? R_COLORS[2] : OUT_COLOR;
      }),
    [z],
  );

  const theo = [1, 2, 3].map((r) => coverage(r, d));
  const emp = [1, 2, 3].map((r) => norms2.filter((v) => v <= r * r).length / N);
  const r95 = chi2Radius(0.95, d);
  const mean2 = d; // E‖Z‖² = d

  const load = (k: string) => {
    setPreset(k);
    setShape(PRESETS[k].shape);
  };
  const LIM = 4.6;
  const plotH = narrow ? 290 : 340;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        load('pos');
        setDim('2');
        setSeed(11);
        setShowAxes(true);
        setShowShells(true);
      }}
      hint={tr("Arrastra los extremos de los dos ejes para esculpir $\\mat{\\Sigma}$. Cambia la dimensión $d$ del panel derecho y compara con la regla 68-95-99.7 de una dimensión.", "Drag the endpoints of both axes to sculpt $\\mat{\\Sigma}$. Change dimension $d$ in the right panel and compare with the one-dimensional 68-95-99.7 rule.")}
      controls={
        <>
          <Select label={tr("Covarianza", "Covariance")} value={preset} options={Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: tr(p.label, presetEn[p.label] ?? p.label) }))} onChange={load} />
          <Segmented label={tr("Dimensión $d$ de la cobertura", "Coverage dimension $d$")} value={dim} options={(['1', '2', '3', '5', '10'] as const).map((v) => ({ value: v, label: v }))} onChange={setDim} />
          <Toggle label={tr("Ejes principales", "Principal axes")} checked={showAxes} onChange={setShowAxes} />
          <Toggle label={tr("Colorear por anillo", "Color by ring")} checked={showShells} onChange={setShowShells} />
          <Button onClick={() => setSeed((v) => v + 1)}>{tr("Otra muestra", "Another sample")}</Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={String.raw`\mat{\Sigma} = ${bmat2(S, 2)}`} />
          <Readout label="$\lambda_1,\ \lambda_2$" value={`${num(eig.l1, 3)},  ${num(eig.l2, 3)}`} />
          <Readout label="$\rho = \Sigma_{12}/\sqrt{\Sigma_{11}\Sigma_{22}}$" value={num(rho, 3)} />
          <Readout label="$\det\mat{\Sigma}$" value={num(S[0] * S[3] - S[1] * S[2], 3)} />
          <Readout label={(locale === 'en' ? `Mahalanobis radius covering 95 % (d = ${d})` : `Radio de Mahalanobis que cubre el 95 % (d = ${d})`)} value={num(r95, 3)} emphasis />
          <Readout label={tr("Radio típico $\\sqrt{d}$", "Typical radius $\\sqrt{d}$")} value={num(Math.sqrt(mean2), 3)} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Nube de $\\mathcal{N}(\\vb{0}, \\mat{\\Sigma})$ y elipses de Mahalanobis de radio 1, 2 y 3", "$\\mathcal{N}(\\vb{0}, \\mat{\\Sigma})$ cloud and Mahalanobis ellipses of radii 1, 2 and 3")} />
          </div>
          <Plot x={[-LIM, LIM]} y={[-LIM * 0.78, LIM * 0.78]} height={plotH} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={tr("Nube gaussiana bidimensional con sus elipses de Mahalanobis de radio 1, 2 y 3", "Two-dimensional Gaussian cloud with Mahalanobis ellipses of radii 1, 2 and 3")}>
            <Region2 points={ellipsePoints(L, 3)} fill={R_COLORS[2]} fillOpacity={0.07} stroke={R_COLORS[2]} width={1.5} />
            <Region2 points={ellipsePoints(L, 2)} fill={R_COLORS[1]} fillOpacity={0.1} stroke={R_COLORS[1]} width={1.75} />
            <Region2 points={ellipsePoints(L, 1)} fill={R_COLORS[0]} fillOpacity={0.16} stroke={R_COLORS[0]} width={2.25} />
            <PointCloud points={pts} r={2.1} color="var(--viz-1)" colors={showShells ? colors : undefined} opacity={0.62} stroke="none" />
            {showAxes && (
              <>
                <Segment from={[-3 * s1 * c, -3 * s1 * s]} to={[3 * s1 * c, 3 * s1 * s]} color="var(--ink-2)" width={1.25} dashed opacity={0.8} />
                <Segment from={[3 * s2 * s, -3 * s2 * c]} to={[-3 * s2 * s, 3 * s2 * c]} color="var(--ink-2)" width={1.25} dashed opacity={0.8} />
              </>
            )}
            <PlotText at={[ellipsePoints(L, 1, 8)[1][0], ellipsePoints(L, 1, 8)[1][1]]} offset={[0, 0]} style={{ fontSize: 10.5, fill: R_COLORS[0] }}>
              1
            </PlotText>
            <PlotText at={[ellipsePoints(L, 2, 8)[1][0], ellipsePoints(L, 2, 8)[1][1]]} style={{ fontSize: 10.5, fill: R_COLORS[1] }}>
              2
            </PlotText>
            <PlotText at={[ellipsePoints(L, 3, 8)[1][0], ellipsePoints(L, 3, 8)[1][1]]} style={{ fontSize: 10.5, fill: R_COLORS[2] }}>
              3
            </PlotText>
            <Draggable
              value={[s1 * c, s1 * s]}
              onChange={(p) => setShape((sh) => ({ ...sh, phi: Math.atan2(p[1], p[0]), s1: clamp(Math.hypot(p[0], p[1]), Math.max(sh.s2, 0.3), 1.7) }))}
              color="var(--ink)"
              r={6.5}
              name={tr("extremo del eje mayor", "major axis endpoint")}
            />
            <Draggable
              value={[-s2 * s, s2 * c]}
              onChange={(p) => setShape((sh) => ({ ...sh, s2: clamp(-p[0] * Math.sin(sh.phi) + p[1] * Math.cos(sh.phi), 0.12, sh.s1) }))}
              constrain={(p) => {
                const k = Math.max(0.12, -p[0] * s + p[1] * c);
                return [-k * s, k * c];
              }}
              color="var(--ink)"
              r={6.5}
              name={tr("extremo del eje menor", "minor axis endpoint")}
            />
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("dentro del radio 1", "within radius 1"), color: R_COLORS[0], kind: 'dot' },
                { label: tr("entre 1 y 2", "between 1 and 2"), color: R_COLORS[1], kind: 'dot' },
                { label: tr("entre 2 y 3", "between 2 and 3"), color: R_COLORS[2], kind: 'dot' },
                { label: tr("fuera del radio 3", "outside radius 3"), color: OUT_COLOR, kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Coverage of radius-$r$ ellipse in dimension $d = ${d}$` : `Cobertura de la elipse de radio $r$ en dimensión $d = ${d}$`)} />
          </div>
          <div style={{ display: 'grid', gap: '0.85rem', padding: '0.4rem 0.25rem 0.2rem' }}>
            {[1, 2, 3].map((r, i) => (
              <div key={r} style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem', fontFamily: 'var(--font-sans)', fontSize: '0.82rem', color: 'var(--ink-2)', marginBottom: 4 }}>
                  <span style={{ fontWeight: 600 }}>
                    <span aria-hidden="true" style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: R_COLORS[i], marginRight: 6 }} />
                    <RichText text={`$r = ${r}$`} />
                  </span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    <b style={{ color: 'var(--ink)' }}>{fmtPct(theo[i])}</b> <span style={{ color: 'var(--ink-3)' }}>({tr('muestra', 'sample')} {fmtPct(emp[i])})</span>
                  </span>
                </div>
                <div style={{ position: 'relative', height: 16, background: 'var(--viz-grid)', borderRadius: 4, overflow: 'hidden' }} role="img" aria-label={(locale === 'en' ? `Theoretical coverage for radius ${r} in dimension ${d}: ${fmtPct(theo[i])}` : `Cobertura teórica del radio ${r} en dimensión ${d}: ${fmtPct(theo[i])}`)}>
                  <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max(0.4, 100 * theo[i])}%`, background: R_COLORS[i], opacity: 0.88 }} />
                  <div style={{ position: 'absolute', top: 0, bottom: 0, left: `calc(${100 * emp[i]}% - 1px)`, width: 2, background: 'var(--ink)' }} />
                  <div style={{ position: 'absolute', top: 2, bottom: 2, left: `calc(${100 * ONE_D[i]}% - 1px)`, width: 0, borderLeft: '2px dashed var(--ink)', opacity: 0.55 }} />
                </div>
              </div>
            ))}
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.74rem', color: 'var(--ink-3)', lineHeight: 1.45 }}>
              <RichText text={tr("Barra: $P(\\chi^2_d \\le r^2)$. Raya sólida: fracción de la muestra. Raya discontinua: la regla 68.3 / 95.4 / 99.7 de $d = 1$.", "Bar: $P(\\chi^2_d \\le r^2)$. Solid line: sample fraction. Dashed line: the 68.3 / 95.4 / 99.7 rule for $d = 1$.")} />
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
