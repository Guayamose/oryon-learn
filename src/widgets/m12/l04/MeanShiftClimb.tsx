import type { Locale } from '@/lib/i18n';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend, Plot, Contours, Arrow, usePlot, Player, useStepper } from '@/widgets/kit';
import { useWidth, useNarrow, num, rng, Chart, logTicks, pathOf, panelTitle } from './lib';
import { makeBlobs, kde2, flatDensity2, shiftStep, shiftPath, climb, gradKde2, mergeModes, gridModes2, type P2, type Kern } from './core';

/*
  Interactivo 3 de m12-l04: partículas que suben a las modas.
  Pregunta: ¿qué hace mean shift con una KDE y por qué h decide cuántos clusters hay?
  Modelo explícito: 220 puntos de cinco grupos gaussianos isótropos (core.ts, semilla fija 1204; dos grupos próximos).
  La KDE es gaussiana, o de Epanechnikov si eliges la ventana plana (el núcleo cuyo mean shift es la media en una ventana).
  Cada punto sube con pasos de mean shift hasta que el paso es menor que 1e-5·h (1500 pasos como máximo; se animan los 40
  primeros) y los puntos cuyas posiciones finales distan menos de 0.25 h (0.5 h con ventana plana) se agrupan. Cerca de los h en
  que dos modas se funden la convergencia es muy lenta (más de 200 pasos con h = 0.45): por eso no se corta en un número fijo. La curva inferior cuenta los máximos locales de la KDE en una rejilla
  de 55 × 46 puntos para 28 valores de h. Las lecturas de la sonda comparan el paso de mean shift con el gradiente de la KDE
  calculado por diferencias finitas: es el teorema de la lección comprobado numéricamente.
*/

const XD: [number, number] = [-3.6, 3.6];
const YD: [number, number] = [-3, 3];
const TMAX = 60;
const SHOW = 40;
const MAX_ITER = 1500;
const HS = Array.from({ length: 28 }, (_, i) => 0.15 + (i * (1.5 - 0.15)) / 27);
const LEVELS_Q = [0.06, 0.16, 0.3, 0.46, 0.62, 0.8];
const SAMPLE = makeBlobs(rng(1204).normal);
// colores de grupo: sin el magenta (--viz-5), que es el de la flecha de la sonda
const GROUP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-8)', 'var(--viz-4)', 'var(--viz-6)'];

function Layer({
  pts,
  paths,
  labels,
  colorOf,
  modes,
  t,
  trails,
  probe,
  probePath,
  h,
  kern,
}: {
  pts: P2[];
  paths: P2[][];
  labels: number[];
  colorOf: (l: number) => string;
  modes: P2[];
  t: number;
  trails: boolean;
  probe: P2;
  probePath: P2[];
  h: number;
  kern: Kern;
}) {
  const { sx, sy } = usePlot();
  const cur = probePath[Math.min(t, TMAX)];
  const next = probePath[Math.min(t + 1, TMAX)];
  const rpx = Math.abs(sx(h) - sx(0));
  const trailFrom = Math.max(0, t - 6);
  return (
    <g>
      {trails &&
        paths.map((p, i) => {
          if (t === 0) return null;
          let d = '';
          for (let s = trailFrom; s <= t; s++) d += `${s === trailFrom ? 'M' : 'L'}${sx(p[s][0])},${sy(p[s][1])}`;
          return <path key={`t${i}`} d={d} fill="none" stroke={colorOf(labels[i])} strokeWidth={1} opacity={0.4} />;
        })}
      {pts.map((_, i) => (
        <circle key={i} cx={sx(paths[i][Math.min(t, TMAX)][0])} cy={sy(paths[i][Math.min(t, TMAX)][1])} r={2.9} fill={colorOf(labels[i])} stroke="var(--viz-surface)" strokeWidth={0.7} />
      ))}
      {modes.map((m, k) => (
        <circle key={`m${k}`} cx={sx(m[0])} cy={sy(m[1])} r={7.5} fill="none" stroke="var(--ink)" strokeWidth={1.6} opacity={t >= SHOW ? 1 : 0.45} />
      ))}
      {/* sonda: trayectoria, ventana y siguiente paso */}
      <path d={probePath.slice(0, Math.min(t, TMAX) + 1).map((p, i) => `${i ? 'L' : 'M'}${sx(p[0])},${sy(p[1])}`).join('')} fill="none" stroke="var(--ink)" strokeWidth={1.6} />
      <circle cx={sx(cur[0])} cy={sy(cur[1])} r={rpx} fill="none" stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray={kern === 'gauss' ? '4 3' : undefined} />
      {kern === 'gauss' && <circle cx={sx(cur[0])} cy={sy(cur[1])} r={2 * rpx} fill="none" stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="1 4" />}
      <Arrow from={cur} to={next} color="var(--viz-5)" width={3} headSize={9} />
      <circle cx={sx(cur[0])} cy={sy(cur[1])} r={5.5} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={2} />
      <circle cx={sx(probe[0])} cy={sy(probe[1])} r={3} fill="none" stroke="var(--ink)" strokeWidth={1.2} />
    </g>
  );
}

export default function MeanShiftClimb({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);
  const [hLive, setH] = useState(0.5);
  const h = useDeferredValue(hLive);
  const [kern, setKern] = useState<Kern>('gauss');
  const [trails, setTrails] = useState(true);
  const [probe, setProbe] = useState<P2>([-1.4, 0.25]);
  const stepper = useStepper(SHOW + 1, { interval: 260 });
  const t = stepper.step;
  const pts = SAMPLE.pts;

  const run = useMemo(() => {
    const climbs = pts.map((p) => climb(pts, p[0], p[1], h, kern, TMAX, MAX_ITER, 1e-5 * h));
    const paths = climbs.map((c) => c.path);
    const maxIters = Math.max(...climbs.map((c) => c.iters));
    const m = mergeModes(climbs.map((c) => c.final), kern === 'flat' ? 0.5 * h : 0.25 * h);
    // orden de los colores: clusters grandes primero
    const order = m.sizes.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    const colorIdx = new Map(order.map((k, i) => [k, i]));
    return { paths, maxIters, ...m, colorIdx };
  }, [pts, h, kern]);

  const colorOf = useCallback((l: number) => {
    const i = run.colorIdx.get(l) ?? 99;
    return i < GROUP_COLORS.length ? GROUP_COLORS[i] : 'var(--ink-3)';
  }, [run]);

  const dens = useCallback((x: number, y: number) => kde2(pts, x, y, h, kern), [pts, h, kern]);
  const fmax = useMemo(() => Math.max(...pts.map((p) => kde2(pts, p[0], p[1], h, kern))), [pts, h, kern]);
  const levels = useMemo(() => LEVELS_Q.map((q) => q * fmax), [fmax]);

  const modeCurve = useMemo(() => HS.map((hh) => gridModes2(pts, hh, kern, XD[0], XD[1], YD[0], YD[1], 55, 46)), [pts, kern]);
  const modesNow = useMemo(() => gridModes2(pts, h, kern, XD[0], XD[1], YD[0], YD[1], 55, 46), [pts, h, kern]);

  const probePath = useMemo(() => shiftPath(pts, probe[0], probe[1], h, kern, TMAX), [pts, probe, h, kern]);
  const cur = probePath[Math.min(t, TMAX)];
  const nxt = shiftStep(pts, cur[0], cur[1], h, kern);
  const stepLen = Math.hypot(nxt[0] - cur[0], nxt[1] - cur[1]);
  const fHat = kde2(pts, cur[0], cur[1], h, kern);
  const g = gradKde2(pts, cur[0], cur[1], h, kern);
  const gn = Math.hypot(g[0], g[1]);
  const fG = flatDensity2(pts, cur[0], cur[1], h);
  const theory = kern === 'gauss' ? (h * h * gn) / Math.max(fHat, 1e-300) : fG > 0 ? ((h * h) / 4) * gn / fG : NaN;
  const meanStep = run.paths.reduce((a, p) => a + Math.hypot(p[Math.min(t + 1, TMAX)][0] - p[Math.min(t, TMAX)][0], p[Math.min(t + 1, TMAX)][1] - p[Math.min(t, TMAX)][1]), 0) / pts.length;

  const reset = () => {
    setH(0.5);
    setKern('gauss');
    setTrails(true);
    setProbe([-1.4, 0.25]);
    stepper.reset();
  };

  const nClusters = run.modes.length;
  const slow = kern === 'gauss' && run.maxIters > 150 ? (en ? ` The slowest particle took ${run.maxIters} steps. Near a bandwidth where two modes merge, convergence is linear with a ratio very close to one.` : ` La partícula más lenta ha necesitado ${run.maxIters} pasos: cerca de un h en el que dos modas se funden, la convergencia es lineal con razón casi 1.`) : '';
  const msg =
    kern === 'gauss'
      ? (en ? `At h = ${num(h, 2)}, mean shift finds ${nClusters} ${nClusters === 1 ? "cluster" : "clusters"}. The data were generated with 5. ${nClusters > 5 ? "The window is narrower than the clusters, so spurious modes appear within them." : nClusters === 5 ? "All 5 clusters appear at this scale." : nClusters === 4 ? "The two nearby clusters at the top left form one peak." : "The window spans several clusters at once."}${slow} Vary h and look at the curve below.` : `Con h = ${num(h, 2)} mean shift encuentra ${nClusters} ${nClusters === 1 ? 'grupo' : 'grupos'}; los datos se generaron con 5. ${nClusters > 5 ? 'La ventana es más pequeña que los grupos: aparecen modas espurias dentro de ellos.' : nClusters === 5 ? 'Es la escala de los grupos: aparecen los 5.' : nClusters === 4 ? 'Los dos grupos próximos de arriba a la izquierda ya son una sola colina.' : 'La ventana abarca varios grupos a la vez.'}${slow} Mueve h y mira la curva de abajo.`)
      : (en ? `With the flat window at h = ${num(h, 2)}, there are ${nClusters} ${nClusters === 1 ? "cluster" : "clusters"}. With few points in the window, the Epanechnikov KDE has many small modes. It needs a substantially larger bandwidth than the Gaussian kernel to stabilize.` : `Con la ventana plana y h = ${num(h, 2)} hay ${nClusters} ${nClusters === 1 ? 'grupo' : 'grupos'}. Con pocos puntos en la ventana, la KDE de Epanechnikov tiene muchas modas pequeñas: hace falta una h bastante mayor que con el núcleo gaussiano para que se estabilice.`);

  const H2 = narrow ? 130 : 150;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Click the map to place the probe, the large point surrounded by its window. The magenta arrow shows the next mean-shift step toward higher density." : "Pulsa sobre el mapa para colocar la sonda (el punto grande rodeado por su ventana). La flecha magenta es el siguiente paso de mean shift: apunta hacia donde sube la densidad."}
      controls={
        <>
          <Slider label={en ? "Bandwidth $h$" : "Ancho de banda $h$"} value={hLive} min={0.15} max={1.5} step={0.01} onChange={setH} format={(v) => num(v, 2)} color="var(--viz-1)" />
          <Segmented<Kern>
            label={en ? "Kernel" : "Núcleo"}
            value={kern}
            onChange={setKern}
            options={[
              { value: 'gauss', label: (en ? "Gaussian" : 'Gaussiano') },
              { value: 'flat', label: (en ? "Flat window" : 'Ventana plana') },
            ]}
          />
          <Toggle label={en ? "Show trajectories" : "Mostrar las estelas"} checked={trails} onChange={setTrails} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean-shift clusters" : "Grupos de mean shift"} value={String(nClusters)} emphasis />
          <Readout label={en ? "KDE modes (grid)" : "Modas de la KDE (rejilla)"} value={String(modesNow)} />
          <Readout label={en ? "Steps to converge (slowest particle)" : "Pasos hasta converger (la partícula más lenta)"} value={String(run.maxIters)} />
          <Readout label={en ? "Mean displacement at this step" : "Desplazamiento medio en este paso"} value={num(meanStep, 4)} />
          <Readout label={en ? "Probe: mean-shift step ‖m(x) − x‖" : "Sonda: paso de mean shift ‖m(x) − x‖"} value={num(stepLen, 5)} color="var(--viz-5)" />
          <Readout label={kern === 'gauss' ? (en ? "Probe: h²·‖∇f̂‖ / f̂" : 'Sonda: h²·‖∇f̂‖ / f̂') : (en ? "Probe: h²/(d+2) · ‖∇f̂_E‖ / f̂_G" : 'Sonda: h²/(d+2) · ‖∇f̂_E‖ / f̂_G')} value={Number.isFinite(theory) ? num(theory, 5) : (en ? "n/a" : 'n.d.')} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.45rem', minWidth: 0 }}>
        <div style={{ borderRadius: 6, overflow: 'hidden', background: 'var(--viz-surface)', border: '1px solid var(--viz-grid)' }}>
          <Plot x={XD} y={YD} axes={false} grid={false} ticks={false} margin={{ top: 2, right: 2, bottom: 2, left: 2 }} onClick={(p) => setProbe([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100])} ariaLabel={en ? "Density map with mean-shift particles" : "Mapa de densidad con partículas de mean shift"}>
            <Contours
              f={dens}
              levels={levels}
              color="var(--ink-3)"
              width={0.6}
              resolution={narrow ? 70 : 100}
              fillRamp={(_, i) => `color-mix(in srgb, var(--ink-3) ${9 + i * 2.5}%, transparent)`}
            />
            <Layer pts={pts} paths={run.paths} labels={run.labels} colorOf={colorOf} modes={run.modes} t={t} trails={trails} probe={probe} probePath={probePath} h={h} kern={kern} />
          </Plot>
        </div>
        <Player locale={locale} stepper={stepper} label={(s) => (en ? `step ${s} of ${SHOW}` : `paso ${s} de ${SHOW}`)} />
        <div style={panelTitle}>{en ? 'Local KDE maxima on the grid versus h. The vertical line marks the current h.' : 'Máximos locales de la KDE (rejilla) frente a h: la raya vertical es el h actual'}</div>
        <Chart
          width={w}
          height={H2}
          x={{ domain: [HS[0], HS[HS.length - 1]], label: (en ? "bandwidth h" : 'ancho de banda h') }}
          y={{ domain: [1, 100], log: true, ticks: logTicks(1, 100, [1, 3]), label: (en ? "modes" : 'modas') }}
          ariaLabel={en ? "Number of modes versus bandwidth" : "Número de modas frente al ancho de banda"}
        >
          {(c) => (
            <g>
              <path d={pathOf(HS, modeCurve.map((v) => Math.max(1, v)), c)} fill="none" stroke="var(--ink)" strokeWidth={2} />
              <line x1={c.sx(h)} x2={c.sx(h)} y1={c.y0} y2={c.y1} stroke="var(--viz-1)" strokeWidth={1.6} />
              <circle cx={c.sx(h)} cy={c.sy(Math.max(1, modesNow))} r={5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            </g>
          )}
        </Chart>
      </div>
      <Legend
        items={[
          { label: (en ? "particle (color shows destination cluster)" : 'partícula (color = grupo al que llega)'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "mode found" : 'moda encontrada'), color: 'var(--ink)', kind: 'dot' },
          { label: (en ? "next probe step" : 'siguiente paso de la sonda'), color: 'var(--viz-5)', kind: 'arrow' },
          { label: kern === 'gauss' ? (en ? "probe window (h and 2h)" : 'ventana de la sonda (h y 2h)') : (en ? "probe window (radius h)" : 'ventana de la sonda (radio h)'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
