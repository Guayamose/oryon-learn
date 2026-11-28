import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, usePlot, HeatmapImage, Slider, Toggle, Segmented, Readout, Legend, Callout, RichText, num, useNarrow, useThemeTokens } from '@/widgets/kit';
import { ChartFrame, useChart, niceTicks, ValueList } from './chart';
import { circles, kernelPca, thresholdAccuracy, type Pt } from './lib';

/*
  Interactivo 5 de m12-l15: kernel PCA sobre dos anillos.
  Modelo explícito: 160 puntos, 80 por anillo (radios 1 y 0.35, ruido radial normal de desviación 0.04, ángulos con jitter,
  rng(5)). Núcleo gaussiano k(x, y) = exp(-gamma |x - y|^2), matriz de núcleo centrada K~ = J K J (o sin centrar),
  autovectores v_j y puntuaciones v_j sqrt(lambda_j). La «precisión» es la del mejor umbral sobre una sola componente.
  Un punto nuevo (el asa) se proyecta con la fórmula de la lección, con el núcleo del punto nuevo centrado con las medias del entrenamiento.
*/

const DATA = circles(80, 0.35, 0.04, 5);
const NC = 4;

function Dots({ pts, y }: { pts: Pt[]; y: number[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => (
        <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3.2} fill={y[i] ? 'var(--viz-2)' : 'var(--viz-1)'} stroke="var(--viz-surface)" strokeWidth={0.8} />
      ))}
    </g>
  );
}

function parseRgb(c: string): [number, number, number] {
  try {
    const cv = document.createElement('canvas');
    cv.width = 1;
    cv.height = 1;
    const g = cv.getContext('2d');
    if (!g) return [128, 128, 128];
    g.fillStyle = c;
    g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
  } catch {
    return [128, 128, 128];
  }
}

export default function KernelPcaCircles({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lg, setLg] = useState(0.5);
  const [center, setCenter] = useState(true);
  const [ca, setCa] = useState(1);
  const [cb, setCb] = useState(2);
  const [xn, setXn] = useState<[number, number]>([0.62, 0.3]);
  const narrow = useNarrow();
  const tok = useThemeTokens();
  const gamma = 10 ** lg;

  const fit = useMemo(() => kernelPca(DATA.pts, gamma, center, NC), [gamma, center]);
  const acc = useMemo(() => fit.scores.map((z) => thresholdAccuracy(z, DATA.y)), [fit]);
  const proj = fit.project(xn);

  const A = ca - 1;
  const Bc = cb - 1;
  const za = fit.scores[A];
  const zb = fit.scores[Bc];
  const maxHeat = useMemo(() => Math.max(1e-9, ...Array.from(za, Math.abs)), [za]);
  const cols = useMemo(() => [parseRgb(tok.divNeg), parseRgb(tok.divMid), parseRgb(tok.divPos)], [tok]);
  const f = useMemo(() => (x: number, y: number) => fit.project([x, y])[A] / maxHeat, [fit, A, maxHeat]);
  const colorFn = useMemo(
    () => (v: number) => {
      const t = Math.max(-1, Math.min(1, v));
      const [lo, hi] = t < 0 ? [cols[1], cols[0]] : [cols[1], cols[2]];
      const u = Math.abs(t);
      return `rgb(${Math.round(lo[0] + (hi[0] - lo[0]) * u)},${Math.round(lo[1] + (hi[1] - lo[1]) * u)},${Math.round(lo[2] + (hi[2] - lo[2]) * u)})`;
    },
    [cols],
  );

  const xr = [Math.min(...za, proj[A]), Math.max(...za, proj[A])];
  const yr = [Math.min(...zb, proj[Bc]), Math.max(...zb, proj[Bc])];
  const padx = (xr[1] - xr[0]) * 0.1 + 1e-6;
  const pady = (yr[1] - yr[0]) * 0.1 + 1e-6;
  const cS = useChart([xr[0] - padx, xr[1] + padx], [yr[0] - pady, yr[1] + pady], narrow ? 250 : 300, { l: 44, r: 10, t: 10, b: 28 });

  const best = acc.indexOf(Math.max(...acc));
  const sep = acc[0] > 0.99;
  const msg = !center
    ? (en ? 'Without centering, the first eigenvalue of $\\mat{K}$ mostly captures the kernel mean in feature space: it is no longer a variance and components are not zero mean.' : 'Sin centrar, el primer autovalor de $\\mat{K}$ recoge sobre todo la media del núcleo en el espacio de características: ya no es una varianza y las componentes no tienen media cero.')
    : sep
      ? (en ? 'The first component separates rings with one threshold: in feature space, distance to the center becomes a maximum-variance direction.' : 'La primera componente separa los anillos con un solo umbral: en el espacio de características, la distancia al centro se ha vuelto una dirección de máxima varianza.')
      : acc[best] > 0.99
        ? (en ? `The rings do not separate in the first two components (those seen by linear PCA), but do in component ${best + 1}: the radial direction exists, with less variance.` : `Los anillos no se separan en las dos primeras componentes (las que ve un PCA lineal), pero sí en la componente ${best + 1}: la dirección radial existe, con menos varianza.`)
        : (en ? 'For this $\\gamma$, none of the first four components separates the rings with one threshold: the kernel is too wide (nearly linear) or too narrow (nearly diagonal).' : 'Con este $\\gamma$ ninguna de las cuatro primeras componentes separa los anillos con un umbral: el núcleo es demasiado ancho (casi lineal) o demasiado estrecho (casi diagonal).');

  return (
    <Widget
      onReset={() => {
        setLg(0.5);
        setCenter(true);
        setCa(1);
        setCb(2);
        setXn([0.62, 0.3]);
      }}
      hint={en ? "Adjust $\\gamma$ and watch which component separates the rings. Drag the black point: its projection (ring) uses the out-of-sample formula." : "Desliza $\\gamma$ y mira en qué componente aparece la separación. Arrastra el punto negro: su proyección (aro) se calcula con la fórmula de puntos nuevos."}
      controls={
        <>
          <Slider label={en ? "Inverse width $\\gamma$ of Gaussian kernel" : "Anchura inversa $\\gamma$ del núcleo gaussiano"} value={lg} min={-1.5} max={1.7} step={0.02} onChange={setLg} format={(v) => num(10 ** v, 2)} color="var(--viz-1)" />
          <Toggle label={en ? "Center the kernel matrix" : "Centrar la matriz de núcleo"} checked={center} onChange={setCenter} />
          <Segmented label={en ? "Horizontal component (and background color)" : "Componente horizontal (y color de fondo)"} value={String(ca)} onChange={(v: string) => setCa(Number(v))} options={[1, 2, 3, 4].map((j) => ({ value: String(j), label: String(j) }))} />
          <Segmented label={en ? "Vertical component" : "Componente vertical"} value={String(cb)} onChange={(v: string) => setCb(Number(v))} options={[1, 2, 3, 4].map((j) => ({ value: String(j), label: String(j) }))} />
        </>
      }
      readouts={
        <>
          <ValueList
            label={<RichText text={center ? (en ? 'Eigenvalues $\\mu_1, \\dots, \\mu_4$ of $\\tilde{\\mat{K}} = \\mat{J}\\mat{K}\\mat{J}$' : 'Autovalores $\\mu_1, \\dots, \\mu_4$ de $\\tilde{\\mat{K}} = \\mat{J}\\mat{K}\\mat{J}$') : (en ? 'Eigenvalues $\\mu_1, \\dots, \\mu_4$ of $\\mat{K}$ (uncentered)' : 'Autovalores $\\mu_1, \\dots, \\mu_4$ de $\\mat{K}$ (sin centrar)')} />}
            values={fit.values.map((v, j) => ({ text: `${j + 1}: ${num(v, 2)}` }))}
          />
          <ValueList
            label={en ? "Best-threshold accuracy by component (green means separating)" : "Precisión del mejor umbral, componente por componente (en verde, las que separan)"}
            values={acc.map((v, j) => ({ text: `${j + 1}: ${num(v, 2)}`, color: v > 0.99 ? 'var(--viz-6)' : undefined, strong: v > 0.99 }))}
          />
          <Readout label={en ? "Projection of the new point $(z_a, z_b)$" : "Proyección del punto nuevo $(z_a, z_b)$"} value={`(${num(proj[A], 2)}, ${num(proj[Bc], 2)})`} />
          <Callout tone={sep ? 'good' : !center ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panel}>
            <RichText text={en ? `Data in $\\R^2$; background colors component ${ca} at each point in the plane` : `Datos en $\\R^2$; el fondo colorea la componente ${ca} en cada punto del plano`} />
          </div>
          <Plot x={[-1.45, 1.45]} y={[-1.45, 1.45]} height={narrow ? 250 : 300} grid={false} axes={false} ticks={false} ariaLabel={en ? "Two concentric rings and the selected component map" : "Dos anillos concéntricos y el mapa de la componente elegida"}>
            <HeatmapImage f={f} color={colorFn} resolution={80} opacity={0.62} />
            <Dots pts={DATA.pts} y={DATA.y} />
            <Draggable value={xn} onChange={(v) => setXn([Math.max(-1.4, Math.min(1.4, v[0])), Math.max(-1.4, Math.min(1.4, v[1]))])} color="var(--ink)" r={7} name={en ? "New point" : "Punto nuevo"} />
          </Plot>
          <Legend
            items={[
              { label: (en ? 'outer ring' : 'anillo exterior'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? 'inner ring' : 'anillo interior'), color: 'var(--viz-2)', kind: 'dot' },
              { label: (en ? 'new point' : 'punto nuevo'), color: 'var(--ink)', kind: 'dot' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panel}>{`Puntuaciones: componente ${ca} (horizontal) frente a componente ${cb} (vertical)`}</div>
          <ChartFrame c={cS} xTicks={niceTicks(cS.xd[0], cS.xd[1], 5)} yTicks={niceTicks(cS.yd[0], cS.yd[1], 4)} xLabel={`${en ? "component" : "componente"} ${ca}`} yLabel={`${en ? "component" : "componente"} ${cb}`} ariaLabel={en ? "Kernel PCA scores" : "Puntuaciones de kernel PCA"}>
            {DATA.y.map((c, i) => (
              <circle key={i} cx={cS.sx(za[i])} cy={cS.sy(zb[i])} r={3.2} fill={c ? 'var(--viz-2)' : 'var(--viz-1)'} stroke="var(--viz-surface)" strokeWidth={0.8} />
            ))}
            <circle cx={cS.sx(proj[A])} cy={cS.sy(proj[Bc])} r={7} fill="none" stroke="var(--ink)" strokeWidth={2.4} />
            <circle cx={cS.sx(proj[A])} cy={cS.sy(proj[Bc])} r={2.2} fill="var(--ink)" />
          </ChartFrame>
        </div>
      </div>
    </Widget>
  );
}

const panel = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.1rem 0 0.25rem 0.25rem', lineHeight: 1.35 } as const;

