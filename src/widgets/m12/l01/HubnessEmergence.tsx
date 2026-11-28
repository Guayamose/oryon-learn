import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, num, pct, r2, Frame, SvgText, scaleOf, linearTicks, panelTitle } from './lib';
import { pairwiseDist, kOccurrences, mutualProximity, localScaling, skewness, corr, median } from './core';

/*
  Interactivo 3 de m12-l01: nacen los hubs.
  Pregunta: ¿cómo cambia la distribución de las k-ocurrencias N_k al subir la dimensión intrínseca, y quién se convierte en hub?
  Modelo explícito: n = 400 puntos gaussianos N(0, I_m) (la dimensión intrínseca es m: un subespacio de cualquier R^d da las
  mismas distancias). Se construye el grafo de k vecinos con la distancia euclídea y se cuenta cuántas listas contienen a cada punto.
  Se pueden aplicar a la matriz de distancias el escalado local (distancia dividida por la raíz del producto de las distancias
  medias a los k vecinos de cada punto) o la mutual proximity empírica con independencia (Schnitzer et al. 2012).
  Panel 1: histograma de N_k (la media es siempre k). Panel 2: N_k frente a la distancia a la media de los datos.
*/

const N = 400;
const DM = 100;
const M_LIST = [1, 2, 3, 5, 10, 20, 50, 100];
const Z = (() => {
  const g = makeRng(1203);
  const a = new Float64Array(N * DM);
  for (let i = 0; i < a.length; i++) a[i] = g.normal();
  return a;
})();

type Fix = 'none' | 'ls' | 'mp';

export default function HubnessEmergence({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [mi, setMi] = useState(6); // m = 50
  const [k, setK] = useState(10);
  const [fix, setFix] = useState<Fix>('none');
  const m = M_LIST[mi];

  const base = useMemo(() => {
    const X = new Float64Array(N * m);
    const radius = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = 0; j < m; j++) {
        X[i * m + j] = Z[i * DM + j];
        s += Z[i * DM + j] ** 2;
      }
      radius[i] = Math.sqrt(s);
    }
    return { D: pairwiseDist(X, N, m), radius };
  }, [m]);

  const res = useMemo(() => {
    const D2 = fix === 'none' ? base.D : fix === 'ls' ? localScaling(base.D, N, k) : mutualProximity(base.D, N);
    const Nk = kOccurrences(D2, N, k);
    const nmax = Math.max(...Nk);
    const medR = median(base.radius);
    return {
      Nk,
      nmax,
      skew: skewness(Nk),
      anti: Nk.filter((v) => v === 0).length / N,
      hubs: Nk.filter((v) => v >= 2 * k).length / N,
      corr: corr(Nk, base.radius),
      rel: Array.from(base.radius, (r) => r / medR),
    };
  }, [base, fix, k]);

  const W = Math.max(240, w);
  // panel 1: histograma de N_k
  const H1 = narrow ? 190 : 210;
  const mg = { l: 40, r: 12, t: 12, b: 32 };
  const xmax = Math.max(2.5 * k, res.nmax + 1);
  const bwN = Math.max(1, Math.ceil(xmax / 48));
  const nb = Math.ceil((xmax + 1) / bwN);
  const counts = new Array(nb).fill(0);
  for (const v of res.Nk) counts[Math.min(nb - 1, Math.floor(v / bwN))]++;
  const cmax = Math.max(...counts, 1);
  const sx = scaleOf(0, nb * bwN, mg.l, W - mg.r);
  const sy = scaleOf(0, cmax * 1.1, H1 - mg.b, mg.t);
  const bw = (W - mg.l - mg.r) / nb;

  // panel 2: N_k frente a la distancia a la media
  const H2 = narrow ? 210 : 240;
  const mg2 = { l: 40, r: 12, t: 12, b: 32 };
  const xlo = Math.min(...res.rel);
  const xhi = Math.max(...res.rel);
  const padx = 0.05 * (xhi - xlo || 1);
  const sx2 = scaleOf(xlo - padx, xhi + padx, mg2.l, W - mg2.r);
  const ymax2 = Math.max(res.nmax, 2 * k) * 1.08;
  const sy2 = scaleOf(0, ymax2, H2 - mg2.b, mg2.t);

  const reset = () => {
    setMi(6);
    setK(10);
    setFix('none');
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Set $m$ to 1 and increase it step by step. Watch the long tail of hubs and the pile of antihubs emerge together. Then enable a correction and compare the histograms." : "Baja $m$ a 1 y súbela paso a paso: mira nacer a la vez la cola de hubs y el montón de antihubs. Luego activa una corrección y compara el histograma."}
      controls={
        <>
          <Slider label={en ? "Intrinsic dimension $m$" : "Dimensión intrínseca $m$"} value={mi} min={0} max={M_LIST.length - 1} step={1} onChange={setMi} format={(i) => String(M_LIST[i])} />
          <Slider label={en ? "Neighbors $k$" : "Vecinos $k$"} value={k} min={1} max={20} step={1} onChange={setK} />
          <Segmented
            label={en ? "Distance correction" : "Corrección de las distancias"}
            value={fix}
            onChange={setFix}
            options={[
              { value: 'none', label: (en ? "None" : 'Ninguna') },
              { value: 'ls', label: (en ? "Local scaling" : 'Escalado local') },
              { value: 'mp', label: 'Mutual proximity' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Skewness of $N_k$ (hubness)" : "Asimetría de $N_k$ (hubness)"} value={num(res.skew, 2)} emphasis color="var(--viz-5)" />
          <Readout label={en ? "Maximum and mean $N_k$" : "Mayor $N_k$ y media"} value={(en ? `${res.nmax} and ${k}` : `${res.nmax} y ${k}`)} />
          <Readout label={en ? "Hubs ($N_k \\ge 2k$) and antihubs ($N_k = 0$)" : "Hubs ($N_k \\ge 2k$) y antihubs ($N_k = 0$)"} value={(en ? `${pct(res.hubs, 1)} and ${pct(res.anti, 1)}` : `${pct(res.hubs, 1)} y ${pct(res.anti, 1)}`)} />
          <Readout label={en ? "Correlation of $N_k$ with distance from the mean" : "Correlación de $N_k$ con la distancia a la media"} value={num(res.corr, 2)} />
          <Callout tone={res.skew > 1 ? 'warn' : 'info'}>
            <RichText
              text={
                m === 1
                  ? (en ? `At $m = 1$, each point can appear in at most $2k = ${2 * k}$ lists, with at most $k$ from either side. The largest count is ${res.nmax}.` : `En $m = 1$ ningún punto puede aparecer en más de $2k = ${2 * k}$ listas: cada lado aporta como mucho $k$. El mayor es ${res.nmax}.`)
                  : res.skew > 1
                    ? (en ? `The skewness is ${num(res.skew, 2)}. A few points near the mean appear in up to ${res.nmax} lists, while ${pct(res.anti, 0)} appear in none.` : `La asimetría es ${num(res.skew, 2)}: unos pocos puntos cercanos a la media aparecen en hasta ${res.nmax} listas, y ${pct(res.anti, 0)} no aparecen en ninguna.`)
                    : (en ? `At $m = ${m}$, $N_k$ is concentrated around $k = ${k}$ and there are hardly any hubs.` : `Con $m = ${m}$ la distribución de $N_k$ está concentrada alrededor de $k = ${k}$ y apenas hay hubs.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={(en ? `Histogram of k-occurrences $N_k$ for ${N} points${fix === "ls" ? " (locally scaled distances)" : fix === "mp" ? " (mutual-proximity distances)" : ""}` : `Histograma de las k-ocurrencias $N_k$ de ${N} puntos${fix === 'ls' ? ' (distancias con escalado local)' : fix === 'mp' ? ' (distancias con mutual proximity)' : ''}`)} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, nb * bwN, 6)} yTicks={linearTicks(0, cmax * 1.1, 3)} xLabel={en ? "N_k: number of other points’ k-neighbor lists containing this point" : "N_k: veces que aparece en la lista de k vecinos de otro punto"} ariaLabel={en ? "Histogram of k-occurrences" : "Histograma de k-ocurrencias"}>
          {counts.map((c, b) => (
            <rect key={b} x={r2(mg.l + b * bw + 0.5)} y={sy(c)} width={r2(Math.max(0.5, bw - 1))} height={r2(Math.max(0, H1 - mg.b - sy(c)))} fill={b * bwN >= 2 * k ? 'var(--viz-8)' : b === 0 && bwN === 1 ? 'var(--viz-3)' : 'var(--viz-1)'} opacity={0.8} />
          ))}
          {bwN > 1 && res.anti > 0 && (
            // con clases de anchura > 1, la primera mezcla N_k = 0 con otros valores: los antihubs se marcan aparte
            <rect x={r2(mg.l + 0.5)} y={sy(res.anti * N)} width={r2(Math.max(0.5, bw - 1))} height={r2(Math.max(0, H1 - mg.b - sy(res.anti * N)))} fill="var(--viz-3)" opacity={0.95} />
          )}
          <line x1={sx(k)} x2={sx(k)} y1={mg.t} y2={H1 - mg.b} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="4 3" />
          <SvgText x={sx(k) + 5} y={mg.t + 10} size={10.5}>
            {(en ? `mean = k = ${k}` : `media = k = ${k}`)}
          </SvgText>
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={en ? "Each point’s $N_k$ versus its distance from the data mean, divided by the median distance" : "$N_k$ de cada punto frente a su distancia a la media de los datos (relativa a la mediana)"} />
      </div>
      <Frame width={W} height={H2} m={mg2} sx={sx2} sy={sy2} xTicks={linearTicks(xlo, xhi, 5, (v) => v.toFixed(2))} yTicks={linearTicks(0, ymax2, 4)} xLabel={en ? "distance from the mean / median distance" : "distancia a la media / mediana de esas distancias"} ariaLabel={en ? "k-occurrences versus distance from the mean" : "k-ocurrencias frente a la distancia a la media"}>
        <line x1={mg2.l} x2={W - mg2.r} y1={sy2(k)} y2={sy2(k)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 3" />
        {Array.from(res.Nk, (v, i) => {
          const hub = v >= 2 * k;
          const anti = v === 0;
          return (
            <circle
              key={i}
              cx={sx2(res.rel[i])}
              cy={sy2(v)}
              r={hub ? 3.6 : 2.7}
              fill={hub ? 'var(--viz-8)' : anti ? 'none' : 'var(--viz-1)'}
              stroke={anti ? 'var(--viz-3)' : 'none'}
              strokeWidth={anti ? 1.6 : 0}
              opacity={hub || anti ? 0.95 : 0.5}
            />
          );
        })}
      </Frame>
      <Legend
        items={[
          { label: 'hub: $N_k \\ge 2k$', color: 'var(--viz-8)', kind: 'dot' },
          { label: (en ? "other points" : 'resto'), color: 'var(--viz-1)', kind: 'dot' },
          { label: 'antihub: $N_k = 0$', color: 'var(--viz-3)', kind: 'dot' },
          { label: (en ? "mean $= k$" : 'media $= k$'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
