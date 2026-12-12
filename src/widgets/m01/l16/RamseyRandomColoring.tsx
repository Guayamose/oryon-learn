import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Legend, useWidth, r2, rng } from '@/widgets/kit';
import { randomColoring, paleyColoring, countMono, findMono, expectedMono, erdosThreshold, isRed, binom, type Coloring } from './lib';

/*
  Interactivo 4 de m01-l16: coloraciones aleatorias que evitan cliques.
  Pregunta: ¿cómo se demuestra que existe una coloración de K_n sin K_k monocromático sin construirla?
  Se colorean al azar (cada arista roja o azul con probabilidad 1/2) las aristas de K_n y se cuenta X, el número de
  K_k monocromáticos. El histograma de 500 coloraciones muestra que, cuando E[X] = C(n, k)·2^(1 − C(k, 2)) < 1, una
  fracción positiva tiene X = 0: es el método probabilístico de Erdős. Por encima del umbral las coloraciones buenas
  se vuelven raras, pero pueden existir: la de Paley en K17 no tiene ningún K4 monocromático aunque E[X] ≈ 74.
*/

const RED = 'var(--viz-8)';
const BLUE = 'var(--viz-1)';
const GOOD = 'var(--viz-6)';
const SAMPLES = 500;
const colorOf = (n: number, k: number, seed: number) => randomColoring(n, rng(seed * 9973 + n * 31 + k).uniform);
/** el estado inicial (k = 4, n = 6) abre con una coloración sin K4 monocromático: la que el teorema promete */
const FIRST_GOOD_SEED = (() => {
  for (let s = 1; s < 100; s++) if (countMono(colorOf(6, 4, s), 4) === 0) return s;
  return 1;
})();

export default function RamseyRandomColoring({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [k, setK] = useState<3 | 4 | 5>(4);
  const [n, setN] = useState(6);
  const [seed, setSeed] = useState(FIRST_GOOD_SEED);
  const [batch, setBatch] = useState(0);
  const [paley, setPaley] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(460, 260);

  const col: Coloring = useMemo(() => (paley ? paleyColoring(n) : colorOf(n, k, seed)), [paley, n, seed, k]);
  const X = useMemo(() => countMono(col, k), [col, k]);
  const witness = useMemo(() => findMono(col, k), [col, k]);
  const samples = useMemo(() => {
    const r = rng(n * 1000 + k * 100 + batch * 7 + 1);
    return Array.from({ length: SAMPLES }, () => countMono(randomColoring(n, r.uniform), k));
  }, [n, k, batch]);
  const EX = expectedMono(n, k);
  const mean = samples.reduce((a, b) => a + b, 0) / SAMPLES;
  const zeros = samples.filter((x) => x === 0).length;
  const thr = erdosThreshold(k);
  const paleyAvail = (k === 3 && n === 5) || (k === 4 && n === 17);

  const setKN = (kk: 3 | 4 | 5, nn: number) => {
    setK(kk);
    setN(Math.max(kk, Math.min(20, nn)));
    setPaley(false);
  };

  // dibujo de K_n
  const S = Math.min(width, 400);
  const R = S * 0.41;
  const c0 = S / 2;
  const pos = (v: number): [number, number] => {
    const a = -Math.PI / 2 + (2 * Math.PI * v) / n;
    return [r2(c0 + R * Math.cos(a)), r2(c0 + R * Math.sin(a))];
  };
  const wSet = new Set(witness?.verts ?? []);
  const edges: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push([i, j]);
  const thin = n > 12 ? 0.9 : n > 8 ? 1.3 : 2;

  // histograma de X
  const maxX = Math.max(1, ...samples, Math.ceil(EX));
  const binW = maxX + 1 <= 36 ? 1 : Math.ceil((maxX + 1) / 36);
  const nb = Math.floor(maxX / binW) + 1;
  const counts = new Array(nb).fill(0);
  for (const x of samples) counts[Math.floor(x / binW)]++;
  const HW = Math.min(width, 440);
  const HH = 132;
  const padL = 8;
  const padB = 22;
  const bw = (HW - 2 * padL) / nb;
  const cmax = Math.max(...counts);
  const xOf = (v: number) => r2(padL + (v / binW) * bw + bw / 2);

  return (
    <Widget
      locale={locale}
      hint={en ? 'Adjust $n$ and $k$ and compare expected value $\\E[X]$ with the fraction of random colorings without a monochromatic $K_k$.' : 'Mueve $n$ y $k$, y compara el valor esperado $\\E[X]$ con la fracción de coloraciones al azar sin ningún $K_k$ de un solo color.'}
      onReset={() => {
        setKN(4, 6);
        setSeed(FIRST_GOOD_SEED);
        setBatch(0);
      }}
      controls={
        <>
          <Segmented
            label={en ? 'Target clique $K_k$' : 'Clique buscado $K_k$'}
            value={String(k) as '3' | '4' | '5'}
            onChange={(v) => setKN(Number(v) as 3 | 4 | 5, n)}
            options={[
              { value: '3', label: '$k = 3$' },
              { value: '4', label: '$k = 4$' },
              { value: '5', label: '$k = 5$' },
            ]}
          />
          <Slider label={en ? 'Vertices $n$ of $K_n$' : 'Vértices $n$ de $K_n$'} value={n} min={k} max={20} step={1} onChange={(v) => setKN(k, v)} format={(v) => String(v)} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                setPaley(false);
                setSeed(seed + 1);
              }}
            >
              {en ? 'Another coloring' : 'Otra coloración'}
            </Button>
            <Button onClick={() => setBatch(batch + 1)}>{en ? 'Another' : 'Otras'} {SAMPLES}</Button>
            {paleyAvail && (
              <Button onClick={() => setPaley(true)} variant={paley ? 'primary' : 'default'}>
                {en ? 'Paley coloring' : 'Coloración de Paley'}
              </Button>
            )}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$X$ in this coloring' : '$X$ en esta coloración'} value={String(X)} emphasis color={X === 0 ? GOOD : witness?.color === 0 ? RED : BLUE} />
          <Readout label={`$\\E[X] = \\binom{${n}}{${k}}\\, 2^{1 - ${binom(k, 2)}}$`} value={EX < 0.01 ? EX.toExponential(1).replace('-', '−') : EX.toFixed(EX < 10 ? 3 : 1)} />
          <Readout label={en ? `Mean $X$ across ${SAMPLES} colorings` : `Media de $X$ en ${SAMPLES} coloraciones`} value={mean.toFixed(mean < 10 ? 3 : 1)} />
          <Readout label={en ? 'Fraction with $X = 0$' : 'Fracción con $X = 0$'} value={`${((100 * zeros) / SAMPLES).toFixed(1)} %`} color={GOOD} />
          <Readout label={en ? 'Bound $\\Pr(X = 0) \\ge 1 - \\E[X]$' : 'Cota $\\Pr(X = 0) \\ge 1 - \\E[X]$'} value={EX < 1 ? `${(100 * (1 - EX)).toFixed(1)} %` : en ? 'uninformative' : 'no informa'} />
          <Readout label={`${en ? 'Erdős threshold for' : 'Umbral de Erdős para'} $k = ${k}$`} value={`R(${k}, ${k}) > ${thr}`} />
          {paley ? (
            <Callout tone="good">
              <RichText
                text={
                  en ? (k === 4
                    ? 'Paley: edge $ij$ is red if $j - i$ is a square modulo 17. There is no monochromatic $K_4$, so $R(4, 4) > 17$, although random coloring almost never achieves this ($\\E[X] \\approx 74$).'
                    : 'Paley on $K_5$: the squares modulo 5 are 1 and 4, so red forms the pentagon and blue the pentagram. No monochromatic triangle: $R(3, 3) > 5$.') : k === 4
                    ? 'Paley: la arista $ij$ es roja si $j - i$ es un cuadrado módulo 17. No hay ningún $K_4$ de un solo color, así que $R(4, 4) > 17$, aunque al azar esto casi nunca ocurre ($\\E[X] \\approx 74$).'
                    : 'Paley en $K_5$: los cuadrados módulo 5 son 1 y 4, así que el rojo es el pentágono y el azul el pentagrama. Ningún triángulo de un solo color: $R(3, 3) > 5$.'
                }
              />
            </Callout>
          ) : EX < 1 ? (
            <Callout tone="good">
              <RichText text={en ? `$\\E[X] < 1$, so some coloring has $X = 0$ (if all had $X \\ge 1$, the mean would be $\\ge 1$). Thus $R(${k}, ${k}) > ${n}$, without constructing one.` : `$\\E[X] < 1$, así que alguna coloración tiene $X = 0$ (si todas tuvieran $X \\ge 1$, la media sería $\\ge 1$). Luego $R(${k}, ${k}) > ${n}$, sin construir ninguna.`} />
            </Callout>
          ) : zeros > 0 ? (
            <Callout tone="info">
              <RichText text={en ? `$\\E[X] \\ge 1$ and the argument no longer guarantees anything, but ${zeros} of ${SAMPLES} colorings still have no monochromatic $K_${k}$: Erdős’s bound is sufficient, not exact.` : `$\\E[X] \\ge 1$ y el argumento ya no garantiza nada, pero ${zeros} de ${SAMPLES} coloraciones siguen sin ningún $K_${k}$ de un solo color: la cota de Erdős es suficiente, no exacta.`} />
            </Callout>
          ) : (
            <Callout tone="warn">
              <RichText text={en ? `None of the ${SAMPLES} colorings avoids a monochromatic $K_${k}$. That does not prove none exists${paleyAvail ? ': try Paley’s' : ''}.` : `Ninguna de las ${SAMPLES} coloraciones evita el $K_${k}$ de un solo color. Eso no demuestra que no exista una${paleyAvail ? ': prueba la de Paley' : ''}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} role="img" aria-label={en ? `Edge coloring of K${n}` : `Coloración de las aristas de K${n}`} style={{ display: 'block', maxWidth: '100%' }}>
          {edges.map(([i, j]) => {
            const [x1, y1] = pos(i);
            const [x2, y2] = pos(j);
            const inW = wSet.has(i) && wSet.has(j);
            const red = isRed(col, i, j);
            return (
              <line
                key={`${i}-${j}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={red ? RED : BLUE}
                strokeWidth={inW ? 4 : thin}
                strokeDasharray={red ? undefined : '5 3'}
                strokeOpacity={witness ? (inW ? 1 : 0.22) : 0.7}
                strokeLinecap="round"
              />
            );
          })}
          {Array.from({ length: n }, (_, v) => {
            const [x, y] = pos(v);
            const inW = wSet.has(v);
            return (
              <g key={v}>
                <circle cx={x} cy={y} r={n > 14 ? 9 : 11} fill="var(--viz-surface)" stroke={inW ? (witness!.color === 0 ? RED : BLUE) : 'var(--ink-2)'} strokeWidth={inW ? 3 : 1.4} />
                <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: `600 ${n > 14 ? 9.5 : 11}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {v}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', textAlign: 'center', minHeight: '1.6em', padding: '0 0.25rem' }}>
          <RichText
            text={
              en ? (witness
                ? `A ${witness.color === 0 ? 'red' : 'blue'} $K_${k}$ is highlighted: vertices ${witness.verts.join(', ')}. In total, $X = ${X}$.`
                : `No monochromatic $K_${k}$ in this coloring.`) : witness
                ? `Un $K_${k}$ ${witness.color === 0 ? 'rojo' : 'azul'} resaltado: vértices ${witness.verts.join(', ')}. En total, $X = ${X}$.`
                : `Ningún $K_${k}$ de un solo color en esta coloración.`
            }
          />
        </div>
        <div style={{ width: '100%', minWidth: 0, marginTop: '0.6rem' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: '0.2rem' }}>
            <RichText text={en ? `Distribution of $X$ in ${SAMPLES} random colorings${binW > 1 ? ` (bar width ${binW})` : ''}` : `Distribución de $X$ en ${SAMPLES} coloraciones al azar${binW > 1 ? ` (barras de ancho ${binW})` : ''}`} />
          </div>
          <svg width={HW} height={HH} viewBox={`0 0 ${HW} ${HH}`} role="img" aria-label={en ? 'Histogram of monochromatic clique counts' : 'Histograma del número de cliques monocromáticos'} style={{ display: 'block', maxWidth: '100%' }}>
            {counts.map((c, i) => {
              const h = cmax ? ((HH - padB - 8) * c) / cmax : 0;
              return (
                <rect
                  key={i}
                  x={r2(padL + i * bw + (bw > 6 ? 1 : 0))}
                  y={r2(HH - padB - h)}
                  width={r2(Math.max(1, bw - (bw > 6 ? 2 : 0.5)))}
                  height={r2(h)}
                  fill={i === 0 && binW === 1 ? GOOD : 'var(--viz-1)'}
                  fillOpacity={i === 0 && binW === 1 ? 0.9 : 0.55}
                >
                  <title>{`X ${binW > 1 ? `∈ [${i * binW}, ${(i + 1) * binW - 1}]` : `= ${i}`}: ${c} ${en ? 'colorings' : 'coloraciones'}`}</title>
                </rect>
              );
            })}
            <line x1={padL} x2={HW - padL} y1={HH - padB} y2={HH - padB} stroke="var(--ink-3)" strokeWidth={1} />
            {EX <= maxX && (
              <g>
                <line x1={xOf(EX)} x2={xOf(EX)} y1={6} y2={HH - padB} stroke="var(--ink)" strokeDasharray="4 3" strokeWidth={1.4} />
                <text x={xOf(EX)} y={HH - 6} textAnchor={xOf(EX) > HW - 60 ? 'end' : xOf(EX) < 60 ? 'start' : 'middle'} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>
                  E[X] = {EX < 10 ? EX.toFixed(2) : EX.toFixed(0)}
                </text>
              </g>
            )}
            <text x={xOf(0)} y={HH - 6} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: EX < 2 * binW ? 'transparent' : 'var(--ink-3)' }}>
              0
            </text>
            {xOf(maxX) - xOf(EX) > 50 && (
              <text x={xOf(maxX)} y={HH - 6} textAnchor="end" style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {maxX}
              </text>
            )}
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: en ? 'red edge' : 'arista roja', color: RED, kind: 'line' },
          { label: en ? 'blue edge' : 'arista azul', color: BLUE, kind: 'dash' },
          ...(binW === 1 ? [{ label: en ? 'colorings with $X = 0$' : 'coloraciones con $X = 0$', color: GOOD, kind: 'area' as const }] : []),
          { label: en ? 'theoretical $\\E[X]$' : '$\\E[X]$ teórico', color: 'var(--ink)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
