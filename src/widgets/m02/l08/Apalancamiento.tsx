import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  FunctionGraph,
  Polygon,
  Segment,
  PointMark,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  ROLE,
  fmt,
  type Vec2,
} from '@/widgets/kit';
import { lstsq, hatRow, type Mat } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Apalancamiento y matriz sombrero.
  Pregunta: ¿cuánto decide cada observación su propio valor ajustado?
  Ajuste polinómico de grado k a nueve puntos arrastrables. Debajo, con la misma escala horizontal, las barras
  muestran la diagonal de H = A(AᵀA)⁻¹Aᵀ (los apalancamientos h_jj, que suman n = k + 1) o la fila i de H,
  los pesos con los que ŷ_i promedia todas las y_j. Un punto alejado en t tiene apalancamiento cercano a 1:
  el ajuste pasa casi por él y quitarlo cambia mucho la curva.
*/

const PTS0: Vec2[] = [
  [0.4, 1.21],
  [0.9, 1.27],
  [1.3, 1.85],
  [1.8, 2.23],
  [2.2, 2.11],
  [2.7, 2.51],
  [3.1, 2.47],
  [3.6, 2.79],
  [6.6, 1.9],
];
const XD: [number, number] = [-0.25, 7.25];
const C0 = 3.6; // centro y escala del cambio de variable s = (t − C0)/C0 (mejora el condicionamiento)
const K0 = 1;
const SEL0 = 8;
const BAR_W = 0.17;

type Mode = 'lev' | 'row';

function design(ts: number[], k: number): Mat {
  return ts.map((t) => {
    const s = (t - C0) / C0;
    return Array.from({ length: k + 1 }, (_, j) => s ** j);
  });
}
const evalPoly = (c: number[], t: number) => {
  const s = (t - C0) / C0;
  let v = 0;
  for (let j = c.length - 1; j >= 0; j--) v = v * s + c[j];
  return v;
};

export default function Apalancamiento({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [pts, setPts] = useState<Vec2[]>(PTS0);
  const [k, setK] = useState(K0);
  const [sel, setSel] = useState(SEL0);
  const [mode, setMode] = useState<Mode>('lev');
  const [showLoo, setShowLoo] = useState(true);

  const n = pts.length;
  const p = k + 1;
  const fit = useMemo(() => lstsq(design(pts.map((q) => q[0]), k), pts.map((q) => q[1])), [pts, k]);
  const ok = fit.x !== null;
  const loo = useMemo(() => {
    const rest = pts.filter((_, j) => j !== sel);
    if (rest.length < p) return null;
    return lstsq(design(rest.map((q) => q[0]), k), rest.map((q) => q[1]));
  }, [pts, k, sel, p]);
  const row = useMemo(() => hatRow(fit.Q, sel), [fit, sel]);
  const h = fit.h;
  const trH = h.reduce((s, v) => s + v, 0);
  const thr = (2 * p) / n;
  const hi = h[sel];
  const ei = fit.e[sel];
  const yhat = fit.p[sel];
  const yLoo = loo?.x ? evalPoly(loo.x, pts[sel][0]) : NaN;
  const rowSum = row.reduce((s, v) => s + v, 0);

  const curve = useMemo(() => (ok ? (t: number) => evalPoly(fit.x as number[], t) : null), [fit, ok]);
  const curveLoo = useMemo(() => (loo?.x ? (t: number) => evalPoly(loo.x as number[], t) : null), [loo]);

  const bars = mode === 'lev' ? h : row;
  const yBars: [number, number] = mode === 'lev' ? [-0.08, 1.08] : [Math.min(-0.12, Math.min(...row) - 0.08), 1.08];

  const reset = () => {
    setPts(PTS0);
    setK(K0);
    setSel(SEL0);
    setMode('lev');
    setShowLoo(true);
  };

  let status = null;
  if (!ok)
    status = (
      <Callout tone="warn">
        <RichText text={english ? 'There are fewer distinct $t$ values than coefficients: the columns of $\\mat{A}$ are dependent and the fit is not unique.' : 'Hay menos valores distintos de $t$ que coeficientes: las columnas de $\\mat{A}$ son dependientes y el ajuste no es único.'} />
      </Callout>
    );
  else if (hi > 0.97)
    status = (
      <Callout tone="warn">
        <RichText text={english ? `$h_{${sel + 1}${sel + 1}} \\approx 1$: the fit passes almost through point ${sel + 1}, whatever its $y$. Its residual conveys no information.` : `$h_{${sel + 1}${sel + 1}} \\approx 1$: el ajuste pasa prácticamente por el punto ${sel + 1}, sea cual sea su $y$. Su residuo no informa de nada.`} />
      </Callout>
    );
  else if (hi > thr)
    status = (
      <Callout tone="warn">
        <RichText text={english ? `High-leverage point: $h_{${sel + 1}${sel + 1}} = ${fmt(hi, 2)} > 2n/m = ${fmt(thr, 2)}$. Raising its $y$ by one raises its fitted value by $${fmt(hi, 2)}$.` : `Punto de alto apalancamiento: $h_{${sel + 1}${sel + 1}} = ${fmt(hi, 2)} > 2n/m = ${fmt(thr, 2)}$. Si subes su $y$ una unidad, su valor ajustado sube $${fmt(hi, 2)}$.`} />
      </Callout>
    );
  else
    status = (
      <Callout tone="info">
        <RichText text={english ? `Raising $y_{${sel + 1}}$ by one raises $\\hat y_{${sel + 1}}$ by only $h_{${sel + 1}${sel + 1}} = ${fmt(hi, 2)}$: the other points determine the rest.` : `Si subes $y_{${sel + 1}}$ una unidad, $\\hat y_{${sel + 1}}$ sube solo $h_{${sel + 1}${sel + 1}} = ${fmt(hi, 2)}$: el resto lo deciden los demás puntos.`} />
      </Callout>
    );

  return (
    <Widget
      locale={locale}
      hint={english ? 'Click or drag a point to select it; move it far horizontally. Change degree $k$.' : 'Pulsa o arrastra un punto para seleccionarlo; llévalo lejos en horizontal. Cambia el grado $k$.'}
      onReset={reset}
      controls={
        <>
          <Slider label={english ? 'Polynomial degree $k$' : 'Grado del polinomio $k$'} value={k} min={0} max={5} step={1} onChange={setK} format={(v) => `${v}`} />
          <Slider label={english ? 'Selected point $i$' : 'Punto seleccionado $i$'} value={sel + 1} min={1} max={n} step={1} onChange={(v) => setSel(v - 1)} format={(v) => `${v}`} color={ROLE.data} />
          <Segmented
            label={english ? 'Bars' : 'Barras'}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'lev', label: 'Diagonal $h_{jj}$' },
              { value: 'row', label: english ? 'Row $i$ of $\\mat{H}$' : 'Fila $i$ de $\\mat{H}$' },
            ]}
          />
          <Toggle label={english ? 'Fit without point $i$' : 'Ajuste sin el punto $i$'} checked={showLoo} onChange={setShowLoo} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Parameters $n = k + 1$' : 'Parámetros $n = k + 1$'} value={`${p}`} />
          <Readout label="$\tr \mat{H} = \sum_j h_{jj}$" value={fmt(trH, 3)} />
          <Readout label={english ? `$h_{ii}$ of point ${sel + 1}` : `$h_{ii}$ del punto ${sel + 1}`} value={fmt(hi, 3)} emphasis color={ROLE.data} />
          <Readout label={english ? 'Threshold $2n/m$' : 'Umbral $2n/m$'} value={fmt(thr, 3)} />
          <Readout label={english ? 'Residual $e_i$' : 'Residuo $e_i$'} value={fmt(ei, 3)} color={ROLE.v} />
          {mode === 'row' && <Readout label="$\sum_j H_{ij}$" value={fmt(rowSum, 3)} />}
          {showLoo && Number.isFinite(yLoo) && <Readout label={english ? '$\\hat y_i$ with and without the point' : '$\\hat y_i$ con y sin el punto'} value={`${fmt(yhat, 2)} → ${fmt(yLoo, 2)}`} />}
          {status}
        </>
      }
    >
      <div style={{ padding: '2px 4px 8px' }}>
        <Legend
          items={[
            { label: english ? 'data' : 'datos', color: ROLE.data, kind: 'dot' },
            { label: english ? `degree-${k} fit` : `ajuste de grado ${k}`, color: ROLE.w, kind: 'line' },
            ...(showLoo ? [{ label: english ? 'fit without point $i$' : 'ajuste sin el punto $i$', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
            { label: english ? 'residuals' : 'residuos', color: ROLE.v, kind: 'line' as const },
          ]}
        />
      </div>
      <Plot x={XD} y={[-0.3, 4.7]} equal={false} height={280} xLabel="t" yLabel="y" ariaLabel={english ? 'Points and polynomial fit' : 'Puntos y ajuste polinómico'}>
        {showLoo && curveLoo && <FunctionGraph f={curveLoo} color="var(--ink-2)" width={1.75} dashed />}
        {curve && <FunctionGraph f={curve} color={ROLE.w} width={2.25} />}
        {ok && pts.map(([t, y], j) => <Segment key={`e${j}`} from={[t, fit.p[j]]} to={[t, y]} color="var(--viz-8)" width={1.5} opacity={0.8} />)}
        {showLoo && Number.isFinite(yLoo) && <PointMark at={[pts[sel][0], yLoo]} color="var(--ink-2)" r={4} hollow />}
        {pts.map((q, j) => (
          <Draggable
            key={j}
            value={q}
            onChange={(v) => setPts((cur) => cur.map((c, jj) => (jj === j ? ([Math.max(0, Math.min(7, v[0])), Math.max(-0.2, Math.min(4.5, v[1]))] as Vec2) : c)))}
            onDragStart={() => setSel(j)}
            color={ROLE.data}
            r={j === sel ? 7.5 : 5.5}
            snap={0.05}
            label={j === sel ? `${j + 1}` : undefined}
            labelOffset={[0, ok && fit.e[j] < 0 ? 19 : -17]}
            name={english ? `point ${j + 1}` : `punto ${j + 1}`}
          />
        ))}
      </Plot>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, margin: '6px 0 0 8px' }}>
        <RichText
          text={
            mode === 'lev'
              ? (english ? `Leverage $h_{jj}$ of each point, below its $t_j$${thr < 1.06 ? '; dashed: threshold $2n/m$' : ''}` : `Apalancamiento $h_{jj}$ de cada punto, bajo su $t_j$${thr < 1.06 ? '; en discontinua, el umbral $2n/m$' : ''}`)
              : (english ? `Row ${sel + 1} of $\\mat{H}$: weight $H_{${sel + 1}j}$ of each $y_j$ in $\\hat y_{${sel + 1}}$` : `Fila ${sel + 1} de $\\mat{H}$: peso $H_{${sel + 1}j}$ de cada $y_j$ en $\\hat y_{${sel + 1}}$`)
          }
        />
      </div>
      <Plot x={XD} y={yBars} equal={false} height={150} xStep={1} yStep={mode === 'lev' ? 0.5 : 0.5} ariaLabel={english ? 'Bars showing leverage or weights from the selected row of the hat matrix' : 'Barras con los apalancamientos o los pesos de la fila seleccionada de la matriz sombrero'}>
        {mode === 'lev' && thr < 1.06 && <Segment from={[XD[0], thr]} to={[XD[1], thr]} color="var(--ink-2)" width={1.25} dashed />}
        {pts.map(([t], j) => {
          const v = bars[j] ?? 0;
          const isSel = j === sel;
          // un solo color: el signo de un peso ya se lee en que la barra suba o baje desde cero
          const fill = 'var(--viz-1)';
          return (
            <Polygon
              key={`b${j}`}
              points={[
                [t - BAR_W / 2, 0],
                [t + BAR_W / 2, 0],
                [t + BAR_W / 2, v],
                [t - BAR_W / 2, v],
              ]}
              fill={fill}
              fillOpacity={isSel ? 0.95 : 0.55}
              stroke={isSel ? 'var(--ink)' : fill}
              width={isSel ? 1.5 : 1}
            />
          );
        })}
      </Plot>
    </Widget>
  );
}
