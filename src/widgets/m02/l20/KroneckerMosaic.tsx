import { useMemo, useState } from 'react';
import { Widget, MatrixInput, Segmented, Select, ControlGroup, Readout, Callout, RichText, Legend, Plot, PointMark, Segment } from '@/widgets/kit';
import { useMounted, useElementWidth, kron, eigvals, cmul, cabs, trace, det, rank, nf, fmtCx, divFill, divInk, r2, type Mat, type Cx } from './lib';

/*
  El mosaico de Kronecker.
  Pregunta: ¿qué aspecto tiene A ⊗ B y por qué su espectro es el conjunto de productos λᵢμⱼ?
  A (2×2) y B (3×3) son editables. A ⊗ B se dibuja como un mosaico de copias de B, cada una escalada por una entrada aᵢⱼ;
  al pasar el puntero por un bloque se ilumina el aᵢⱼ que lo multiplica. Abajo, en el plano complejo, los productos λᵢμⱼ
  (anillos) caen exactamente sobre los autovalores de A ⊗ B calculados por separado (puntos). Con «B ⊗ A» se ve que el otro
  orden reordena las mismas entradas (una permutación simétrica) y conserva el espectro.
*/

type Order = 'AB' | 'BA';
type Preset = 'tri' | 'rot' | 'sing' | 'id';

const PRESETS: Record<Preset, { A: Mat; B: Mat }> = {
  tri: {
    A: [
      [2, 1],
      [0, -1],
    ],
    B: [
      [1, 0, 0],
      [1, 3, 0],
      [0, -1, 0.5],
    ],
  },
  rot: {
    A: [
      [0, -1],
      [1, 0],
    ],
    B: [
      [1, 0, 0],
      [1, 3, 0],
      [0, -1, 0.5],
    ],
  },
  sing: {
    A: [
      [1, 2],
      [0.5, 1],
    ],
    B: [
      [1, 0, 0],
      [1, 3, 0],
      [0, -1, 0.5],
    ],
  },
  id: {
    A: [
      [1, 0],
      [0, 1],
    ],
    B: [
      [1, 2, 0],
      [-1, 1, 0],
      [0, 1, 2],
    ],
  },
};

type Hover = { kind: 'cell'; r: number; c: number } | { kind: 'outer'; i: number; j: number } | null;

/** Interactivo de m02-l20: A ⊗ B como mosaico y su espectro como productos de espectros. */
export default function KroneckerMosaic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner en={locale === 'en'} /> : <div style={{ minHeight: 620 }} aria-busy="true" />;
}

function Inner({ en }: { en: boolean }) {
  const [A, setA] = useState<Mat>(PRESETS.tri.A);
  const [B, setB] = useState<Mat>(PRESETS.tri.B);
  const [order, setOrder] = useState<Order>('AB');
  const [preset, setPreset] = useState<Preset>('tri');
  const [hover, setHover] = useState<Hover>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>(560);

  // factor exterior (el que escala los bloques) e interior (el que se copia)
  const outer = order === 'AB' ? A : B;
  const inner = order === 'AB' ? B : A;
  const outerName = order === 'AB' ? 'A' : 'B';
  const innerName = order === 'AB' ? 'B' : 'A';
  const outerSym = order === 'AB' ? 'a' : 'b';
  const innerSym = order === 'AB' ? 'b' : 'a';
  const K = useMemo(() => kron(outer, inner), [outer, inner]);
  const m = outer.length;
  const p = inner.length;
  const N = m * p;

  const eigA = useMemo(() => eigvals(A), [A]);
  const eigB = useMemo(() => eigvals(B), [B]);
  const prods = useMemo(() => eigA.flatMap((l) => eigB.map((mu) => cmul(l, mu))), [eigA, eigB]);
  const eigK = useMemo(() => eigvals(K), [K]);
  const discrepancy = useMemo(() => {
    // emparejamiento voraz entre productos y autovalores calculados
    const used = new Array(eigK.length).fill(false);
    let worst = 0;
    for (const z of prods) {
      let bi = -1, bd = Infinity;
      eigK.forEach((w, k) => {
        if (used[k]) return;
        const d = cabs([z[0] - w[0], z[1] - w[1]]);
        if (d < bd) {
          bd = d;
          bi = k;
        }
      });
      if (bi >= 0) used[bi] = true;
      worst = Math.max(worst, bd);
    }
    return worst;
  }, [prods, eigK]);

  const vmax = Math.max(1, ...K.flat().map(Math.abs));
  const vmaxSmall = Math.max(1, ...A.flat().map(Math.abs), ...B.flat().map(Math.abs));

  // geometría del mosaico
  const wide = width >= 600;
  const gap = 5;
  const mosaicAvail = wide ? width - 220 : width - 8;
  const cell = Math.max(24, Math.min(46, Math.floor((mosaicAvail - gap * (m - 1)) / N)));
  const mosaicW = N * cell + gap * (m - 1);
  const smallCell = wide ? 30 : Math.max(24, Math.min(30, Math.floor((width - 70) / 5.5)));

  const hb = hover ? (hover.kind === 'cell' ? { i: Math.floor(hover.r / p), j: Math.floor(hover.c / p) } : { i: hover.i, j: hover.j }) : null;
  const hInner = hover && hover.kind === 'cell' ? { k: hover.r % p, l: hover.c % p } : null;

  const load = (pr: Preset) => {
    setPreset(pr);
    setA(PRESETS[pr].A.map((r) => r.slice()));
    setB(PRESETS[pr].B.map((r) => r.slice()));
  };

  const trK = trace(K);
  const detK = det(K);
  const detPred = det(A) ** B.length * det(B) ** A.length;
  const rA = rank(A), rB = rank(B), rK = rank(K);

  // plano complejo
  const all: Cx[] = [...eigA, ...eigB, ...prods, ...eigK];
  const L = Math.max(1.5, ...all.map((z) => Math.max(Math.abs(z[0]), Math.abs(z[1]) * 1.8))) * 1.15;

  const readCell = () => {
    if (!hover || hover.kind !== 'cell' || !hb || !hInner) return null;
    const a = outer[hb.i][hb.j], b = inner[hInner.k][hInner.l];
    return (
      <Readout
        label={`$(${outerName === 'A' ? '\\mat{A}\\otimes\\mat{B}' : '\\mat{B}\\otimes\\mat{A}'})_{${hover.r + 1},${hover.c + 1}} = ${outerSym}_{${hb.i + 1}${hb.j + 1}}\\,${innerSym}_{${hInner.k + 1}${hInner.l + 1}}$`}
        value={`${nf(a, 2, true)} · ${nf(b, 2, true)} = ${nf(a * b, 2, true)}`}
        emphasis
      />
    );
  };

  const smallGrid = (M: Mat, name: string, isOuter: boolean) => {
    const n = M.length;
    const s = smallCell;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <svg width={n * s + 2} height={n * s + 2} role="img" aria-label={`${en ? 'matrix' : 'matriz'} ${name}`} style={{ display: 'block' }}>
          {M.map((row, i) =>
            row.map((v, j) => {
              const lit = isOuter ? hb && hb.i === i && hb.j === j : hInner ? hInner.k === i && hInner.l === j : !!hb;
              const dim = isOuter && hb && !lit;
              return (
                <g
                  key={`${i}-${j}`}
                  onPointerEnter={isOuter ? () => setHover({ kind: 'outer', i, j }) : undefined}
                  onPointerLeave={isOuter ? () => setHover(null) : undefined}
                  style={{ cursor: isOuter ? 'pointer' : 'default' }}
                >
                  <rect x={1 + j * s + 1} y={1 + i * s + 1} width={s - 2} height={s - 2} rx={3} fill={divFill(v, vmaxSmall)} opacity={dim ? 0.4 : 1} stroke={lit ? 'var(--ink)' : 'none'} strokeWidth={2} />
                  <text x={1 + j * s + s / 2} y={1 + i * s + s / 2 + 4} textAnchor="middle" fontSize={11} fontFamily="var(--font-sans)" fill={divInk(v, vmaxSmall)} opacity={dim ? 0.5 : 1} style={{ pointerEvents: 'none' }}>
                    {nf(v, 2, true)}
                  </text>
                </g>
              );
            }),
          )}
        </svg>
        <RichText text={`$\\mat{${name}}$`} />
      </div>
    );
  };

  const off = (b: number) => b * (p * cell + gap);

  return (
    <Widget
      hint={en ? "Edit $\\mat{A}$ and $\\mat{B}$ (type or drag numbers). Hover over the mosaic or $\\mat{A}$ to see which entry scales each block." : "Edita $\\mat{A}$ y $\\mat{B}$ (escribe o arrastra los números). Pasa el puntero por el mosaico o por $\\mat{A}$ para ver qué entrada escala cada bloque."}
      onReset={() => {
        load('tri');
        setOrder('AB');
      }}
      controls={
        <>
          <Select
            label={en ? "Example" : "Ejemplo"}
            value={preset}
            onChange={(v) => load(v)}
            options={[
              { value: 'tri', label: en ? 'Triangular' : 'Triangulares' },
              { value: 'rot', label: en ? 'A: 90° rotation' : 'A: giro de 90°' },
              { value: 'sing', label: 'A singular' },
              { value: 'id', label: 'A = I' },
            ]}
          />
          <ControlGroup title={en ? "Factors" : "Factores"}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              <RichText text="$\mat{A}$ ($2\times 2$)" />
              <MatrixInput value={A} onChange={setA} step={0.5} digits={1} name="A" />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              <RichText text="$\mat{B}$ ($3\times 3$)" />
              <MatrixInput value={B} onChange={setB} step={0.5} digits={1} name="B" />
            </div>
          </ControlGroup>
          <Segmented
            label={en ? "Order" : "Orden"}
            value={order}
            onChange={setOrder}
            options={[
              { value: 'AB', label: 'A ⊗ B' },
              { value: 'BA', label: 'B ⊗ A' },
            ]}
          />
        </>
      }
      readouts={
        <>
          {readCell()}
          <Readout label={en ? "$\\tr(\\mat{A}\\otimes\\mat{B})$ and $\\tr\\mat{A}\\cdot\\tr\\mat{B}$" : "$\\tr(\\mat{A}\\otimes\\mat{B})$ y $\\tr\\mat{A}\\cdot\\tr\\mat{B}$"} value={`${nf(trK, 2, true)} ${en ? 'and' : 'y'} ${nf(trace(A) * trace(B), 2, true)}`} />
          <Readout label={en ? "$\\det(\\mat{A}\\otimes\\mat{B})$ and $(\\det\\mat{A})^3(\\det\\mat{B})^2$" : "$\\det(\\mat{A}\\otimes\\mat{B})$ y $(\\det\\mat{A})^3(\\det\\mat{B})^2$"} value={`${nf(detK, 2, true)} ${en ? 'and' : 'y'} ${nf(detPred, 2, true)}`} />
          <Readout label="$\rank$: $\mat{A}$, $\mat{B}$, $\mat{A}\otimes\mat{B}$" value={`${rA}, ${rB}, ${rK}`} />
          <Readout label={en ? "max. distance between $\\lambda_i\\mu_j$ and computed spectrum" : "máx. distancia entre $\\lambda_i\\mu_j$ y el espectro calculado"} value={discrepancy < 1e-6 ? '< 10⁻⁶' : nf(discrepancy, 6)} />
          <Callout tone={order === 'BA' ? 'info' : rK < N ? 'warn' : 'good'}>
            <RichText
              text={
                en ? (order === 'BA'
                  ? 'The same $36$ entries in another order: $\\mat{B}\\otimes\\mat{A} = \\mat{P}(\\mat{A}\\otimes\\mat{B})\\mat{P}\\T$ with $\\mat{P}$ a permutation, so the spectrum is unchanged.'
                  : rK < N
                    ? `$\\mat{A}\\otimes\\mat{B}$ is singular: $\\rank(\\mat{A}\\otimes\\mat{B}) = ${rA}\\cdot${rB} = ${rK}$. Each zero eigenvalue of a factor zeros every product containing it.`
                    : 'Rings (products $\\lambda_i\\mu_j$) coincide with points (directly computed eigenvalues of $\\mat{A}\\otimes\\mat{B}$).')
                : order === 'BA'
                  ? 'Mismas $36$ entradas en otro orden: $\\mat{B}\\otimes\\mat{A} = \\mat{P}(\\mat{A}\\otimes\\mat{B})\\mat{P}\\T$ con $\\mat{P}$ una permutación. Por eso el espectro no cambia.'
                  : rK < N
                    ? `$\\mat{A}\\otimes\\mat{B}$ es singular: $\\rank(\\mat{A}\\otimes\\mat{B}) = ${rA}\\cdot${rB} = ${rK}$. Cada autovalor nulo de un factor anula todos los productos en los que interviene.`
                    : 'Los anillos (productos $\\lambda_i\\mu_j$) caen sobre los puntos (autovalores de $\\mat{A}\\otimes\\mat{B}$ calculados directamente).'
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: wide ? 18 : 10, flexWrap: wide ? 'nowrap' : 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {smallGrid(outer, outerName, true)}
            <RichText text="$\otimes$" />
            {smallGrid(inner, innerName, false)}
            <RichText text="$=$" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <svg width={mosaicW + 4} height={mosaicW + 4} role="img" aria-label={`${en ? 'mosaic' : 'mosaico'} ${outerName} ⊗ ${innerName}`} style={{ display: 'block', touchAction: 'none' }} onPointerLeave={() => setHover(null)}>
              {outer.map((row, bi) =>
                row.map((_, bj) => {
                  const lit = hb && hb.i === bi && hb.j === bj;
                  return (
                    <rect
                      key={`blk-${bi}-${bj}`}
                      x={r2(off(bj) - 2)}
                      y={r2(off(bi) - 2)}
                      width={p * cell + 4}
                      height={p * cell + 4}
                      rx={5}
                      fill="none"
                      stroke={lit ? 'var(--ink)' : 'var(--line-strong)'}
                      strokeWidth={lit ? 2 : 1}
                      transform="translate(2 2)"
                    />
                  );
                }),
              )}
              {K.map((row, r) =>
                row.map((v, c) => {
                  const bi = Math.floor(r / p), bj = Math.floor(c / p);
                  const x = off(bj) + (c % p) * cell + 2;
                  const y = off(bi) + (r % p) * cell + 2;
                  const inBlock = hb && hb.i === bi && hb.j === bj;
                  const isCell = hover?.kind === 'cell' && hover.r === r && hover.c === c;
                  const dim = hb && !inBlock;
                  return (
                    <g key={`${r}-${c}`} onPointerEnter={() => setHover({ kind: 'cell', r, c })}>
                      <rect x={r2(x + 1)} y={r2(y + 1)} width={cell - 2} height={cell - 2} rx={3} fill={divFill(v, vmax)} opacity={dim ? 0.35 : 1} stroke={isCell ? 'var(--ink)' : 'none'} strokeWidth={2} />
                      {cell >= 26 && (
                        <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 4)} textAnchor="middle" fontSize={cell >= 36 ? 11.5 : 10} fontFamily="var(--font-sans)" fill={divInk(v, vmax)} opacity={dim ? 0.45 : 1} style={{ pointerEvents: 'none' }}>
                          {nf(v, 2, true)}
                        </text>
                      )}
                    </g>
                  );
                }),
              )}
            </svg>
            <RichText text={order === 'AB' ? (en ? '$\\mat{A}\\otimes\\mat{B} = [a_{ij}\\mat{B}]$, of size $6\\times 6$' : '$\\mat{A}\\otimes\\mat{B} = [a_{ij}\\mat{B}]$, de $6\\times 6$') : (en ? '$\\mat{B}\\otimes\\mat{A} = [b_{kl}\\mat{A}]$, of size $6\\times 6$' : '$\\mat{B}\\otimes\\mat{A} = [b_{kl}\\mat{A}]$, de $6\\times 6$')} />
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginBottom: 4, fontFamily: 'var(--font-sans)' }}>
            <RichText text={en ? "Spectra in the complex plane" : "Espectros en el plano complejo"} />
          </div>
          <Legend
            items={[
              { label: en ? 'eigenvalues $\\lambda_i$ of $\\mat{A}$' : 'autovalores $\\lambda_i$ de $\\mat{A}$', color: 'var(--viz-2)', kind: 'dot' },
              { label: en ? 'eigenvalues $\\mu_j$ of $\\mat{B}$' : 'autovalores $\\mu_j$ de $\\mat{B}$', color: 'var(--viz-3)', kind: 'dot' },
              { label: en ? 'products $\\lambda_i\\mu_j$' : 'productos $\\lambda_i\\mu_j$', color: 'var(--viz-5)', kind: 'dot' },
              { label: en ? 'computed spectrum of $\\mat{A}\\otimes\\mat{B}$' : 'espectro calculado de $\\mat{A}\\otimes\\mat{B}$', color: 'var(--ink)', kind: 'dot' },
            ]}
          />
          <Plot x={[-L, L]} y={[-L / 1.8, L / 1.8]} grid axes ticks height={240} ariaLabel={en ? "complex plane with spectra" : "plano complejo con los espectros"}>
            <Segment from={[-L, 0]} to={[L, 0]} color="var(--viz-axis)" width={1} />
            {prods.map((z, i) => (
              <PointMark key={`p${i}`} at={z} color="var(--viz-5)" r={10} hollow />
            ))}
            {eigA.map((z, i) => (
              <PointMark key={`a${i}`} at={z} color="var(--viz-2)" r={5} />
            ))}
            {eigB.map((z, i) => (
              <PointMark key={`b${i}`} at={z} color="var(--viz-3)" r={5} />
            ))}
            {eigK.map((z, i) => (
              <PointMark key={`k${i}`} at={z} color="var(--ink)" r={2.5} />
            ))}
          </Plot>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', lineHeight: 1.5 }}>
            <RichText text={`$\\lambda(\\mat{A})$: ${eigA.map((z) => fmtCx(z)).join(', ')}.   $\\mu(\\mat{B})$: ${eigB.map((z) => fmtCx(z)).join(', ')}`} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
