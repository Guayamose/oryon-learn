import { useState } from 'react';
import { Widget, Slider, Select, ControlGroup, Readout, Callout, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { klBits, num, px } from './lib';

/*
  Interactivo 4 de m07-l02: la regla de la cadena de la KL con tablas conjuntas 2×2.
  Pregunta: ¿de dónde sale la divergencia total entre dos distribuciones conjuntas?
  p y q se parametrizan como p(x) p(y|x): una marginal (α) y dos condicionales (β₁, β₂). La barra superior descompone
  D(p_XY‖q_XY) en D(p_X‖q_X) más el promedio ponderado por p(x) de las divergencias condicionales; la inferior es la
  suma directa celda a celda. Coinciden siempre. Marginalizar (olvidar Y) solo puede bajar la divergencia.
*/

interface Par {
  a: number; // P(X = 1)
  b1: number; // P(Y = 1 | X = 1)
  b2: number; // P(Y = 1 | X = 2)
}

type PresetKey = 'base' | 'indep' | 'marg' | 'cond';
const PRESETS: Record<PresetKey, { label: string; p: Par; q: Par }> = {
  base: { label: 'Punto de partida', p: { a: 0.6, b1: 0.8, b2: 0.3 }, q: { a: 0.4, b1: 0.6, b2: 0.5 } },
  indep: { label: 'Las dos independientes (β₁ = β₂)', p: { a: 0.6, b1: 0.7, b2: 0.7 }, q: { a: 0.3, b1: 0.4, b2: 0.4 } },
  marg: { label: 'Solo difiere la marginal de X', p: { a: 0.7, b1: 0.8, b2: 0.3 }, q: { a: 0.3, b1: 0.8, b2: 0.3 } },
  cond: { label: 'Solo difieren los condicionales', p: { a: 0.5, b1: 0.9, b2: 0.2 }, q: { a: 0.5, b1: 0.5, b2: 0.5 } },
};

const bern = (a: number) => [1 - a, a];
/** Tabla conjunta [x][y] con x, y ∈ {1, 2} (y = 1 ↔ probabilidad β). */
const joint = (P: Par) => [
  [P.a * P.b1, P.a * (1 - P.b1)],
  [(1 - P.a) * P.b2, (1 - P.a) * (1 - P.b2)],
];

const C_X = 'var(--viz-7)';
const C_1 = 'var(--viz-3)';
const C_2 = 'var(--viz-4)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

function Table({ T, x, y, size, color, name }: { T: number[][]; x: number; y: number; size: number; color: string; name: string }) {
  return (
    <g>
      <text x={px(x + size)} y={y - 8} textAnchor="middle" style={{ ...txt, fontSize: 13, fontStyle: 'italic', fill: 'var(--ink-2)', fontWeight: 600 }}>
        {name}
      </text>
      {T.map((row, i) =>
        row.map((v, j) => (
          <g key={`${i}${j}`}>
            <rect x={px(x + j * size)} y={px(y + i * size)} width={size - 2} height={size - 2} rx={5} fill={color} opacity={0.12 + 0.75 * v} />
            <text x={px(x + j * size + (size - 2) / 2)} y={px(y + i * size + (size - 2) / 2)} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fontSize: 12.5, fill: 'var(--ink)', fontWeight: 600 }}>
              {num(v, 2)}
            </text>
          </g>
        )),
      )}
      {[0, 1].map((j) => (
        <text key={`c${j}`} x={px(x + j * size + (size - 2) / 2)} y={y + 2 * size + 11} textAnchor="middle" style={txt}>
          y={j + 1}
        </text>
      ))}
      {[0, 1].map((i) => (
        <text key={`r${i}`} x={x - 6} y={px(y + i * size + (size - 2) / 2)} textAnchor="end" dominantBaseline="middle" style={txt}>
          x={i + 1}
        </text>
      ))}
    </g>
  );
}

export default function ChainRule({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState<Par>(PRESETS.base.p);
  const [q, setQ] = useState<Par>(PRESETS.base.q);
  const [preset, setPreset] = useState<PresetKey>('base');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const Pj = joint(p);
  const Qj = joint(q);
  const total = klBits(Pj.flat(), Qj.flat());
  const tX = klBits(bern(p.a), bern(q.a));
  const t1 = p.a * klBits(bern(p.b1), bern(q.b1));
  const t2 = (1 - p.a) * klBits(bern(p.b2), bern(q.b2));
  const sum = tX + t1 + t2;
  const dY = klBits([Pj[0][0] + Pj[1][0], Pj[0][1] + Pj[1][1]], [Qj[0][0] + Qj[1][0], Qj[0][1] + Qj[1][1]]);

  const cell = narrow ? 54 : 66;
  const gap = narrow ? 52 : 86;
  const tblW = 2 * cell;
  const totalW = 2 * tblW + gap;
  const x0 = Math.max(46, (w - totalW) / 2 + 10);
  const yT = 30;
  const barY = yT + 2 * cell + 44;
  const barX = 18;
  const barW = w - 2 * barX;
  const scale = Math.max(0.5, Math.ceil(Math.max(total, 0.001) * 1.15 * 2) / 2);
  const bx = (v: number) => (v / scale) * barW;
  const H = barY + (narrow ? 142 : 118);

  const parts = [
    { v: tX, c: C_X, k: en ? 'X marginal' : 'marginal de X' },
    { v: t1, c: C_1, k: en ? 'conditional, x = 1' : 'condicional, x = 1' },
    { v: t2, c: C_2, k: en ? 'conditional, x = 2' : 'condicional, x = 2' },
  ];
  let acc = 0;

  const set = (who: 'p' | 'q', k: keyof Par) => (v: number) => (who === 'p' ? setP((o) => ({ ...o, [k]: v })) : setQ((o) => ({ ...o, [k]: v })));

  const status = (() => {
    if (total < 0.003) return { tone: 'good' as const, text: en ? 'The joint distributions match: all three terms are 0.' : 'Las dos conjuntas coinciden: los tres términos son 0.' };
    if (Math.abs(p.b1 - p.b2) < 0.005 && Math.abs(q.b1 - q.b2) < 0.005)
      return { tone: 'info' as const, text: en ? 'With $\\beta_1 = \\beta_2$ in both, $X$ and $Y$ are independent under $p$ and $q$. Conditionals no longer depend on $x$, and total divergence is the sum for $X$ and $Y$.' : 'Con $\\beta_1 = \\beta_2$ en las dos, $X$ e $Y$ son independientes en $p$ y en $q$. Los condicionales ya no dependen de $x$ y la divergencia total es la de $X$ más la de $Y$.' };
    if (dY < total - 0.005) return { tone: 'info' as const, text: en ? 'Marginalizing over $Y$ loses divergence: $\\KL(p_Y\\,\\|\\,q_Y) < \\KL(p_{XY}\\,\\|\\,q_{XY})$.' : 'Marginalizar sobre $Y$ pierde divergencia: $\\KL(p_Y\\,\\|\\,q_Y) < \\KL(p_{XY}\\,\\|\\,q_{XY})$.' };
    return { tone: 'info' as const, text: en ? 'The upper bar (chain rule) and lower bar (cell-by-cell sum) measure the same quantity.' : 'La barra superior (regla de la cadena) y la inferior (suma celda a celda) miden lo mismo.' };
  })();

  const sliders = (who: 'p' | 'q') => {
    const P = who === 'p' ? p : q;
    const col = who === 'p' ? 'var(--viz-1)' : 'var(--viz-2)';
    return (
      <ControlGroup title={en ? `Distribution ${who}` : `Distribución ${who}`}>
        <Slider label={`$${who}(x{=}1)$`} value={P.a} min={0.02} max={0.98} step={0.01} onChange={set(who, 'a')} color={col} />
        <Slider label={`$${who}(y{=}1 \\mid x{=}1)$`} value={P.b1} min={0.02} max={0.98} step={0.01} onChange={set(who, 'b1')} color={col} />
        <Slider label={`$${who}(y{=}1 \\mid x{=}2)$`} value={P.b2} min={0.02} max={0.98} step={0.01} onChange={set(who, 'b2')} color={col} />
      </ControlGroup>
    );
  };

  return (
    <Widget locale={locale}
      onReset={() => {
        setP(PRESETS.base.p);
        setQ(PRESETS.base.q);
        setPreset('base');
      }}
      hint={en ? 'Move the probabilities: $p(x, y) = p(x)\\,p(y \\mid x)$. The upper bar decomposes divergence; the lower sums it cell by cell.' : 'Mueve las probabilidades: $p(x, y) = p(x)\\,p(y \\mid x)$. La barra de arriba descompone la divergencia; la de abajo la suma celda a celda.'}
      controls={
        <>
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ base: 'Starting point', indep: 'Both independent (β₁ = β₂)', marg: 'Only X marginals differ', cond: 'Only conditionals differ' } as const)[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setPreset(k);
              setP(PRESETS[k].p);
              setQ(PRESETS[k].q);
            }}
          />
          {sliders('p')}
          {sliders('q')}
        </>
      }
      readouts={
        <>
          <Readout label="$\KL(p_{XY}\,\|\,q_{XY})$" value={`${num(total, 4)} bits`} emphasis />
          <Readout label="$\KL(p_X\,\|\,q_X)$" value={`${num(tX, 4)} bits`} color={C_X} />
          <Readout label={en ? 'Conditional average' : 'Promedio condicional'} value={`${num(t1 + t2, 4)} bits`} color={C_1} />
          <Readout label={en ? '$\\KL(p_Y\\,\\|\\,q_Y)$ ($Y$ marginal)' : '$\\KL(p_Y\\,\\|\\,q_Y)$ (marginal de $Y$)'} value={`${num(dY, 4)} bits`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? 'Joint tables of p and q and chain-rule decomposition of divergence' : 'Tablas conjuntas de p y q y descomposición de la divergencia por la regla de la cadena'} style={{ display: 'block', maxWidth: '100%' }}>
          <Table T={Pj} x={x0} y={yT} size={cell} color="var(--viz-1)" name="p(x, y)" />
          <Table T={Qj} x={x0 + tblW + gap} y={yT} size={cell} color="var(--viz-2)" name="q(x, y)" />
          {/* barra de la regla de la cadena */}
          <text x={barX} y={barY - 10} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Chain rule' : 'Regla de la cadena'}
          </text>
          <rect x={barX} y={barY} width={barW} height={26} rx={5} fill="var(--surface-sunken)" />
          {parts.map((s, i) => {
            const x = barX + bx(acc);
            const wd = bx(s.v);
            acc += s.v;
            return (
              <g key={i}>
                <rect x={px(x)} y={barY} width={px(Math.max(0, wd))} height={26} fill={s.c} opacity={0.9} rx={i === 0 ? 5 : 0} />
                {wd > 40 && (
                  <text x={px(x + wd / 2)} y={barY + 13.5} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fill: 'var(--on-accent)', fontWeight: 700 }}>
                    {num(s.v, 3)}
                  </text>
                )}
              </g>
            );
          })}
          {/* barra de la suma directa */}
          <text x={barX} y={barY + 52} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Cell-by-cell sum' : 'Suma celda a celda'}, Σ p(x, y) log₂ p(x, y)/q(x, y)
          </text>
          <rect x={barX} y={barY + 60} width={barW} height={26} rx={5} fill="var(--surface-sunken)" />
          <rect x={barX} y={barY + 60} width={px(Math.max(0, bx(total)))} height={26} rx={5} fill="var(--ink-2)" opacity={0.85} />
          {bx(total) > 40 && (
            <text x={px(barX + bx(total) / 2)} y={barY + 73.5} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fill: 'var(--surface)', fontWeight: 700 }}>
              {num(total, 3)}
            </text>
          )}
          {/* leyenda */}
          <g transform={`translate(${barX} ${barY + 100})`}>
            {parts.map((s, i) => {
              const xs = [0, 106, 244];
              return (
                <g key={i} transform={`translate(${narrow ? (i % 2) * 130 : xs[i]} ${narrow ? Math.floor(i / 2) * 16 : 0})`}>
                  <rect width={10} height={10} rx={2} y={-5} fill={s.c} />
                  <text x={15} dominantBaseline="middle" style={{ ...txt, fill: 'var(--ink-2)' }}>
                    {s.k}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
        <div style={{ font: '400 0.78rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0 0.25rem' }}>
          <RichText text={Math.abs(total - sum) < 1e-9 ? (en ? 'The bars match: the difference is only floating-point rounding (less than $10^{-9}$ bits).' : 'Las dos barras coinciden: la diferencia es solo redondeo de coma flotante (menos de $10^{-9}$ bits).') : (en ? 'The bars differ: this should not happen.' : 'Las dos barras difieren: no debería ocurrir.')} />
        </div>
      </div>
    </Widget>
  );
}
