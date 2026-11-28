import { useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Readout, Button, Callout, RichText, Tex, ControlGroup, r2, rng } from '@/widgets/kit';
import { D4, type Symmetry, applyToColoring, cellPerm, cycles, BOARD_COLORS } from './lib';

/*
  Interactivo 3 de m01-l11: tableros salvo simetría.
  Pregunta: ¿cuántos tableros realmente distintos hay si dos que se obtienen uno de otro girando o reflejando cuentan
  como el mismo? ¿Por qué no basta con dividir entre 8?
  El lector colorea las casillas y ve las 8 imágenes del tablero bajo D4 (su órbita): las que coinciden con el original
  forman el estabilizador, y |órbita| · |estabilizador| = |G| siempre. La tabla de Burnside cuenta, para cada simetría
  g, cuántos ciclos tiene g como permutación de las casillas y cuántas coloraciones deja fijas (k elevado a ese
  número). Al pulsar una fila, el tablero muestra g como flechas entre casillas: una coloración fija por g es
  constante en cada ciclo. La media de la columna de fijas es el número de órbitas.
*/

type GroupKey = 'D4' | 'C4';
const N_OPTS = ['2', '3', '4'] as const;
const K_OPTS = ['2', '3'] as const;

const initialColoring = (n: number) => {
  // patrón con estabilizador de orden 2 (simétrico respecto a la diagonal principal)
  const col = new Array(n * n).fill(0);
  if (n === 2) col[0] = col[1] = 1;
  else {
    col[0] = col[1] = col[n] = 1;
    if (n === 4) col[5] = 1;
  }
  return col;
};

const same = (a: number[], b: number[]) => a.every((v, i) => v === b[i]);

export default function BoardSymmetries({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const symName = (g: Symmetry) => en ? ({ e: 'identity', r: '90° clockwise rotation', r2: '180° rotation', r3: '270° clockwise rotation', v: 'vertical reflection', h: 'horizontal reflection', d: 'diagonal reflection', a: 'antidiagonal reflection' } as Record<string, string>)[g.key] ?? g.label : g.label;
  const [n, setN] = useState(3);
  const [k, setK] = useState(2);
  const [group, setGroup] = useState<GroupKey>('D4');
  const [col, setCol] = useState<number[]>(() => initialColoring(3));
  const [selKey, setSelKey] = useState<string>('r');
  const seed = useRef(3);

  const G: Symmetry[] = group === 'D4' ? D4 : D4.filter((g) => g.rotation);
  const selected = G.find((g) => g.key === selKey) ?? G[1];

  const images = useMemo(() => G.map((g) => applyToColoring(g, n, col)), [G, n, col]);
  const stab = images.map((im) => same(im, col));
  const distinct = useMemo(() => {
    const keys = new Set(images.map((im) => im.join('')));
    return keys.size;
  }, [images]);
  const firstIdx = images.map((im, i) => images.findIndex((o) => same(o, im)) === i);
  const stabSize = stab.filter(Boolean).length;

  const rows = useMemo(
    () =>
      G.map((g) => {
        const c = cycles(cellPerm(g, n)).length;
        return { g, c, fixed: k ** c };
      }),
    [G, n, k],
  );
  const total = rows.reduce((s, r) => s + r.fixed, 0);
  const orbits = total / G.length;
  const naive = k ** (n * n) / G.length;

  // coordenadas fijas en el viewBox: el SVG se escala con CSS y no depende de medir el ancho
  const B = 250;
  const cs = (B - 4) / n;
  const thumbsPerRow = 4;
  const thumbW = 80;
  const tcs = (thumbW - 2) / n;

  const reset = (nn = 3, kk = 2) => {
    setN(nn);
    setK(kk);
    setCol(initialColoring(nn));
    setSelKey('r');
  };

  const toggle = (i: number) => setCol((c) => c.map((v, j) => (j === i ? (v + 1) % k : v)));

  // flechas de la simetría seleccionada entre centros de casillas
  const perm = cellPerm(selected, n);
  const center = (i: number): [number, number] => [2 + ((i % n) + 0.5) * cs, 2 + (Math.floor(i / n) + 0.5) * cs];
  const arrows = perm.map((j, i) => {
    if (i === j) return { i, j, fixed: true, d: '', head: '' };
    const [x1, y1] = center(i);
    const [x2, y2] = center(j);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy);
    const bend = 0.18 * L;
    const qx = (x1 + x2) / 2 + (-dy / L) * bend;
    const qy = (y1 + y2) / 2 + (dx / L) * bend;
    const sh = (px: number, py: number, by: number): [number, number] => {
      const l = Math.hypot(qx - px, qy - py);
      return [px + ((qx - px) / l) * by, py + ((qy - py) / l) * by];
    };
    const s = sh(x1, y1, cs * 0.18);
    const tip = sh(x2, y2, cs * 0.18);
    const ux = (tip[0] - qx) / Math.hypot(tip[0] - qx, tip[1] - qy);
    const uy = (tip[1] - qy) / Math.hypot(tip[0] - qx, tip[1] - qy);
    const hl = Math.min(9, cs * 0.16);
    const hw = hl * 0.55;
    const e: [number, number] = [tip[0] - ux * hl * 0.6, tip[1] - uy * hl * 0.6];
    return {
      i,
      j,
      fixed: false,
      d: `M ${r2(s[0])} ${r2(s[1])} Q ${r2(qx)} ${r2(qy)} ${r2(e[0])} ${r2(e[1])}`,
      head: `${r2(tip[0])},${r2(tip[1])} ${r2(tip[0] - ux * hl - uy * hw)},${r2(tip[1] - uy * hl + ux * hw)} ${r2(tip[0] - ux * hl + uy * hw)},${r2(tip[1] - uy * hl - ux * hw)}`,
    };
  });
  const selCycles = cycles(perm).length;

  const cellFill = (v: number) => BOARD_COLORS[v];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => reset()}
      hint={en ? 'Select cells to color them. Select a table row or thumbnail to see that symmetry as a permutation of the cells.' : 'Pulsa las casillas para colorearlas. Pulsa una fila de la tabla o una miniatura para ver esa simetría como permutación de las casillas.'}
      controls={
        <>
          <Segmented label={en ? 'Board $n \\times n$' : 'Tablero $n \\times n$'} options={N_OPTS.map((v) => ({ value: v, label: `${v}×${v}` }))} value={String(n) as (typeof N_OPTS)[number]} onChange={(v) => reset(Number(v), k)} />
          <Segmented label={en ? 'Colors $k$' : 'Colores $k$'} options={K_OPTS.map((v) => ({ value: v, label: v }))} value={String(k) as (typeof K_OPTS)[number]} onChange={(v) => { setK(Number(v)); setCol((c) => c.map((x) => x % Number(v))); }} />
          <Segmented
            label={en ? 'Group' : 'Grupo'}
            options={[
              { value: 'D4', label: en ? '$D_4$: rotations and reflections' : '$D_4$: giros y reflexiones' },
              { value: 'C4', label: en ? '$C_4$: rotations only' : '$C_4$: solo giros' },
            ]}
            value={group}
            onChange={(v) => {
              setGroup(v as GroupKey);
              if (v === 'C4' && !D4.find((g) => g.key === selKey)?.rotation) setSelKey('r');
            }}
          />
          <ControlGroup>
            <Button
              onClick={() => {
                const g = rng(++seed.current);
                setCol(col.map(() => Math.floor(g.uniform() * k)));
              }}
            >
              {en ? 'Random coloring' : 'Coloración aleatoria'}
            </Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Orbit size (distinct thumbnails)' : 'Tamaño de la órbita (miniaturas distintas)'} value={String(distinct)} emphasis />
          <Readout label={en ? 'Stabilizer size (thumbnails matching the original)' : 'Tamaño del estabilizador (miniaturas iguales al original)'} value={String(stabSize)} />
          <Readout label="$|\operatorname{Orb}| \cdot |\operatorname{Estab}| = |G|$" value={`${distinct} · ${stabSize} = ${distinct * stabSize}`} tex={false} />
          <Readout label={en ? 'Distinct boards (Burnside)' : 'Tableros distintos (Burnside)'} value={`${total} / ${G.length} = ${orbits}`} emphasis />
          <Readout label={`${en ? 'Naive count' : 'Conteo ingenuo'} $k^{n^2}/|G|$`} value={`${k ** (n * n)} / ${G.length} = ${Number.isInteger(naive) ? naive : naive.toFixed(3)}`} />
        </>
      }
    >
      <div style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start', justifyContent: 'center' }}>
          {/* tablero principal con la simetría seleccionada */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', flex: '0 1 250px', minWidth: 0 }}>
            <svg viewBox={`0 0 ${B} ${B}`} role="img" aria-label={en ? `${n} by ${n} board with ${k} colors` : `Tablero ${n} por ${n} con ${k} colores`} style={{ width: '100%', maxWidth: B, height: 'auto', display: 'block', touchAction: 'manipulation' }}>
              {col.map((v, i) => (
                <rect
                  key={i}
                  x={r2(2 + (i % n) * cs)}
                  y={r2(2 + Math.floor(i / n) * cs)}
                  width={r2(cs - 2)}
                  height={r2(cs - 2)}
                  rx={4}
                  fill={cellFill(v)}
                  stroke="var(--line-strong)"
                  style={{ cursor: 'pointer' }}
                  onClick={() => toggle(i)}
                />
              ))}
              <g pointerEvents="none">
                {arrows.map((a) =>
                  a.fixed ? (
                    <circle key={a.i} cx={r2(center(a.i)[0])} cy={r2(center(a.i)[1])} r={r2(Math.max(3, cs * 0.07))} fill="var(--ink)" opacity={0.75} />
                  ) : (
                    <g key={a.i}>
                      <path d={a.d} fill="none" stroke="var(--viz-surface)" strokeWidth={4.5} opacity={0.75} strokeLinecap="round" />
                      <path d={a.d} fill="none" stroke="var(--ink)" strokeWidth={1.6} />
                      <polygon points={a.head} fill="var(--ink)" />
                    </g>
                  ),
                )}
              </g>
            </svg>
            <div style={{ font: '500 0.8rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'center', maxWidth: B }}>
              <RichText text={en ? `Arrows: $${selected.tex}$ (${symName(selected)}) moves each cell. There are ${selCycles} cycles, so it fixes $${k}^{${selCycles}} = ${k ** selCycles}$ colorings.` : `Flechas: $${selected.tex}$ (${selected.label}) mueve cada casilla. ${selCycles} ciclos, así que fija $${k}^{${selCycles}} = ${k ** selCycles}$ coloraciones.`} />
            </div>
          </div>
          {/* órbita */}
          <div style={{ flex: '1 1 300px', minWidth: 0 }}>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.35rem' }}>
              <RichText text={en ? 'The orbit: the board transformed by each element of $G$' : 'La órbita: el tablero transformado por cada elemento de $G$'} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${thumbsPerRow}, minmax(0, 1fr))`, gap: '0.5rem' }}>
              {G.map((g, gi) => {
                const im = images[gi];
                const isStab = stab[gi];
                const dup = !firstIdx[gi];
                const isSel = g.key === selected.key;
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => setSelKey(g.key)}
                    aria-label={`${symName(g)}${isStab ? (en ? ', leaves the board unchanged' : ', deja el tablero igual') : ''}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 2,
                      padding: '0.3rem 0.1rem',
                      minWidth: 0,
                      borderRadius: 8,
                      background: isSel ? 'var(--surface-2)' : 'transparent',
                      border: isStab ? '2px solid var(--accent)' : '1px solid var(--line)',
                      cursor: 'pointer',
                      opacity: dup && !isStab ? 0.5 : 1,
                    }}
                  >
                    <svg viewBox={`0 0 ${thumbW} ${thumbW}`} style={{ width: '100%', maxWidth: 76, height: 'auto', display: 'block' }} aria-hidden="true">
                      {im.map((v, i) => (
                        <rect key={i} x={r2(1 + (i % n) * tcs)} y={r2(1 + Math.floor(i / n) * tcs)} width={r2(tcs - 1)} height={r2(tcs - 1)} rx={2} fill={cellFill(v)} stroke="var(--line)" strokeWidth={0.6} />
                      ))}
                    </svg>
                    <span style={{ font: '500 0.78rem var(--font-sans)', color: 'var(--ink)' }}>
                      <Tex>{g.tex}</Tex>
                    </span>
                  </button>
                );
              })}
            </div>
            <div style={{ font: '400 0.75rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.3rem' }}>
              {en ? 'Colored border: the element leaves the board unchanged (it is in the stabilizer). Dimmed: repeated images.' : 'Borde de color: el elemento deja el tablero igual (está en el estabilizador). Atenuadas: imágenes repetidas.'}
            </div>
          </div>
        </div>
        {/* tabla de Burnside */}
        <div style={{ marginTop: '0.9rem', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', font: '400 0.82rem var(--font-sans)', color: 'var(--ink)', minWidth: 300 }}>
            <thead>
              <tr style={{ color: 'var(--ink-2)', textAlign: 'left' }}>
                <th style={th}>
                  <Tex>g</Tex>
                </th>
                <th style={th}>{en ? 'symmetry' : 'simetría'}</th>
                <th style={{ ...th, textAlign: 'right' }}>{en ? 'cell cycles' : 'ciclos en las casillas'}</th>
                <th style={{ ...th, textAlign: 'right' }}>{en ? 'fixed colorings' : 'coloraciones fijas'}</th>
                <th style={{ ...th, textAlign: 'center' }}>{en ? 'fixes yours?' : '¿fija la tuya?'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ g, c, fixed }, gi) => (
                <tr key={g.key} onClick={() => setSelKey(g.key)} style={{ cursor: 'pointer', background: g.key === selected.key ? 'var(--surface-2)' : undefined }}>
                  <td style={td}>
                    <Tex>{g.tex}</Tex>
                  </td>
                  <td style={{ ...td, color: 'var(--ink-2)' }}>{symName(g)}</td>
                  <td style={{ ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{c}</td>
                  <td style={{ ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    <Tex>{`${k}^{${c}} = ${fixed}`}</Tex>
                  </td>
                  <td style={{ ...td, textAlign: 'center', color: stab[gi] ? 'var(--accent)' : 'var(--ink-3)', fontWeight: 600 }}>{stab[gi] ? (en ? 'yes' : 'sí') : 'no'}</td>
                </tr>
              ))}
              <tr style={{ borderTop: '2px solid var(--line-strong)', fontWeight: 600 }}>
                <td style={td} colSpan={3}>
                  <RichText text={en ? 'Average over $G$ (number of orbits)' : 'Media sobre $G$ (número de órbitas)'} />
                </td>
                <td style={{ ...td, textAlign: 'right' }}>
                  <Tex>{`\\tfrac{${total}}{${G.length}} = ${orbits}`}</Tex>
                </td>
                <td style={{ ...td, textAlign: 'center' }}>{stabSize}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {!Number.isInteger(naive) && (
          <div style={{ marginTop: '0.5rem' }}>
            <Callout tone="warn">
              <RichText text={en ? `Dividing by $|G|$ gives ${naive.toFixed(3)}, which is not even an integer: not all orbits have ${G.length} elements. Boards with symmetry have smaller orbits.` : `Dividir entre $|G|$ da ${naive.toFixed(3)}, que ni siquiera es entero: las órbitas no tienen todas ${G.length} elementos. Los tableros con alguna simetría tienen órbitas más pequeñas.`} />
            </Callout>
          </div>
        )}
        {Number.isInteger(naive) && (
          <div style={{ marginTop: '0.5rem' }}>
            <Callout tone="info">
              <RichText text={en ? `Dividing by $|G|$ gives ${naive}, fewer than the ${orbits} actual orbits: symmetric boards have orbits smaller than ${G.length}, so division undercounts them.` : `Dividir entre $|G|$ da ${naive}, menos que las ${orbits} órbitas reales: los tableros con simetría tienen órbitas de menos de ${G.length} elementos y la división los infracuenta.`} />
            </Callout>
          </div>
        )}
      </div>
    </Widget>
  );
}

const th: React.CSSProperties = { padding: '0.3rem 0.4rem', borderBottom: '1px solid var(--line-strong)', fontWeight: 600, fontSize: '0.76rem' };
const td: React.CSSProperties = { padding: '0.25rem 0.4rem', borderBottom: '1px solid var(--line)' };
