import { useState, type CSSProperties } from 'react';
import { Widget, Plot, Curve, Slider, Callout, RichText, Legend, svd2, type Mat2, type Vec2 } from '@/widgets/kit';
import { signColor, applyPts, circlePts, num, sci, useNarrow, RoundPolygon } from './lib';

/*
  Interactivo 7 de m02-l06: el determinante no mide la cercanía a la singularidad.
  Pregunta: si |det A| es diminuto, ¿está A cerca de ser singular?
  Dos matrices lado a lado. P = c·I encoge el disco unidad a un disco de radio c: su determinante, cⁿ en dimensión n,
  puede ser astronómicamente pequeño, pero P es una homotecia perfectamente invertible (κ = 1).
  Q = [[1, t], [0, 1]] es una cizalla de área 1 (det Q = 1 siempre) que aplasta el disco en una elipse cada vez más
  delgada: su distancia relativa a la matriz singular más cercana es σ_min/σ_max = 1/κ, que tiende a 0.
*/

const CIRCLE = circlePts(160);

/** Imagen del disco unidad por M, con el semieje menor σ_min y el segmento al que la aplasta la singular más cercana. */
function Panel({ M, title, locale }: { M: Mat2; title: string; locale: 'es' | 'en' }) {
  const { U, s } = svd2(M);
  const u1: Vec2 = [U[0][0], U[1][0]];
  const u2: Vec2 = [U[0][1], U[1][1]];
  const color = signColor(M[0][0] * M[1][1] - M[0][1] * M[1][0]);
  const big = 40;
  const majorEnd: Vec2 = [u1[0] * Math.min(s[0], big), u1[1] * Math.min(s[0], big)];
  const minorEnd: Vec2 = [u2[0] * s[1], u2[1] * s[1]];
  return (
    <div>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 650, color: 'var(--ink-2)', margin: '0 0 4px 4px', minHeight: '1.9em' }}>
        <RichText text={title} />
      </div>
      {/* todos los trazados se redondean a centésimas de píxel (Curve, RoundPolygon): el servidor y el navegador
          generan el mismo SVG aunque sus funciones trigonométricas difieran en el último bit */}
      <Plot x={[-3, 3]} y={[-2, 2]} ariaLabel={locale === 'en' ? 'Image of the unit disk' : 'Imagen del disco unidad'}>
        <Curve points={[...CIRCLE, CIRCLE[0]]} color="var(--ink-3)" width={1.1} dashed />
        <RoundPolygon points={applyPts(M, CIRCLE)} fill={color} fillOpacity={0.2} stroke={color} width={1.6} />
        {/* la matriz singular más cercana (en norma espectral) aplasta la elipse sobre su eje mayor */}
        <Curve points={[[-majorEnd[0], -majorEnd[1]], majorEnd]} color="var(--ink)" width={1.3} dashed />
        <Curve points={[[0, 0], minorEnd]} color="var(--ink-2)" width={2.2} />
      </Plot>
    </div>
  );
}

const cell: CSSProperties = { padding: '4px 10px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: 'var(--ink)' };
const head: CSSProperties = { ...cell, fontFamily: 'var(--font-sans)', fontWeight: 650, color: 'var(--ink-2)' };
const lab: CSSProperties = { padding: '4px 10px 4px 2px', color: 'var(--ink-2)', fontSize: 'var(--text-xs)', textAlign: 'left' };

/** Comparación entre una homotecia pequeña (det diminuto, bien condicionada) y una cizalla (det 1, casi singular). */
export default function DetVsConditioning({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [c, setC] = useState(0.5);
  const [n, setN] = useState(100);
  const [logT, setLogT] = useState(1);
  const narrow = useNarrow();
  const t = 10 ** logT;
  const tText = t >= 100 ? t.toFixed(0) : t.toFixed(2);

  const P: Mat2 = [
    [c, 0],
    [0, c],
  ];
  const Q: Mat2 = [
    [1, t],
    [0, 1],
  ];
  const sQ = svd2(Q).s;
  // det P = cⁿ se lleva en logaritmos: con n = 400 y c = 0.05 sería 10⁻⁵²⁰, que ni siquiera cabe en float64
  const log10DetP = n * Math.log10(c);
  const kQ = sQ[0] / sQ[1];
  const smallQ = (x: number, d = 3) => (x < 1e-3 ? sci(x, 2) : num(x, d));
  const bigQ = (x: number, d = 2) => (x >= 1e4 ? sci(x, 2) : num(x, d));

  const rows: { l: string; p: string; q: string; strong?: boolean }[] = [
    { l: en ? `Determinant (in $\\R^{${n}}$ for $\\mat{P}$)` : `Determinante (en $\\R^{${n}}$ para $\\mat{P}$)`, p: fromLog10(log10DetP), q: '1', strong: true },
    { l: en ? 'Minimum singular value $\\sigma_{\\min}$' : 'Valor singular mínimo $\\sigma_{\\min}$', p: num(c, 3), q: smallQ(sQ[1]) },
    { l: en ? 'Maximum singular value $\\sigma_{\\max}$' : 'Valor singular máximo $\\sigma_{\\max}$', p: num(c, 3), q: bigQ(sQ[0]) },
    { l: en ? 'Condition number $\\kappa = \\sigma_{\\max}/\\sigma_{\\min}$' : 'Número de condición $\\kappa = \\sigma_{\\max}/\\sigma_{\\min}$', p: '1', q: bigQ(kQ, 1) },
    { l: en ? 'Relative distance to nearest singular matrix, $1/\\kappa$' : 'Distancia relativa a la singular más cercana, $1/\\kappa$', p: '1', q: smallQ(1 / kQ), strong: true },
  ];

  return (
    <Widget
      locale={locale}
      hint={en ? "Reduce $c$ and increase $n$: the determinant of $\\mat{P}$ plummets while its shape stays the same. Increase $t$: $\\det\\mat{Q} = 1$ yet $\\mat{Q}$ approaches a singular matrix." : "Reduce $c$ y sube $n$: el determinante de $\\mat{P}$ se desploma y su forma no cambia. Sube $t$: $\\det\\mat{Q} = 1$ y, aun así, $\\mat{Q}$ se acerca a una singular."}
      onReset={() => {
        setC(0.5);
        setN(100);
        setLogT(1);
      }}
      controls={
        <>
          <Slider label={en ? "Scale $c$ of $\\mat{P} = c\\,\\mat{I}_n$" : "Escala $c$ de $\\mat{P} = c\\,\\mat{I}_n$"} value={c} min={0.05} max={1.5} step={0.01} onChange={setC} />
          <Slider label={en ? "Dimension $n$" : "Dimensión $n$"} value={n} min={2} max={400} step={1} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? "Shear $t$ of $\\mat{Q}$" : "Cizalla $t$ de $\\mat{Q}$"} value={logT} min={-1} max={3} step={0.01} onChange={setLogT} format={(v) => (10 ** v >= 100 ? (10 ** v).toFixed(0) : (10 ** v).toFixed(2))} />
        </>
      }
      readouts={
        log10DetP < -6 && kQ > 50 ? (
          <Callout tone="warn">
            <RichText text={en ? `$\\det \\mat{P} \\approx ${texFromLog10(log10DetP)}$ and $\\det\\mat{Q} = 1$, but $\\mat{Q}$ is nearly singular: a perturbation of size $\\sigma_{\\min} = ${sq(sQ[1])}$ makes it singular, whereas $\\mat{P}$ needs one of size $c = ${num(c, 2)}$.` : `$\\det \\mat{P} \\approx ${texFromLog10(log10DetP)}$ y $\\det\\mat{Q} = 1$, pero la casi singular es $\\mat{Q}$: una perturbación de tamaño $\\sigma_{\\min} = ${sq(sQ[1])}$ la vuelve singular, mientras que $\\mat{P}$ necesita una de tamaño $c = ${num(c, 2)}$.`} />
          </Callout>
        ) : (
          <Callout tone="info">
            <RichText text={en ? "The relative distance to the nearest singular matrix is $1/\\kappa$: it depends on the shape of the image, not its size." : "La distancia relativa a la matriz singular más cercana es $1/\\kappa$: depende de la forma de la imagen, no de su tamaño."} />
          </Callout>
        )
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: en ? 'unit disk' : 'disco unidad', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'its image' : 'su imagen', color: 'var(--div-pos)', kind: 'area' },
            { label: en ? 'minor semiaxis, $\\sigma_{\\min}$' : 'semieje menor, $\\sigma_{\\min}$', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? 'image under nearest singular matrix' : 'imagen por la singular más cercana', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '1fr 1fr', gap: narrow ? 10 : 14 }}>
        <Panel M={P} locale={locale} title={en ? `$\\mat{P} = ${num(c, 2)}\\,\\mat{I}$: small but round` : `$\\mat{P} = ${num(c, 2)}\\,\\mat{I}$: pequeña pero redonda`} />
        <Panel M={Q} locale={locale} title={en ? `$\\mat{Q} = \\left[\\begin{smallmatrix} 1 & ${tText} \\\\ 0 & 1 \\end{smallmatrix}\\right]$: area 1, but flattened` : `$\\mat{Q} = \\left[\\begin{smallmatrix} 1 & ${tText} \\\\ 0 & 1 \\end{smallmatrix}\\right]$: área 1, pero aplastada`} />
      </div>
      <div style={{ overflowX: 'auto', padding: '0.6rem 0.25rem 0' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-sans)' }}>
          <thead>
            <tr>
              <th style={lab} />
              <th style={head}>
                <RichText text="$\mat{P}$" />
              </th>
              <th style={head}>
                <RichText text="$\mat{Q}$" />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} style={{ borderTop: '1px solid var(--line)' }}>
                <td style={lab}>
                  <RichText text={r.l} />
                </td>
                <td style={{ ...cell, fontWeight: r.strong ? 700 : 400 }}>{r.p}</td>
                <td style={{ ...cell, fontWeight: r.strong ? 700 : 400 }}>{r.q}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Widget>
  );
}

/** 10^L en texto: decimales si es moderado, notación científica con superíndices si no. */
function fromLog10(L: number): string {
  if (L > -3 && L < 5) return num(10 ** L, 3);
  const [m, e] = mantExp(L);
  return `${m} · ${supExp(e)}`;
}

/** Mantisa (una cifra decimal) y exponente de 10^L, sin «10.0 · 10ᵏ». */
function mantExp(L: number): [string, number] {
  let e = Math.floor(L);
  let m = 10 ** (L - e);
  if (Number(m.toFixed(1)) >= 10) {
    m /= 10;
    e += 1;
  }
  return [m.toFixed(1), e];
}

const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const supExp = (e: number) => '10' + String(e).replace('-', '⁻').replace(/\d/g, (d) => SUPS[Number(d)]);

/** 10^L en TeX. */
function texFromLog10(L: number): string {
  const [m, e] = mantExp(L);
  return `${m} \\times 10^{${e}}`;
}

/** σ para TeX: decimales o notación científica. */
function sq(x: number): string {
  if (x >= 1e-3) return x.toFixed(3);
  const [m, e] = mantExp(Math.log10(x));
  return `${m} \\times 10^{${e}}`;
}
