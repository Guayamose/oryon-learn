import { useId, useState, type ReactElement } from 'react';
import { Widget, Select, Slider, Readout, Legend, Callout, RichText, useNarrow } from '@/widgets/kit';
import { atoms, makeXyz, r2, f2, sgn, type SystemKey } from './lib';

/*
  Interactivo 2 de m07-l03: sinergia, el XOR rompe los diagramas de Venn.
  Pregunta: ¿puede una región del diagrama de información de tres variables ser negativa? ¿Qué significa?
  Cuatro sistemas de tres bits (XOR, AND, cadena de Markov, causa común) con un parámetro de ruido ε.
  Izquierda: el diagrama de tres círculos con las siete regiones (átomos de información); solo la central
  puede ser negativa. Derecha: lo que cada medida «ve» de Z: I(X;Z), I(Y;Z), su suma y I(X,Y;Z).
  Estado inicial: XOR sin ruido, el caso extremo (región central de −1 bit).
*/

const COL_ENT = 'var(--viz-1)'; // H(· | resto)
const COL_PAIR = 'var(--viz-3)'; // I(· ; · | resto)
const COL_POS = 'var(--viz-7)'; // centro positivo
const COL_NEG = 'var(--viz-8)'; // centro negativo

const SYSTEMS: { value: SystemKey; label: string; desc: string }[] = [
  { value: 'xor', label: 'XOR: Z = X ⊕ Y', desc: '$X, Y$ son bits uniformes e independientes y $Z = X \\oplus Y$, volteado con probabilidad $\\varepsilon$.' },
  { value: 'and', label: 'AND (colisionador): Z = X ∧ Y', desc: '$X, Y$ son bits uniformes e independientes y $Z = X \\wedge Y$, volteado con probabilidad $\\varepsilon$.' },
  { value: 'cadena', label: 'Cadena de Markov: X → Y → Z', desc: '$X$ es un bit uniforme; $Y$ es $X$ volteado con probabilidad $\\varepsilon$ y $Z$ es $Y$ volteado con probabilidad $\\varepsilon$.' },
  { value: 'causa', label: 'Causa común: X ← Z → Y', desc: '$Z$ es un bit uniforme; $X$ e $Y$ son copias de $Z$ volteadas, cada una, con probabilidad $\\varepsilon$.' },
];

// círculos del diagrama
const VW = 340;
const VH = 304;
const R = 76;
const CX = 170;
const CYY = 160;
const CEN = {
  x: [CX - 40, CYY - 23],
  y: [CX + 40, CYY - 23],
  z: [CX, CYY + 46],
} as const;

const REG = {
  ax: [CX - 52.8, CYY - 30.5],
  ay: [CX + 52.8, CYY - 30.5],
  az: [CX, CYY + 61],
  axy: [CX, CYY - 56],
  axz: [CX - 50.2, CYY + 29],
  ayz: [CX + 50.2, CYY + 29],
  c: [CX, CYY - 1],
} as const;

export default function XorSynergy({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const uid = useId().replace(/:/g, '');
  const [sys, setSys] = useState<SystemKey>('xor');
  const [eps, setEps] = useState(0);

  const P = makeXyz(sys, eps);
  const A = atoms(P);
  const synergy = -A.c;
  const desc = en ? ({ xor: '$X, Y$ are independent uniform bits and $Z = X \\oplus Y$, flipped with probability $\\varepsilon$.', and: '$X, Y$ are independent uniform bits and $Z = X \\wedge Y$, flipped with probability $\\varepsilon$.', cadena: '$X$ is a uniform bit; $Y$ is $X$ flipped with probability $\\varepsilon$ and $Z$ is $Y$ flipped with probability $\\varepsilon$.', causa: '$Z$ is a uniform bit; $X$ and $Y$ are copies of $Z$, each flipped with probability $\\varepsilon$.' } as const)[sys] : SYSTEMS.find((s) => s.value === sys)!.desc;

  const msg =
    A.c < -0.005
      ? {
          tone: 'warn' as const,
          text: en ? `The central region is $I(X;Y;Z) = ${f2(A.c, 2)}$ bits: negative. Together $X$ and $Y$ reveal ${f2(synergy, 2)} bits more about $Z$ than the sum of their separate contributions. Conditioning on $Z$ creates dependence: $I(X;Y) = ${f2(A.Ixy, 2)}$ but $I(X;Y\\mid Z) = ${f2(A.axy, 2)}$.` : `La región central vale $I(X;Y;Z) = ${f2(A.c, 2)}$ bits: es negativa. $X$ e $Y$ juntas dicen sobre $Z$ ${f2(synergy, 2)} bits más que la suma de lo que dicen por separado. Condicionar en $Z$ crea dependencia: $I(X;Y) = ${f2(A.Ixy, 2)}$ pero $I(X;Y\\mid Z) = ${f2(A.axy, 2)}$.`,
        }
      : A.c > 0.005
        ? {
            tone: 'good' as const,
            text: en ? `The central region is $I(X;Y;Z) = ${f2(A.c, 2)}$ bits: redundancy. What $X$ and $Y$ reveal about $Z$ overlaps, and conditioning on $Z$ reduces dependence: $I(X;Y) = ${f2(A.Ixy, 2)}$ and $I(X;Y\\mid Z) = ${f2(A.axy, 2)}$.` : `La región central vale $I(X;Y;Z) = ${f2(A.c, 2)}$ bits: redundancia. Lo que $X$ e $Y$ dicen sobre $Z$ se solapa, y condicionar en $Z$ reduce la dependencia: $I(X;Y) = ${f2(A.Ixy, 2)}$ y $I(X;Y\\mid Z) = ${f2(A.axy, 2)}$.`,
          }
        : { tone: 'info' as const, text: en ? 'The central region is zero: the information $X$ and $Y$ provide about $Z$ adds exactly, without redundancy or synergy.' : 'La región central es cero: lo que $X$ e $Y$ aportan sobre $Z$ se suma exactamente, sin redundancia ni sinergia.' };

  const regionFill = (v: number, kind: 'ent' | 'pair' | 'c') => {
    if (kind === 'c') return v < 0 ? COL_NEG : COL_POS;
    return kind === 'ent' ? COL_ENT : COL_PAIR;
  };
  const alpha = (v: number) => (Math.abs(v) < 0.004 ? 0.05 : Math.min(0.78, 0.16 + 0.62 * Math.min(1, Math.abs(v))));

  const id = (s: string) => `${s}-${uid}`;
  const Rg = (cx: number, cy: number, r = R) => <circle cx={cx} cy={cy} r={r} />;

  // zonas: [clave, valor, tipo, nombre, anidamiento de recortes y máscaras]
  const regions: { k: keyof typeof REG; v: number; kind: 'ent' | 'pair' | 'c'; name: string; clips: string[]; masks: string[] }[] = [
    { k: 'ax', v: A.ax, kind: 'ent', name: 'H(X|YZ)', clips: ['x'], masks: ['y', 'z'] },
    { k: 'ay', v: A.ay, kind: 'ent', name: 'H(Y|XZ)', clips: ['y'], masks: ['x', 'z'] },
    { k: 'az', v: A.az, kind: 'ent', name: 'H(Z|XY)', clips: ['z'], masks: ['x', 'y'] },
    { k: 'axy', v: A.axy, kind: 'pair', name: 'I(X;Y|Z)', clips: ['x', 'y'], masks: ['z'] },
    { k: 'axz', v: A.axz, kind: 'pair', name: 'I(X;Z|Y)', clips: ['x', 'z'], masks: ['y'] },
    { k: 'ayz', v: A.ayz, kind: 'pair', name: 'I(Y;Z|X)', clips: ['y', 'z'], masks: ['x'] },
    { k: 'c', v: A.c, kind: 'c', name: 'I(X;Y;Z)', clips: ['x', 'y', 'z'], masks: [] },
  ];

  const nest = (clips: string[], masks: string[], inner: ReactElement): ReactElement => {
    let el = inner;
    masks.forEach((m) => {
      el = <g mask={`url(#${id('not-' + m)})`}>{el}</g>;
    });
    clips.forEach((c) => {
      el = <g clipPath={`url(#${id('clip-' + c)})`}>{el}</g>;
    });
    return el;
  };

  // barras de información sobre Z
  const BS = 78; // píxeles por bit
  const BX = 128;
  const rows: { label: string; segs: { v: number; color: string }[]; total: number }[] = [
    { label: 'I(X;Z)', segs: [{ v: A.Ixz, color: 'var(--viz-1)' }], total: A.Ixz },
    { label: 'I(Y;Z)', segs: [{ v: A.Iyz, color: 'var(--viz-3)' }], total: A.Iyz },
    { label: en ? 'separately' : 'por separado', segs: [{ v: A.Ixz, color: 'var(--viz-1)' }, { v: A.Iyz, color: 'var(--viz-3)' }], total: A.Ixz + A.Iyz },
    { label: en ? 'I(X,Y;Z) together' : 'I(X,Y;Z) juntas', segs: [{ v: A.IxyZ, color: 'var(--viz-5)' }], total: A.IxyZ },
    { label: 'I(X;Z|Y)', segs: [{ v: A.axz, color: 'var(--viz-2)' }], total: A.axz },
  ];

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setSys('xor');
        setEps(0);
      }}
      hint={en ? 'Choose a system and increase noise. Observe which diagram region changes sign and how “separately” and “together” differ in the bars on the right.' : 'Elige un sistema y sube el ruido. Observa qué región del diagrama cambia de signo y cómo se separan «por separado» y «juntas» en las barras de la derecha.'}
      controls={
        <>
          <Select label={en ? 'System' : 'Sistema'} value={sys} onChange={setSys} options={SYSTEMS.map((s, i) => ({ value: s.value, label: en ? ['XOR: Z = X ⊕ Y', 'AND (collider): Z = X ∧ Y', 'Markov chain: X → Y → Z', 'Common cause: X ← Z → Y'][i] : s.label }))} />
          <Slider label={en ? 'Noise ε' : 'Ruido ε'} value={eps} min={0} max={0.5} step={0.01} onChange={setEps} format={(v) => f2(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label="$I(X;Y)$ (bits)" value={f2(A.Ixy, 3)} />
          <Readout label="$I(X;Z)$" value={f2(A.Ixz, 3)} color="var(--viz-1)" />
          <Readout label="$I(Y;Z)$" value={f2(A.Iyz, 3)} color="var(--viz-3)" />
          <Readout label="$I(X,Y;Z)$" value={f2(A.IxyZ, 3)} color="var(--viz-5)" />
          <Readout label="$I(X;Z\mid Y)$" value={f2(A.axz, 3)} color="var(--viz-2)" />
          <Readout label={en ? '$I(X;Y;Z)$ = central region' : '$I(X;Y;Z)$ = región central'} value={sgn(A.c, 3)} color={A.c < -0.005 ? COL_NEG : COL_POS} emphasis />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <RichText text={desc} />
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem', alignItems: 'center', marginTop: '0.3rem' }}>
        <div style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${VW} ${VH}`} style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 420, margin: '0 auto' }} role="img" aria-label={en ? 'Three-variable information diagram with seven regions' : 'Diagrama de información de tres variables con las siete regiones'}>
            <defs>
              {(['x', 'y', 'z'] as const).map((k) => (
                <clipPath key={k} id={id('clip-' + k)}>
                  {Rg(CEN[k][0], CEN[k][1])}
                </clipPath>
              ))}
              {(['x', 'y', 'z'] as const).map((k) => (
                <mask key={k} id={id('not-' + k)} maskUnits="userSpaceOnUse" x={0} y={0} width={VW} height={VH}>
                  <rect x={0} y={0} width={VW} height={VH} fill="white" />
                  <circle cx={CEN[k][0]} cy={CEN[k][1]} r={R} fill="black" />
                </mask>
              ))}
            </defs>
            {regions.map((rg) => (
              <g key={rg.k}>{nest(rg.clips, rg.masks, <rect x={0} y={0} width={VW} height={VH} fill={regionFill(rg.v, rg.kind)} opacity={alpha(rg.v)} />)}</g>
            ))}
            {(['x', 'y', 'z'] as const).map((k) => (
              <circle key={k} cx={CEN[k][0]} cy={CEN[k][1]} r={R} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} />
            ))}
            <text x={68} y={78} textAnchor="end" fontSize={16} fontWeight={700} fill="var(--ink)">
              X
            </text>
            <text x={272} y={78} textAnchor="start" fontSize={16} fontWeight={700} fill="var(--ink)">
              Y
            </text>
            <text x={CX} y={VH - 4} textAnchor="middle" fontSize={16} fontWeight={700} fill="var(--ink)">
              Z
            </text>
            {regions.map((rg) => {
              const [lx, ly] = REG[rg.k];
              const strong = rg.k === 'c';
              return (
                <g key={'t' + rg.k}>
                  <text x={r2(lx)} y={r2(ly)} textAnchor="middle" fontSize={strong ? 16 : 14.5} fontWeight={700} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                    {f2(rg.v, 2)}
                  </text>
                  <text x={r2(lx)} y={r2(ly + 12)} textAnchor="middle" fontSize={9.5} fill="var(--ink-2)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 2.5 }}>
                    {rg.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${VW} ${VH}`} style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 420, margin: '0 auto' }} role="img" aria-label={en ? 'Bars for information about Z from X and Y separately and together, and probabilities of eight outcomes' : 'Barras con la información sobre Z que aportan X, Y por separado y juntas, y las probabilidades de los ocho resultados'}>
            <text x={4} y={16} fontSize={12} fill="var(--ink-2)">
              {en ? 'Information about Z, in bits' : 'Información sobre Z, en bits'}
            </text>
            {[0, 1, 2].map((b) => (
              <g key={b}>
                <line x1={BX + b * BS} x2={BX + b * BS} y1={26} y2={170} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={BX + b * BS} y={184} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
                  {b}
                </text>
              </g>
            ))}
            {rows.map((row, i) => {
              const y = 32 + i * 28;
              let x = BX;
              return (
                <g key={row.label}>
                  <text x={BX - 8} y={y + 12.5} textAnchor="end" fontSize={12} fill="var(--ink)">
                    {row.label}
                  </text>
                  {row.segs.map((s, j) => {
                    const w = Math.max(0, s.v) * BS;
                    const el = <rect key={j} x={r2(x)} y={y} width={r2(w)} height={18} fill={s.color} opacity={0.88} />;
                    x += w;
                    return el;
                  })}
                  <text x={r2(BX + Math.max(0, row.total) * BS + 6)} y={y + 13} fontSize={12} fontWeight={600} fill="var(--ink)">
                    {f2(row.total, 2)}
                  </text>
                </g>
              );
            })}
            <text x={4} y={206} fontSize={12} fill="var(--ink-2)">
              p(x, y, z)
            </text>
            {P.map((p, i) => {
              const bx = 14 + i * 40;
              const h = p * 120;
              const lab = `${(i >> 2) & 1}${(i >> 1) & 1}${i & 1}`;
              return (
                <g key={i}>
                  <rect x={bx} y={r2(272 - h)} width={26} height={r2(Math.max(h, 0.5))} fill="var(--viz-1)" opacity={0.85} />
                  <text x={bx + 13} y={r2(268 - h)} textAnchor="middle" fontSize={10.5} fill="var(--ink)">
                    {f2(p, 2)}
                  </text>
                  <text x={bx + 13} y={286} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
                    {lab}
                  </text>
                </g>
              );
            })}
            <line x1={8} x2={VW - 8} y1={272.5} y2={272.5} stroke="var(--viz-axis)" strokeWidth={1} />
          </svg>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? '$H(\\cdot\\mid\\text{rest})$' : '$H(\\cdot\\mid\\text{resto})$', color: COL_ENT, kind: 'area' },
            { label: en ? '$I(\\cdot\\,;\\cdot\\mid\\text{rest})$' : '$I(\\cdot\\,;\\cdot\\mid\\text{resto})$', color: COL_PAIR, kind: 'area' },
            { label: '$I(X;Y;Z) \\ge 0$', color: COL_POS, kind: 'area' },
            { label: en ? '$I(X;Y;Z) < 0$ (synergy)' : '$I(X;Y;Z) < 0$ (sinergia)', color: COL_NEG, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
