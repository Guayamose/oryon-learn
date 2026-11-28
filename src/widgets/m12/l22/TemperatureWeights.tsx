import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, RichText } from '@/widgets/kit';
import { sphereDensity, num, pct, minus, panelTitle, SvgText, useNarrow, useWidth, scaleOf, linearTicks } from './lib';
import { HISTS, HIST_TAUS, HIST_BINS, HIST_N, type HistSet } from './weightsData';

/*
  Interactivo «La temperatura reparte el gradiente» de m12-l22.
  Pregunta: con N − 1 = 1022 negativos por ancla (lote de 512 imágenes, 2N vistas), ¿cuáles reciben el gradiente de NT-Xent?
  El peso del negativo j en el gradiente es w_j = e^{s_j/τ} / (e^{s_+/τ} + Σ_k e^{s_k/τ}); la fuerza que recibe es w_j/τ.
  Dos modos:
   1) Modelo: los negativos son uniformes en la esfera S^{d−1} y el ancla es fija. La similitud s = ⟨z_a, z_j⟩ tiene
      densidad ∝ (1 − s²)^{(d−3)/2} (exacta). Todas las cantidades son esperanzas bajo esa densidad con 1022 negativos.
   2) Medido: histogramas de similitudes (40 intervalos en [−1, 1]) de un SimCLR entrenado en la lección (celda de
      alineamiento y negativos del laboratorio) sobre 5000 imágenes de test: positivos, negativos de la misma clase
      (falsos negativos) y de otra clase. Los pesos se calculan con el τ del deslizador sobre esas distribuciones.
*/

const NNEG = 1022;
type Mode = 'model' | 'measured';

interface Dist {
  s: number[];
  /** negativos esperados por intervalo de similitud, por grupo */
  groups: { name: string; color: string; n: number[] }[];
  width: number;
}

function modelDist(d: number): Dist {
  const { s, p } = sphereDensity(d, 400);
  const width = 2 / 400;
  return { s: Array.from(s), width, groups: [{ name: 'negativos', color: 'var(--viz-1)', n: Array.from(p, (v) => v * width * NNEG) }] };
}

function measuredDist(h: HistSet): Dist {
  const nb = HIST_BINS;
  const width = 2 / nb;
  const s = Array.from({ length: nb }, (_, i) => -1 + (i + 0.5) * width);
  return {
    s,
    width,
    groups: [
      { name: 'otra clase', color: 'var(--viz-1)', n: h.diff.map((v) => v * (1 - h.fracSame) * NNEG) },
      { name: 'misma clase (falsos negativos)', color: 'var(--viz-8)', n: h.same.map((v) => v * h.fracSame * NNEG) },
    ],
  };
}

export default function TemperatureWeights({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);
  const [mode, setMode] = useState<Mode>('model');
  const [lt, setLt] = useState(Math.log10(0.2));
  const [ld, setLd] = useState(Math.log10(32));
  const [sp, setSp] = useState(0.8);
  const [mi, setMi] = useState(2);
  const tau = 10 ** lt;
  const dim = Math.round(10 ** ld);

  const dist = useMemo(() => (mode === 'model' ? modelDist(dim) : measuredDist(HISTS[HIST_TAUS[mi]])), [mode, dim, mi]);

  // pesos por intervalo (relativos a e^{1/τ} para no desbordar)
  const wt = dist.s.map((s) => Math.exp((s - 1) / tau));
  const negMass = dist.groups.map((g) => g.n.reduce((a, n, i) => a + n * wt[i], 0));
  const negSq = dist.groups.reduce((acc, g) => acc + g.n.reduce((a, n, i) => a + n * wt[i] * wt[i], 0), 0);
  const total = negMass.reduce((a, b) => a + b, 0);
  const posW = Math.exp((sp - 1) / tau);
  const pPos = posW / (posW + total);
  const nEff = (total * total) / negSq;
  // parte de la masa de los 10 negativos más parecidos al ancla (de mayor similitud hacia abajo)
  let left = 10;
  let top = 0;
  for (let i = dist.s.length - 1; i >= 0 && left > 0; i--) {
    const cnt = dist.groups.reduce((a, g) => a + g.n[i], 0);
    const take = Math.min(left, cnt);
    if (cnt > 0) top += (take / cnt) * dist.groups.reduce((a, g) => a + g.n[i] * wt[i], 0);
    left -= take;
  }
  const topShare = top / total;
  const meanS = dist.groups.reduce((acc, g) => acc + g.n.reduce((a, n, i) => a + n * wt[i] * dist.s[i], 0), 0) / total;
  const falseShare = mode === 'measured' ? negMass[1] / total : 0;
  const falseCount = mode === 'measured' ? dist.groups[1].n.reduce((a, b) => a + b, 0) / NNEG : 0;

  // curvas: cuentas (arriba) y reparto de la fuerza (abajo), como porcentaje por unidad de similitud
  const countCurves = dist.groups.map((g) => g.n.map((n) => (100 * n) / NNEG / dist.width));
  const massCurves = dist.groups.map((g) => g.n.map((n, i) => (100 * n * wt[i]) / total / dist.width));
  const maxTop = Math.max(...countCurves.flat(), 1e-9);
  const maxBot = Math.max(...massCurves.flat(), 1e-9);
  const smoothPlot = dist.s.length > 100;

  const PW = Math.max(240, w);
  const PH = narrow ? 130 : 150;
  const m = { l: 44, r: 12, t: 8, b: 24 };
  const sx = scaleOf(-1, 1, m.l, PW - m.r);
  const xt = [-1, -0.5, 0, 0.5, 1].map((v) => ({ v, label: minus(String(v)) }));

  const panel = (title: string, curves: number[][], maxV: number, withTicks: boolean, stacked: boolean) => {
    const yTop = linearTicks(0, maxV, 3);
    const sy = scaleOf(0, maxV * 1.05, PH - m.b, m.t);
    const area = (vals: number[]) => {
      const pts = dist.s.map((s, i) => `${sx(s)},${sy(vals[i])}`);
      return `${sx(dist.s[0])},${sy(0)} ${pts.join(' ')} ${sx(dist.s[dist.s.length - 1])},${sy(0)}`;
    };
    return (
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={title} />
        </div>
        <svg viewBox={`0 0 ${PW} ${PH}`} width={PW} height={PH} role="img" aria-label={title} style={{ display: 'block', maxWidth: '100%' }}>
          {xt.map((t) => (
            <g key={`x${t.v}`}>
              <line x1={sx(t.v)} x2={sx(t.v)} y1={m.t} y2={PH - m.b} stroke="var(--viz-grid)" />
              {withTicks && (
                <SvgText x={sx(t.v)} y={PH - m.b + 14} anchor="middle" size={10} weight={500}>
                  {t.label}
                </SvgText>
              )}
            </g>
          ))}
          {yTop.map((t) => (
            <g key={`y${t.v}`}>
              <line x1={m.l} x2={PW - m.r} y1={sy(t.v)} y2={sy(t.v)} stroke="var(--viz-grid)" />
              <SvgText x={m.l - 5} y={sy(t.v) + 3} anchor="end" size={10} weight={500}>
                {t.label}
              </SvgText>
            </g>
          ))}
          {curves.map((vals, gi) => (
            <g key={gi}>
              <polygon points={area(vals)} fill={dist.groups[gi].color} opacity={stacked ? 0.35 : 0.3} />
              <polyline points={dist.s.map((s, i) => `${sx(s)},${sy(vals[i])}`).join(' ')} fill="none" stroke={dist.groups[gi].color} strokeWidth={smoothPlot ? 1.75 : 1.5} strokeLinejoin="round" />
            </g>
          ))}
          <line x1={sx(sp)} x2={sx(sp)} y1={m.t} y2={PH - m.b} stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="5 3" />
          <SvgText x={sx(sp) - 4} y={m.t + 10} anchor="end" size={10} color="var(--ink-2)">
            {en ? 'positive' : 'positivo'}
          </SvgText>
        </svg>
      </div>
    );
  };

  const reset = () => {
    setMode('model');
    setLt(Math.log10(0.2));
    setLd(Math.log10(32));
    setSp(0.8);
    setMi(2);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Lower $\\tau$ and watch the bottom distribution shift right. The measured mode estimates weights from aggregated histograms." : "Baja $\\tau$ y mira cómo el reparto de abajo se desplaza hacia la derecha. El modo medido aproxima los pesos a partir de histogramas agregados."}
      controls={
        <>
          <Segmented<Mode>
            label={en ? "Negative similarities" : "Similitudes de los negativos"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'model', label: (en ? "Model: uniform sphere" : 'Modelo: esfera uniforme') },
              { value: 'measured', label: (en ? "Measured in SimCLR" : 'Medido en SimCLR') },
            ]}
          />
          <Slider label={en ? "Loss temperature $\\tau$" : "Temperatura de la pérdida $\\tau$"} value={lt} min={Math.log10(0.03)} max={Math.log10(2)} step={0.01} onChange={setLt} format={(v) => num(10 ** v, 3)} />
          <Slider label={en ? "Positive similarity $s_+$" : "Similitud del positivo $s_+$"} value={sp} min={0.2} max={0.98} step={0.01} onChange={setSp} format={(v) => num(v, 2)} />
          {mode === 'model' ? (
            <Slider label={en ? "Sphere dimension $d$" : "Dimensión $d$ de la esfera"} value={ld} min={Math.log10(3)} max={Math.log10(512)} step={0.01} onChange={setLd} format={(v) => `${Math.round(10 ** v)}`} />
          ) : (
            <Segmented<string>
              label={en ? "SimCLR trained at $\\tau$ =" : "SimCLR entrenado con $\\tau$ ="}
              value={String(mi)}
              onChange={(v) => setMi(Number(v))}
              options={HIST_TAUS.map((t, i) => ({ value: String(i), label: String(t) }))}
            />
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Positive weight $w_+$" : "Peso del positivo $w_+$"} value={num(pPos, 3)} emphasis />
          <Readout label={en ? "Moment-equivalent count (approx.) out of 1022" : "Equivalente por momentos (aprox.) de 1022"} value={num(nEff, 1)} emphasis />
          <Readout label={en ? "Mass on the 10 hardest negatives" : "Masa en los 10 negativos más difíciles"} value={pct(topShare, 1)} />
          <Readout label={en ? "Weighted mean similarity" : "Similitud media bajo los pesos"} value={minus(num(meanS, 3))} />
          {mode === 'measured' && <Readout label={en ? "Mass on false negatives (versus their fraction)" : "Masa en falsos negativos (frente a su fracción)"} value={(en ? `${pct(falseShare, 1)} (of ${pct(falseCount, 1)})` : `${pct(falseShare, 1)} (de ${pct(falseCount, 1)})`)} emphasis color="var(--viz-8)" />}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        {panel((en ? "Where the 1022 negatives are: % of negatives per unit of similarity" : 'Dónde están los 1022 negativos: % de negativos por unidad de similitud'), countCurves, maxTop, false, false)}
        {panel((en ? "Where repulsion acts: % of weight mass $w_j$ per unit of similarity" : 'Dónde cae la fuerza de repulsión: % de la masa de pesos $w_j$ por unidad de similitud'), massCurves, maxBot, true, true)}
        <div style={{ ...panelTitle, textAlign: 'center' }}>{en ? 'cosine similarity to the anchor' : 'similitud coseno con el ancla'}</div>
        <Legend
          items={[
            ...dist.groups.map((g) => ({ label: en ? ({ negativos: 'negatives', 'otra clase': 'different class', 'misma clase (falsos negativos)': 'same class (false negatives)' } as Record<string, string>)[g.name] : g.name, color: g.color, kind: 'line' as const })),
            { label: (en ? "positive similarity" : 'similitud del positivo'), color: 'var(--viz-5)', kind: 'line' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
