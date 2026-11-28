import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Readout, Legend, RichText, Button, Callout, rng } from '@/widgets/kit';
import { SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, f2, COL } from './lib';

/*
  Interactivo 3 de m05-l24: aliasing en un factorial fraccionado 2^(4−1).
  Pregunta: si solo hago 8 de las 16 corridas de un 2⁴, ¿qué estoy midiendo realmente con cada contraste?
  Cuatro factores A, B, C, D con codificación ±1 (bit 1 = A, 2 = B, 4 = C, 8 = D). Se corre la media fracción D = (palabra de A, B, C).
  Relación definidora: I = D·(palabra). Cada contraste mide una suma de efectos (su clase de alias): l_w = Σ_{v ∈ w·{I, dw}} θ_v.
  Modelo verdadero: y = 50 + Σ_v (θ_v/2) χ_v + σ ε, con efectos principales fijos y UNA interacción de dos factores elegida.
  Estimador de un contraste: l_w = (1/4) Σ_r χ_w(r) y_r (con 8 corridas), de esperanza Σ de la clase y varianza σ²/2.
*/

const MAIN_TRUE: Record<number, number> = { 1: 6, 2: -4, 4: 0, 8: 3 };
const GENS: Record<string, { label: string; word: number }> = {
  ABC: { label: 'D = ABC', word: 7 },
  AB: { label: 'D = AB', word: 3 },
  AC: { label: 'D = AC', word: 5 },
  BC: { label: 'D = BC', word: 6 },
};
const INTERACTIONS = [
  { value: '3', label: 'AB' },
  { value: '5', label: 'AC' },
  { value: '9', label: 'AD' },
  { value: '6', label: 'BC' },
  { value: '10', label: 'BD' },
  { value: '12', label: 'CD' },
];
const LETTERS = ['A', 'B', 'C', 'D'];
const nameOf = (w: number) => (w === 0 ? 'I' : LETTERS.filter((_, i) => w & (1 << i)).join(''));
const popc = (w: number) => LETTERS.filter((_, i) => w & (1 << i)).length;
const DEFAULTS = { gen: 'AB', inter: '10', size: 8, sigma: 1 };

export default function FractionalAliasing({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [gen, setGen] = useState(DEFAULTS.gen);
  const [inter, setInter] = useState(DEFAULTS.inter);
  const [size, setSize] = useState(DEFAULTS.size);
  const [sigma, setSigma] = useState(DEFAULTS.sigma);
  const [seed, setSeed] = useState(0);
  const [ref, wA] = useWidth<HTMLDivElement>(560, 260);

  const word = GENS[gen].word;
  const dw = 8 | word; // palabra definidora (incluye D)
  const iw = Number(inter);

  const d = useMemo(() => {
    /* 8 corridas: factorial completo en A, B, C (A varía más rápido) y D = producto */
    const runs = Array.from({ length: 8 }, (_, r) => {
      const a = r & 1 ? 1 : -1;
      const b = r & 2 ? 1 : -1;
      const c = r & 4 ? 1 : -1;
      const x = [a, b, c, 0];
      const prod = (w: number) => [0, 1, 2].reduce((p, i) => (w & (1 << i) ? p * x[i] : p), 1);
      x[3] = prod(word);
      return x;
    });
    const chi = (r: number, w: number) => LETTERS.reduce((p, _, i) => (w & (1 << i) ? p * runs[r][i] : p), 1);
    const theta = new Array(16).fill(0);
    Object.entries(MAIN_TRUE).forEach(([k, v]) => (theta[Number(k)] = v));
    theta[iw] = size;
    const z = rng(240 + seed * 7);
    const noise = runs.map(() => z.normal());
    const y = runs.map((_, r) => {
      let v = 50;
      for (let w = 1; w < 16; w++) v += (theta[w] / 2) * chi(r, w);
      return v + sigma * noise[r];
    });
    /* clases de alias: w ~ w xor dw; el propio dw se confunde con la media */
    const seen = new Set<number>();
    const classes: { rep: number; members: number[]; est: number; truth: number }[] = [];
    for (let w = 1; w < 16; w++) {
      if (w === dw) continue;
      const mate = w ^ dw;
      const key = Math.min(w, mate);
      if (seen.has(key)) continue;
      seen.add(key);
      const members = [w, mate].sort((p, q) => popc(p) - popc(q) || p - q);
      const rep = members[0];
      let est = 0;
      for (let r = 0; r < 8; r++) est += chi(r, rep) * y[r];
      est /= 4;
      classes.push({ rep, members, est, truth: members.reduce((s, v) => s + theta[v], 0) });
    }
    classes.sort((p, q) => popc(p.rep) - popc(q.rep) || p.rep - q.rep);
    return { runs, y, classes, theta };
  }, [word, dw, iw, size, sigma, seed]);

  const resolution = popc(dw);
  const roman = ['', '', '', 'III', 'IV'][resolution];
  const classOf = (w: number) => d.classes.find((c) => c.members.includes(w))!;
  const mainRows = [1, 2, 4, 8].map((w) => ({ w, c: classOf(w) }));
  const contaminated = mainRows.filter(({ w, c }) => Math.abs(c.truth - MAIN_TRUE[w]) > 1e-9);
  const iClass = classOf(iw);
  /* interacciones de dos factores que son alias de algún efecto principal (solo existen con resolución III) */
  const riskyInter = INTERACTIONS.map((q) => Number(q.value))
    .filter((w) => popc(w ^ dw) === 1)
    .map(nameOf);

  /* gráfico de barras horizontales */
  const rowH = narrow ? 30 : 34;
  const mL = narrow ? 112 : 142;
  const hB = d.classes.length * rowH + 40;
  const vmax = Math.max(12, ...d.classes.map((c) => Math.abs(c.est)), ...d.classes.map((c) => Math.abs(c.truth))) * 1.1;
  const sx = scaleOf(-vmax, vmax, mL, wA - 12);

  const verdict = en
    ? contaminated.length > 0
      ? { tone: 'warn' as const, text: `**Contamination.** With generator ${GENS[gen].label} (resolution ${roman}), the contrast of ${contaminated.map(({ w }) => nameOf(w)).join(', ')} measures ${contaminated.map(({ c }) => c.members.map(nameOf).join(' + ')).join('; ')}. Real interaction ${nameOf(iw)} = ${f2(size, 1)} enters a main effect, biasing it by ${f2(contaminated[0].c.truth - MAIN_TRUE[contaminated[0].w], 1)}.` }
      : { tone: 'good' as const, text: Math.abs(size) < 1e-9
          ? `**No real interaction.** With all interactions zero, each main-effect contrast measures that effect. Change interaction ${nameOf(iw)} to see the problem.`
          : resolution >= 4
            ? `**Clean main effects.** Interaction ${nameOf(iw)} falls in class {${iClass.members.map(nameOf).join(', ')}} and contaminates only interaction ${nameOf(iClass.members.find((m) => m !== iw)!)}. Resolution ${roman} guarantees that main effects are confounded only with interactions of three or more factors.`
            : `**Clean by luck.** Interaction ${nameOf(iw)} falls in class {${iClass.members.map(nameOf).join(', ')}} and affects no main effect, but resolution ${roman} does not guarantee this: ${riskyInter.join(', ')} would contaminate one.` }
    :
    contaminated.length > 0
      ? {
          tone: 'warn' as const,
          text: `**Contaminación.** Con generador ${GENS[gen].label} (resolución ${roman}), el contraste de ${contaminated.map(({ w }) => nameOf(w)).join(', ')} mide ${contaminated.map(({ c }) => c.members.map(nameOf).join(' + ')).join('; ')}. La interacción real ${nameOf(iw)} = ${f2(size, 1)} se cuela en un efecto principal: lo estimas con un sesgo de ${f2(contaminated[0].c.truth - MAIN_TRUE[contaminated[0].w], 1)}.`,
        }
      : {
          tone: 'good' as const,
          text:
            Math.abs(size) < 1e-9
              ? `**Sin interacción real.** Con todas las interacciones nulas, cada contraste de un efecto principal mide ese efecto: la fracción no paga nada. El problema aparece en cuanto la interacción ${nameOf(iw)} deja de ser cero; mueve su tamaño.`
              : resolution >= 4
              ? `**Efectos principales limpios.** La interacción ${nameOf(iw)} cae en la clase {${iClass.members.map(nameOf).join(', ')}}: contamina solo a la interacción ${nameOf(iClass.members.find((m) => m !== iw)!)}. Es lo que garantiza la resolución ${roman}: los efectos principales solo se confunden con interacciones de tres factores o más.`
              : `**Limpios por suerte.** La interacción ${nameOf(iw)} cae en la clase {${iClass.members.map(nameOf).join(', ')}} y no toca a ningún efecto principal, pero la resolución ${roman} no lo garantiza: si la interacción real fuera ${riskyInter.join(', ')}, contaminaría a un efecto principal.`,
        };

  const cell = (v: number) => (v > 0 ? '+' : '−');
  const th = { fontSize: '0.74rem', color: 'var(--ink-2)', fontWeight: 600, textAlign: 'center' as const, padding: '0.12rem 0.3rem' };
  const td = { fontVariantNumeric: 'tabular-nums' as const, textAlign: 'center' as const, padding: '0.12rem 0.3rem', fontSize: '0.8rem' };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setGen(DEFAULTS.gen);
        setInter(DEFAULTS.inter);
        setSize(DEFAULTS.size);
        setSigma(DEFAULTS.sigma);
        setSeed(0);
      }}
      hint={en ? 'Initially: resolution III and real BD interaction of size 8. Change the generator to D = ABC (resolution IV) and main-effect contamination disappears; choose another interaction and see what it contaminates.' : 'Estado inicial: resolución III y una interacción real BD de tamaño 8. Cambia el generador a D = ABC (resolución IV) y la contaminación se va de los efectos principales; elige otra interacción y mira a quién ensucia.'}
      controls={
        <>
          <Segmented label={en ? 'Fraction generator' : 'Generador de la fracción'} value={gen} onChange={setGen} options={Object.entries(GENS).map(([k, v]) => ({ value: k, label: v.label }))} />
          <Select label={en ? 'Nonzero real interaction' : 'Interacción real distinta de cero'} value={inter} onChange={setInter} options={INTERACTIONS} />
          <Slider label={en ? 'Interaction size' : 'Tamaño de esa interacción'} value={size} min={-12} max={12} step={0.5} onChange={setSize} format={(v) => f2(v, 1)} />
          <Slider label={en ? 'Noise $\\sigma$' : 'Ruido $\\sigma$'} value={sigma} min={0} max={4} step={0.25} onChange={setSigma} format={(v) => v.toFixed(2)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other noise' : 'Otro ruido'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Defining relation' : 'Relación definidora'} value={`I = ${nameOf(dw)}`} />
          <Readout label={en ? 'Resolution | runs | estimable effects' : 'Resolución | corridas | efectos estimables'} value={en ? `${roman} | 8 of 16 | 7 + mean` : `${roman} | 8 de 16 | 7 + media`} emphasis={resolution === 3} />
          <Readout label={en ? 'Aliases of A | B' : 'Alias de A | de B'} value={`${classOf(1).members.map(nameOf).join(' + ')} | ${classOf(2).members.map(nameOf).join(' + ')}`} />
          <Readout label={en ? 'A contrast: estimated | true main effect' : 'Contraste de A: estimado | efecto principal verdadero'} value={`${f2(classOf(1).est, 2)} | ${f2(MAIN_TRUE[1], 1)}`} emphasis={Math.abs(classOf(1).truth - MAIN_TRUE[1]) > 1e-9} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 0.62)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Design table ${GENS[gen].label}: 8 runs` : `Tabla de diseño ${GENS[gen].label}: 8 corridas`} />
          </div>
          <table style={{ borderCollapse: 'collapse', width: '100%', maxWidth: 330 }} aria-label={en ? 'Fractional factorial design table' : 'Tabla de diseño del factorial fraccionado'}>
            <thead>
              <tr>
                <th style={th}>{en ? 'run' : 'corrida'}</th>
                {LETTERS.map((l) => (
                  <th key={l} style={{ ...th, color: l === 'D' ? COL.res : 'var(--ink-2)' }}>
                    {l}
                  </th>
                ))}
                <th style={th}>y</th>
              </tr>
            </thead>
            <tbody>
              {d.runs.map((x, r) => (
                <tr key={r} style={{ borderTop: '1px solid var(--viz-grid)' }}>
                  <td style={td}>{r + 1}</td>
                  {x.map((v, i) => (
                    <td key={i} style={{ ...td, fontWeight: 700, color: i === 3 ? COL.res : v > 0 ? COL.trt : COL.ctrl }}>
                      {cell(v)}
                    </td>
                  ))}
                  <td style={td}>{f2(d.y[r], 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: '0.76rem', color: 'var(--ink-2)', marginTop: '0.3rem' }}>
            <RichText text={en ? `Column D (magenta) is the product of columns ${nameOf(word).split('').join(' and ')}: it is therefore not independent of them.` : `La columna D (magenta) es el producto de las columnas de ${nameOf(word).split('').join(' y ')}: por eso no es independiente de ellas.`} />
          </div>
        </div>
        <div ref={ref} style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'What each contrast measures (bar) versus the target (diamond: true main effect)' : 'Lo que mide cada contraste (barra) frente a lo que quisieras medir (rombo: efecto principal verdadero)'} />
          </div>
          <svg viewBox={`0 0 ${wA} ${hB}`} width={wA} height={hB} role="img" aria-label={en ? 'Seven contrast estimates and their aliases' : 'Estimaciones de los siete contrastes y sus alias'} style={{ display: 'block', maxWidth: '100%' }}>
            {linearTicks(-vmax, vmax, 6).map((t, i) => (
              <g key={i}>
                <line x1={sx(t.v)} x2={sx(t.v)} y1={4} y2={hB - 26} stroke="var(--viz-grid)" />
                <text x={sx(t.v)} y={hB - 11} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)' }}>
                  {t.label}
                </text>
              </g>
            ))}
            <line x1={sx(0)} x2={sx(0)} y1={4} y2={hB - 26} stroke="var(--ink-2)" strokeWidth={1.4} />
            {d.classes.map((c, k) => {
              const yc = 6 + k * rowH + rowH / 2;
              const isMain = popc(c.rep) === 1;
              const bad = isMain && Math.abs(c.truth - MAIN_TRUE[c.rep]) > 1e-9;
              const aliasInter = c.members.includes(iw);
              const col = bad ? COL.bad : isMain ? COL.ctrl : aliasInter ? COL.trt : COL.alt;
              return (
                <g key={c.rep}>
                  <rect x={Math.min(sx(0), sx(c.est))} y={yc - 9} width={Math.abs(sx(c.est) - sx(0))} height={18} fill={col} fillOpacity={0.78} rx={2} />
                  {isMain && <path d={`M${sx(MAIN_TRUE[c.rep])},${yc - 8}l7,8l-7,8l-7,-8z`} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1.2} />}
                  <text x={mL - 8} y={yc + 4} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: narrow ? 10.5 : 11.5, fontWeight: 600, fill: bad ? COL.bad : 'var(--ink)' }}>
                    {`ℓ${nameOf(c.rep)} = ${c.members.map(nameOf).join(' + ')}`}
                  </text>
                  <SvgText x={c.est >= 0 ? sx(c.est) + 5 : sx(c.est) - 5} y={yc - 11} anchor={c.est >= 0 ? 'start' : 'end'} size={10} color="var(--ink-2)">
                    {f2(c.est, 1)}
                  </SvgText>
                </g>
              );
            })}
          </svg>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'clean main effect' : 'efecto principal limpio', color: COL.ctrl, kind: 'area' },
                { label: en ? 'contaminated main effect' : 'efecto principal contaminado', color: COL.bad, kind: 'area' },
                { label: en ? 'class with real interaction' : 'clase con la interacción real', color: COL.trt, kind: 'area' },
                { label: en ? 'other contrasts (interactions)' : 'otros contrastes (interacciones)', color: COL.alt, kind: 'area' },
                { label: en ? 'true main effect' : 'efecto principal verdadero', color: 'var(--ink)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
