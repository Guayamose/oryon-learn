import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, fitScales, panelTitle, GROUP_COLORS, ramp, TXT } from './lib';
import { decodeEmb } from './umapMath';
import { GRID } from './gridData';

/*
  Interactivo «n_neighbors y min_dist» de m12-l18.
  Pregunta: ¿qué cambia cada parámetro de UMAP, la estructura local o la global?
  Datos: 60 incrustaciones precalculadas con umap-learn 0.5.12 (gridData.ts, donde está el procedimiento exacto): tres
  conjuntos de 400 puntos (Swiss roll, cinco nubes gaussianas de densidades distintas, dígitos) por 5 valores de
  n_neighbors y 4 de min_dist, con inicialización espectral y random_state = 0. Lecturas precalculadas: vecinos conservados
  (10), correlación de Spearman de las distancias (en el Swiss roll, frente a las coordenadas desenrolladas), componentes
  del grafo y, en las nubes, el cociente de tamaños entre la nube 1 (densa) y la 2 (dispersa).
*/

const NN = [3, 5, 15, 50, 150];
const MD = [0, 0.1, 0.5, 0.99];
type DS = 'roll' | 'groups' | 'digits';
const DS_OPTS: { value: DS; label: string }[] = [
  { value: 'roll', label: 'Swiss roll' },
  { value: 'groups', label: 'Nubes' },
  { value: 'digits', label: 'Dígitos' },
];
const key = (nn: number, md: number) => `spectral|${nn}|${md}`;

/** Vista oblicua fija de un punto 3D. */
function oblique(p: number[], az: number, el: number): [number, number] {
  const [x, y, z] = p;
  const xr = Math.cos(az) * x + Math.sin(az) * y;
  const yr = -Math.sin(az) * x + Math.cos(az) * y;
  return [xr, Math.cos(el) * z - Math.sin(el) * yr];
}

const NOTES: Record<DS, string> = {
  roll: 'Con $k = 3$ el grafo se rompe en decenas de trozos y la incrustación también. Entre 5 y 15 vecinos UMAP desenrolla la lámina (correlación alta con las coordenadas desenrolladas). Con 50 o más, el grafo une capas vecinas del rollo por atajos y la estructura global se pierde: más vecinos no es «más global» si el muestreo es escaso.',
  groups: 'La nube 1 tiene un radio 0.3 veces el de la nube 2, pero en la incrustación ese cociente sale entre 0.46 y 0.91 en cuanto $k \\ge 5$: en este ejemplo las escalas se acercan; la normalización por $\\sigma_i$ puede contribuir sin garantizar igualar densidades. En este ejemplo min_dist cambia cuánto se aprietan las nubes por dentro; otras disposiciones también pueden cambiar.',
  digits: 'En 64 dimensiones no hay coordenadas verdaderas: mira el compromiso. Los vecinos conservados son máximos hacia $k = 15$ y la correlación global sube con $k$. Con min_dist = 0.99 las clases se ensanchan y se tocan, aunque el grafo de alta dimensión es exactamente el mismo que con min_dist = 0.',
};

export default function UmapParameters({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const notesEn: Record<DS, string> = { roll: 'At k = 3 the graph and embedding split into dozens of pieces. With 5–15 neighbors UMAP unrolls the sheet (high correlation with unrolled coordinates). At 50 or more, shortcuts connect roll layers and global structure is lost: more neighbors do not mean more global structure under sparse sampling.', groups: 'Cloud 1 has radius 0.3 times that of cloud 2, but the embedding ratio is 0.46–0.91 for k ≥ 5: in this example the scales become closer; normalization using σᵢ can contribute without guaranteeing equal densities. In this example min_dist changes how tightly the clouds pack; other arrangements can also change.', digits: 'There are no true coordinates in 64 dimensions: compare the tradeoff. Preserved neighbors peak near k = 15 and global correlation rises with k. At min_dist = 0.99 classes widen and touch, although the high-dimensional graph is exactly the same as at min_dist = 0.' };
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [ds, setDs] = useState<DS>('roll');
  const [ni, setNi] = useState(2);
  const [mi, setMi] = useState(1);
  const set = GRID[ds];
  const e = set.emb[key(NN[ni], MD[mi])];
  const Y = useMemo(() => decodeEmb(e.s, e.bb), [e]);

  const W = Math.max(260, w);
  const showData = ds !== 'digits';
  const twoCols = showData && !narrow;
  const pw = twoCols ? Math.floor((W - 10) * 0.4) : W;
  const ew = twoCols ? W - pw - 10 : W;
  const eh = narrow ? 270 : 320;

  const cmin = Math.min(...set.color);
  const cmax = Math.max(...set.color);
  const fill = (i: number) => (ds === 'roll' ? ramp((set.color[i] - cmin) / (cmax - cmin || 1)) : GROUP_COLORS[set.color[i] % GROUP_COLORS.length]);

  // el rollo de make_swiss_roll es (t cos t, altura, t sin t): se mira casi a lo largo de la altura
  const view = useMemo(
    () => (set.X ? set.X.map((p) => (ds === 'roll' ? ([p[0] + 0.2 * (p[1] - 10.5), p[2] + 0.14 * (p[1] - 10.5)] as [number, number]) : oblique(p, 0.7, 0.5))) : null),
    [set, ds],
  );

  const scatter = (P: [number, number][], ww: number, hh: number, label: string) => {
    const { sx, sy } = fitScales(P, ww, hh, 10);
    return (
      <svg viewBox={`0 0 ${ww} ${hh}`} width={ww} height={hh} role="img" aria-label={label} style={{ display: 'block', maxWidth: '100%' }}>
        <rect x={0.5} y={0.5} width={ww - 1} height={hh - 1} fill="none" stroke="var(--viz-grid)" />
        {P.map((p, i) => (
          <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={narrow ? 2.2 : 2.6} fill={fill(i)} opacity={0.85} />
        ))}
      </svg>
    );
  };

  // mapas de lecturas 5 x 4: filas min_dist, columnas n_neighbors
  const heat = (metric: 'knn' | 'rs', title: string) => {
    const vals = NN.flatMap((nn) => MD.map((md) => set.emb[key(nn, md)][metric]));
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const cw = narrow ? 30 : 38;
    const chh = 20;
    const left = 40;
    const top = 16;
    const ww = left + NN.length * cw + 2;
    const hh = top + MD.length * chh + 4;
    return (
      <div style={{ minWidth: 0 }}>
        <div style={{ ...panelTitle, fontSize: '0.74rem' }}>{title}</div>
        <svg viewBox={`0 0 ${ww} ${hh}`} width={ww} height={hh} role="img" aria-label={title} style={{ display: 'block', maxWidth: '100%' }}>
          {NN.map((nn, a) => (
            <text key={nn} x={left + a * cw + cw / 2} y={11} textAnchor="middle" style={{ ...TXT, fontSize: 10 }}>
              {nn}
            </text>
          ))}
          {MD.map((md, b) => (
            <text key={md} x={left - 4} y={top + b * chh + 14} textAnchor="end" style={{ ...TXT, fontSize: 10 }}>
              {md}
            </text>
          ))}
          {NN.map((nn, a) =>
            MD.map((md, b) => {
              const v = set.emb[key(nn, md)][metric];
              const u = (v - lo) / (hi - lo || 1);
              const cur = a === ni && b === mi;
              return (
                <g key={`${a}-${b}`} style={{ cursor: 'pointer' }} onClick={() => (setNi(a), setMi(b))}>
                  <rect x={left + a * cw + 1} y={top + b * chh + 1} width={cw - 2} height={chh - 2} fill={`color-mix(in oklab, var(--viz-1) ${Math.round(15 + 70 * u)}%, var(--viz-surface))`} stroke={cur ? 'var(--accent)' : 'none'} strokeWidth={2} />
                  <text x={left + a * cw + cw / 2} y={top + b * chh + 14} textAnchor="middle" style={{ ...TXT, fontSize: 9.5, fill: u > 0.6 ? 'var(--viz-surface)' : 'var(--viz-text)' }}>
                    {num(v, 2)}
                  </text>
                </g>
              );
            }),
          )}
        </svg>
      </div>
    );
  };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setDs('roll');
        setNi(2);
        setMi(1);
      }}
      hint={en ? "Change one parameter at a time. Tables summarize 20 combinations: click a cell to view it." : "Mueve un parámetro cada vez. Las tablas resumen las 20 combinaciones: pulsa una casilla para verla."}
      controls={
        <>
          <Segmented label={en ? "Data" : "Datos"} value={ds} options={en ? DS_OPTS.map((o) => ({ ...o, label: o.value === 'groups' ? 'Clouds' : o.value === 'digits' ? 'Digits' : o.label })) : DS_OPTS} onChange={setDs} />
          <Slider label="n_neighbors" value={ni} min={0} max={NN.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={(v) => String(NN[Math.round(v)])} />
          <Slider label="min_dist" value={mi} min={0} max={MD.length - 1} step={1} onChange={(v) => setMi(Math.round(v))} format={(v) => String(MD[Math.round(v)])} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Neighbors preserved (10)" : "Vecinos conservados (10)"} value={num(e.knn, 3)} />
          <Readout label={ds === 'roll' ? (en ? 'Spearman versus unrolled coordinates' : 'Spearman frente a las coordenadas desenrolladas') : (en ? 'Distance Spearman' : 'Spearman de las distancias')} value={num(e.rs, 3)} />
          <Readout label={en ? "Graph components" : "Componentes del grafo"} value={String(set.comps[String(NN[ni])])} emphasis={set.comps[String(NN[ni])] > 1} />
          {ds === 'groups' && <Readout label={en ? "Cloud 1 / cloud 2 size (data: 0.30)" : "Tamaño nube 1 / nube 2 (datos: 0.30)"} value={num(e.ab ?? NaN, 2)} />}
          <Callout tone="info">
            <RichText text={en ? notesEn[ds] : NOTES[ds]} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: twoCols ? `minmax(0, ${pw}fr) minmax(0, ${ew}fr)` : 'minmax(0, 1fr)', gap: 10 }}>
          {showData && view && (
            <div style={{ minWidth: 0 }}>
              <div style={panelTitle}>{en ? "3D data (oblique view)" : "Datos en 3D (vista oblicua)"}</div>
              {scatter(view, pw, narrow ? 200 : eh, (en ? 'Original 3D data' : 'Datos originales en 3D'))}
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>{`UMAP ${en ? "with" : "con"} n_neighbors = ${NN[ni]} ${en ? "and" : "y"} min_dist = ${MD[mi]}`}</div>
            {scatter(Y, ew, eh, (en ? 'UMAP embedding' : 'Incrustación de UMAP'))}
          </div>
        </div>
        {ds === 'roll' ? (
          <Legend
            items={[
              { label: (en ? 'spiral start' : 'inicio de la espiral'), color: 'var(--viz-7)', kind: 'dot' },
              { label: (en ? 'middle' : 'mitad'), color: 'var(--viz-3)', kind: 'dot' },
              { label: (en ? 'end' : 'final'), color: 'var(--viz-4)', kind: 'dot' },
            ]}
          />
        ) : ds === 'groups' ? (
          <Legend items={[(en ? 'cloud 1 (dense)' : 'nube 1 (densa)'), (en ? 'cloud 2 (sparse)' : 'nube 2 (dispersa)'), (en ? 'cloud 3' : 'nube 3'), (en ? 'cloud 4' : 'nube 4'), (en ? 'cloud 5' : 'nube 5')].map((l, c) => ({ label: l, color: GROUP_COLORS[c], kind: 'dot' as const }))} />
        ) : (
          <Legend items={Array.from({ length: 10 }, (_, c) => ({ label: String(c), color: GROUP_COLORS[c], kind: 'dot' as const }))} />
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.5rem', marginTop: '0.4rem' }}>
          {heat('knn', (en ? 'Local: neighbors preserved (rows min_dist, columns n_neighbors)' : 'Local: vecinos conservados (filas min_dist, columnas n_neighbors)'))}
          {heat('rs', (en ? 'Global: Spearman correlation' : 'Global: correlación de Spearman'))}
        </div>
      </div>
    </Widget>
  );
}
