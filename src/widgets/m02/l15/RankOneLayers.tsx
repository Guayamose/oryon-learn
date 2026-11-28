import { useMemo, useState } from 'react';
import { Widget, Button, Readout, Callout, RichText, Legend, type LegendItem } from '@/widgets/kit';
import { svdJacobi, nf, useMounted, useElementWidth, type Mat } from './lib';

/*
  La matriz como suma de capas de rango uno.
  Pregunta: ¿qué significa A = Σ σᵢ uᵢ vᵢᵀ con una matriz de verdad delante, y cuánto pesa cada término?
  Una matriz de valoraciones (8 usuarios × 6 películas, centrada en 3) se descompone en seis capas σᵢ uᵢ vᵢᵀ, cada una el producto
  de una columna (cuánto le importa a cada usuario el factor i) por una fila (cuánto tiene cada película de ese factor). El lector
  enciende y apaga capas: la suma se acerca a A y el error ‖A − Â‖_F coincide siempre con la raíz de la suma de los σᵢ² apagados,
  porque las capas son ortogonales entre sí.
*/

// Valoraciones de 1 a 5: películas A1-A3 (acción) y D1-D3 (drama). Generadas con dos factores latentes y ruido.
const R: number[][] = [
  [4, 5, 5, 2, 1, 2],
  [3, 4, 3, 1, 2, 2],
  [5, 5, 4, 4, 2, 3],
  [2, 2, 2, 5, 5, 4],
  [2, 1, 2, 3, 4, 3],
  [2, 2, 1, 5, 5, 5],
  [5, 3, 3, 4, 4, 3],
  [1, 2, 2, 2, 2, 3],
];
const C: Mat = R.map((r) => r.map((x) => x - 3));
const FILMS = ['A1', 'A2', 'A3', 'D1', 'D2', 'D3'];
const M = C.length;
const Nf = C[0].length;
const VMAX = 2.2;

/** Color divergente (azul negativo, rojo positivo) con color-mix sobre los tokens del tema. */
function divColor(v: number) {
  const t = Math.max(-1, Math.min(1, v / VMAX));
  const p = Math.round(Math.abs(t) * 100);
  return `color-mix(in oklab, ${t >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} ${p}%, var(--div-mid))`;
}

function Heat({ data, cell, title, locale, labels = false, highlight = false }: { locale: 'es' | 'en'; data: Mat; cell: number; title: string; labels?: boolean; highlight?: boolean }) {
  const top = labels ? 14 : 0;
  const w = Nf * cell;
  const h = M * cell;
  return (
    <div style={{ margin: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <svg width={w} height={h + top} role="img" aria-label={title} style={{ display: 'block', overflow: 'visible' }}>
        {labels &&
          (cell >= 14
            ? FILMS.map((f, j) => (
                <text key={f} x={j * cell + cell / 2} y={10} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)" fontFamily="var(--font-sans)">
                  {f}
                </text>
              ))
            : (locale === 'en' ? ['action', 'drama'] : ['acción', 'drama']).map((g, k) => (
                <text key={g} x={(3 * k + 1.5) * cell} y={10} textAnchor="middle" fontSize={9} fill="var(--ink-3)" fontFamily="var(--font-sans)">
                  {g}
                </text>
              )))}
        <g transform={`translate(0, ${top})`}>
          {data.map((row, i) =>
            row.map((x, j) => (
              <rect key={`${i}-${j}`} x={j * cell + 0.5} y={i * cell + 0.5} width={cell - 1} height={cell - 1} rx={2} fill={divColor(x)}>
                <title>{`${locale === 'en' ? 'user' : 'usuario'} ${i + 1}, ${FILMS[j]}: ${nf(x, 2)}`}</title>
              </rect>
            )),
          )}
          <rect x={0} y={0} width={w} height={h} fill="none" stroke={highlight ? 'var(--ink-2)' : 'var(--line)'} strokeWidth={1} rx={3} />
        </g>
      </svg>
      <div style={{ color: 'var(--ink-2)', textAlign: 'center', lineHeight: 1.3, maxWidth: Math.max(w, cell >= 14 ? 110 : 86), fontSize: cell >= 14 ? '0.78rem' : '0.72rem' }}>
        <RichText text={title} />
      </div>
    </div>
  );
}

/** Capa i: barra uᵢ (columna), barra vᵢᵀ (fila) y su producto exterior escalado. */
function LayerCard({ i, u, v, sigma, on, onToggle, cell }: { i: number; u: number[]; v: number[]; sigma: number; on: boolean; onToggle: () => void; cell: number }) {
  const bar = Math.max(6, Math.round(cell * 0.7));
  const layer = u.map((ui) => v.map((vj) => sigma * ui * vj));
  const W = bar + 3 + Nf * cell;
  const H = bar + 3 + M * cell;
  const vScale = 1.6; // los vectores unitarios tienen entradas pequeñas: se amplían para verlas
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
        padding: '6px 6px 5px',
        borderRadius: 8,
        border: `1.5px solid ${on ? 'var(--accent)' : 'var(--line)'}`,
        background: on ? 'var(--accent-soft)' : 'var(--surface)',
        opacity: on ? 1 : 0.62,
        cursor: 'pointer',
        font: 'inherit',
        color: 'var(--ink)',
      }}
    >
      <svg width={W} height={H} aria-hidden="true" style={{ display: 'block' }}>
        {v.map((x, j) => (
          <rect key={`v${j}`} x={bar + 3 + j * cell + 0.5} y={0} width={cell - 1} height={bar} rx={1.5} fill={divColor(x * vScale)} />
        ))}
        {u.map((x, r) => (
          <rect key={`u${r}`} x={0} y={bar + 3 + r * cell + 0.5} width={bar} height={cell - 1} rx={1.5} fill={divColor(x * vScale)} />
        ))}
        {layer.map((row, r) =>
          row.map((x, j) => <rect key={`${r}-${j}`} x={bar + 3 + j * cell + 0.5} y={bar + 3 + r * cell + 0.5} width={cell - 1} height={cell - 1} rx={1.5} fill={divColor(x)} />),
        )}
      </svg>
      <span style={{ fontSize: '0.76rem', fontFamily: 'var(--font-sans)', color: 'var(--ink-2)' }}>
        <RichText text={`$\\sigma_${i + 1} = ${sigma.toFixed(2)}$`} />
      </span>
    </button>
  );
}

/** Interactivo de m02-l15: expansión A = Σ σᵢuᵢvᵢᵀ de una matriz de valoraciones, capa a capa. */
export default function RankOneLayers({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const { U, s, V } = useMemo(() => svdJacobi(C), []);
  const k = s.length;
  const [on, setOn] = useState<boolean[]>([true, false, false, false, false, false]);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const cell = width < 420 ? 11 : width < 560 ? 13 : width < 760 ? 16 : 20;
  const cellSmall = width < 420 ? 7 : width < 560 ? 8 : width < 760 ? 9 : 10;

  const ucol = (i: number) => U.map((r) => r[i]);
  const vcol = (i: number) => V.map((r) => r[i]);
  const approx: Mat = C.map((_, r) => C[0].map((__, j) => s.reduce((acc, si, i) => acc + (on[i] ? si * U[r][i] * V[j][i] : 0), 0)));
  const resid: Mat = C.map((row, r) => row.map((x, j) => x - approx[r][j]));
  const errF = Math.sqrt(resid.flat().reduce((a, x) => a + x * x, 0));
  const errSig = Math.sqrt(s.reduce((a, si, i) => a + (on[i] ? 0 : si * si), 0));
  const total = Math.sqrt(s.reduce((a, si) => a + si * si, 0));
  const nOn = on.filter(Boolean).length;
  const energy = s.reduce((a, si, i) => a + (on[i] ? si * si : 0), 0) / (total * total);

  const legend: LegendItem[] = [
    { label: (en ? "above 3 (liked)" : "por encima de 3 (gusta)"), color: 'var(--div-pos)', kind: 'area' },
    { label: (en ? "below 3" : "por debajo de 3"), color: 'var(--div-neg)', kind: 'area' },
  ];

  const set = (n: number) => setOn(Array.from({ length: k }, (_, i) => i < n));

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Click each layer to add or remove it. Each layer is a column $\\vb{u}_i$ (users) times a row $\\vb{v}_i\\T$ (films)." : "Pulsa cada capa para sumarla o quitarla. Cada capa es una columna $\\vb{u}_i$ (usuarios) por una fila $\\vb{v}_i\\T$ (películas)."}
      onReset={() => set(1)}
      controls={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button onClick={() => set(0)}>{en ? "None" : "Ninguna"}</Button>
          <Button onClick={() => set(1)}>{en ? "Only 1" : "Solo la 1"}</Button>
          <Button onClick={() => set(2)} variant="primary">
            {en ? "First two" : "Las dos primeras"}
          </Button>
          <Button onClick={() => set(k)}>{en ? "All" : "Todas"}</Button>
        </div>
      }
      readouts={
        <>
          <Readout label={en ? "layers added (rank of $\\hat{\\mat{A}}$)" : "capas sumadas (rango de $\\hat{\\mat{A}}$)"} value={String(nOn)} />
          <Readout label={en ? "measured $\\norm{\\mat{A} - \\hat{\\mat{A}}}_F$" : "$\\norm{\\mat{A} - \\hat{\\mat{A}}}_F$ medido"} value={nf(errF, 3)} emphasis />
          <Readout label={en ? "$\\sqrt{\\sum_{\\text{off}} \\sigma_i^2}$" : "$\\sqrt{\\sum_{\\text{apagadas}} \\sigma_i^2}$"} value={nf(errSig, 3)} emphasis />
          <Readout label={en ? "energy captured" : "energía capturada"} value={`${(100 * energy).toFixed(1)} %`} />
          <Readout label={en ? "numbers: $k(m + n + 1)$ and $mn$" : "números: $k(m + n + 1)$ y $mn$"} value={`${nOn * (M + Nf + 1)} ${en ? "and" : "y"} ${M * Nf}`} />
          <Callout tone={nOn === k ? 'good' : 'info'}>
            <RichText
              text={
                nOn === k
                  ? (en ? 'With all six layers the reconstruction is exact: $\\mat{A} = \\sum_{i=1}^{6} \\sigma_i\\vb{u}_i\\vb{v}_i\\T$.' : 'Con las seis capas la reconstrucción es exacta: $\\mat{A} = \\sum_{i=1}^{6} \\sigma_i\\vb{u}_i\\vb{v}_i\\T$.')
                  : (en ? 'The measured error equals the square root of the missing $\\sigma_i^2$: the layers are mutually orthogonal, like the legs of a right triangle.' : 'El error medido coincide con la raíz de los $\\sigma_i^2$ que faltan: las capas son ortogonales entre sí, como los catetos de un triángulo rectángulo.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 8px' }}>
          <Legend items={legend} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', gap: width < 420 ? 8 : 22, flexWrap: 'wrap' }}>
          <Heat locale={locale} data={C} cell={cell} title={en ? "$\\mat{A}$: rating $- 3$" : "$\\mat{A}$: valoración $- 3$"} labels highlight />
          <Heat locale={locale} data={approx} cell={cell} title={en ? "$\\hat{\\mat{A}}$: sum of enabled layers" : "$\\hat{\\mat{A}}$: suma de las capas encendidas"} labels />
          <Heat locale={locale} data={resid} cell={cell} title={en ? "$\\mat{A} - \\hat{\\mat{A}}$: what remains" : "$\\mat{A} - \\hat{\\mat{A}}$: lo que falta"} labels />
        </div>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '14px 4px 6px' }}>
          <RichText text={en ? "Layers $\\sigma_i\\vb{u}_i\\vb{v}_i\\T$ (left bar: $\\vb{u}_i$; top bar: $\\vb{v}_i\\T$)" : "Capas $\\sigma_i\\vb{u}_i\\vb{v}_i\\T$ (barra izquierda: $\\vb{u}_i$; barra superior: $\\vb{v}_i\\T$)"} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          {s.map((si, i) => (
            <LayerCard key={i} i={i} u={ucol(i)} v={vcol(i)} sigma={si} on={on[i]} cell={cellSmall} onToggle={() => setOn(on.map((x, j) => (j === i ? !x : x)))} />
          ))}
        </div>
      </div>
    </Widget>
  );
}
