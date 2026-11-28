import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Toggle, Readout, Callout, RichText, LineChart, ROLE, num, useNarrow } from '@/widgets/kit';
import { densityCurve, densityLimit, fcount, geomGrid, type SetKind } from './lib';

/*
  Interactivo 4 de m04-l01: la uniforme imposible en ℕ.
  Pregunta: ¿se puede repartir la probabilidad por igual entre todos los naturales?
  Pestaña 1: un solo deslizador, la masa c de cada punto. La suma parcial N·c cruza 1 en N = 1/c y sigue creciendo;
  con c = 0 la suma es 0. Ningún c cumple Σc = 1.
  Pestaña 2: la «probabilidad uniforme» que sí existe como límite, la densidad natural d(A) = lim |A ∩ {1..N}|/N. Es
  finitamente aditiva donde está definida, pero d({k}) = 0 para todo k mientras d(ℕ) = 1 (falla la aditividad
  numerable), d({k > m}) = 1 para todo m mientras la intersección es vacía (falla la continuidad) y hay conjuntos
  (bloques diádicos) sin densidad: ni siquiera es una medida sobre una familia cerrada bajo complementos y uniones.
*/

const C1 = ROLE.u;
const C2 = ROLE.e2;
const REF = 'var(--ink-2)';

const SETS: { value: SetKind; label: string; param?: { name: string; min: number; max: number; init: number } }[] = [
  { value: 'evens', label: 'Los pares' },
  { value: 'multiples', label: 'Múltiplos de k', param: { name: 'k', min: 2, max: 30, init: 7 } },
  { value: 'squares', label: 'Los cuadrados perfectos' },
  { value: 'primes', label: 'Los primos' },
  { value: 'tail', label: 'La cola {k > m}', param: { name: 'm', min: 1, max: 5000, init: 100 } },
  { value: 'point', label: 'Un punto {k}', param: { name: 'k', min: 1, max: 50, init: 5 } },
  { value: 'blocks', label: 'Bloques [4ʲ, 2·4ʲ)' },
  { value: 'all', label: 'Todo ℕ' },
];

const NOTES: Record<SetKind, { tone: 'info' | 'warn' | 'good'; text: string }> = {
  evens: { tone: 'good', text: '$d = 1/2$. Con los impares, que también tienen densidad $1/2$, suman $1$: la aditividad **finita** funciona.' },
  multiples: { tone: 'good', text: '$d = 1/k$. Los $k$ residuos módulo $k$ reparten ℕ en $k$ partes de densidad $1/k$ cada una.' },
  squares: { tone: 'info', text: '$d = 0$ aunque haya infinitos cuadrados: «densidad cero» no significa «vacío».' },
  primes: { tone: 'info', text: '$d = 0$, pero muy despacio: $f_N \\approx 1/\\ln N$. En $N = 10^6$ todavía es $0.078$.' },
  tail: { tone: 'warn', text: '$d(\\{k > m\\}) = 1$ para **todo** $m$, pero $\\bigcap_m \\{k > m\\} = \\varnothing$ y $d(\\varnothing) = 0$. La continuidad desde arriba falla.' },
  point: { tone: 'warn', text: '$d(\\{k\\}) = 0$ para cada $k$ y ℕ es la unión numerable (disjunta) de sus puntos, pero $d(\\mathbb{N}) = 1 \\neq \\sum_k 0$. La aditividad **numerable** falla.' },
  blocks: { tone: 'warn', text: 'No tiene densidad: $f_N$ oscila entre $1/3$ y $2/3$ sin parar. La densidad natural ni siquiera está definida sobre todos los subconjuntos.' },
  all: { tone: 'info', text: '$d(\\mathbb{N}) = 1$: la normalización sí se cumple.' },
};

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (e: number) => (e < 0 ? '⁻' : '') + String(Math.abs(e)).split('').map((c) => SUP[Number(c)]).join('');
const pow10 = (v: number) => {
  const e = Math.round(Math.log10(v));
  return Math.abs(v - 10 ** e) > 1e-9 * Math.abs(v) ? String(v) : e >= 0 && e < 4 ? String(v) : `10${sup(e)}`;
};

export default function UniformOnNaturals({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const setLabels: Record<SetKind,string> = {evens:'Even numbers',multiples:'Multiples of k',squares:'Perfect squares',primes:'Primes',tail:'The tail {k > m}',point:'One point {k}',blocks:'Blocks [4ʲ, 2·4ʲ)',all:'All ℕ'};
  const notesEn: Record<SetKind,string> = {
    evens:'$d = 1/2$. Together with the odd numbers, also density $1/2$, they sum to $1$: **finite** additivity works.',
    multiples:'$d = 1/k$. The $k$ residues modulo $k$ partition ℕ into $k$ sets each of density $1/k$.',
    squares:'$d = 0$ even though there are infinitely many squares: zero density does not mean empty.',
    primes:'$d = 0$, but very slowly: $f_N \\approx 1/\\ln N$. At $N = 10^6$ it is still $0.078$.',
    tail:'$d(\\{k > m\\}) = 1$ for **every** $m$, but $\\bigcap_m \\{k > m\\} = \\varnothing$ and $d(\\varnothing) = 0$. Continuity from above fails.',
    point:'$d(\\{k\\}) = 0$ for each $k$ and ℕ is the countable disjoint union of its points, but $d(\\mathbb{N}) = 1 \\neq \\sum_k 0$. **Countable** additivity fails.',
    blocks:'It has no density: $f_N$ oscillates endlessly between $1/3$ and $2/3$. Natural density is not defined on all subsets.',
    all:'$d(\\mathbb{N}) = 1$: normalization does hold.'
  };
  const [tab, setTab] = useState<'uniform' | 'density'>('uniform');
  const [expC, setExpC] = useState(-4);
  const [zero, setZero] = useState(false);
  const [kind, setKind] = useState<SetKind>('evens');
  const [param, setParam] = useState(7);
  const [comp, setComp] = useState(false);
  const narrow = useNarrow();

  const c = zero ? 0 : 10 ** expC;

  /* pestaña 1 */
  const ns1 = useMemo(() => geomGrid(1, 1e10, 120), []);
  const series1 = c > 0
    ? [
        { name: en?'partial sum $\\sum_{k \\le N} c = Nc$':'suma parcial $\\sum_{k \\le N} c = Nc$', points: ns1.map((m) => [m, m * c] as [number, number]), color: C1 },
        { name: en?'required total mass: 1':'masa total exigida: 1', points: ns1.map((m) => [m, 1] as [number, number]), color: REF, dashed: true },
      ]
    : [
        { name: en?'partial sum (always 0)':'suma parcial (siempre 0)', points: ns1.map((m) => [m, 1e-10] as [number, number]), color: C1 },
        { name: en?'required total mass: 1':'masa total exigida: 1', points: ns1.map((m) => [m, 1] as [number, number]), color: REF, dashed: true },
      ];

  /* pestaña 2 */
  const def = SETS.find((s) => s.value === kind)!;
  const p = def.param ? Math.min(def.param.max, Math.max(def.param.min, param)) : 0;
  const ns2 = useMemo(() => {
    const g = geomGrid(1, 1e6, 320);
    const extra: number[] = [];
    for (let j = 1; j <= 19; j++) extra.push(2 ** j - 1, 2 ** j);
    return Array.from(new Set([...g, ...extra])).filter((v) => v >= 1 && v <= 1e6).sort((a, b) => a - b);
  }, []);
  const fN = useMemo(() => densityCurve(kind, p, ns2), [kind, p, ns2]);
  const lim = densityLimit(kind, p);
  const series2 = [
    { name: `$f_N(A) = |A \\cap \\{1..N\\}|/N$`, points: ns2.map((m, i) => [m, fN[i]] as [number, number]), color: C1 },
    ...(comp ? [{ name: '$f_N(A^c) = 1 - f_N(A)$', points: ns2.map((m, i) => [m, 1 - fN[i]] as [number, number]), color: C2 }] : []),
    ...(lim !== null ? [{ name: `$d(A) = ${num(lim, lim === 0.5 || lim === 1 || lim === 0 ? 1 : 3)}$`, points: ns2.map((m) => [m, lim] as [number, number]), color: REF, dashed: true }] : [
      { name: en?'lower limit $1/3$':'límite inferior $1/3$', points: ns2.map((m) => [m, 1 / 3] as [number, number]), color: REF, dashed: true },
      { name: en?'upper limit $2/3$':'límite superior $2/3$', points: ns2.map((m) => [m, 2 / 3] as [number, number]), color: REF, dashed: true },
    ]),
  ];
  const lastF = fN[fN.length - 1];

  const note = NOTES[kind];

  return (
    <Widget locale={localeOverride}
      layout="side"
      onReset={() => {
        setTab('uniform');
        setExpC(-4);
        setZero(false);
        setKind('evens');
        setParam(7);
        setComp(false);
      }}
      hint={tab === 'uniform' ? (en?'Make $c$ as small as you like: the sum eventually exceeds 1. With $c = 0$, it never reaches 1.':'Prueba a hacer $c$ tan pequeño como quieras: la suma acaba pasando de 1. Y con $c = 0$, no llega nunca.') : (en?'Compare the one-point set with ℕ, and the tail with its intersection. Each dashed line is density $d(A)$.':'Compara el conjunto «un punto» con ℕ, y la cola con su intersección. Cada línea discontinua es la densidad $d(A)$.')}
      controls={
        <>
          <Segmented value={tab} onChange={setTab} options={[{ value: 'uniform', label: en?'Uniform mass $c$':'Masa uniforme $c$' }, { value: 'density', label: en?'Natural density':'Densidad natural' }]} />
          {tab === 'uniform' ? (
            <>
              <Slider label={en?'Mass per point $c = 10^{e}$':'Masa por punto $c = 10^{e}$'} value={expC} min={-9} max={0} step={0.1} onChange={setExpC} format={(v) => `e = ${num(v, 1)}`} color={C1} disabled={zero} />
              <Toggle label={en?'Set $c = 0$ exactly':'Poner $c = 0$ exactamente'} checked={zero} onChange={setZero} color={C1} />
            </>
          ) : (
            <>
              <Select label={en?'Subset $A \\subseteq \\mathbb{N}$':'Subconjunto $A \\subseteq \\mathbb{N}$'} value={kind} options={SETS.map((s) => ({ value: s.value, label: en?setLabels[s.value]:s.label }))} onChange={(v) => { setKind(v); const d = SETS.find((s) => s.value === v)!; if (d.param) setParam(d.param.init); }} />
              {def.param && <Slider label={`${en?'Parameter':'Parámetro'} $${def.param.name}$`} value={p} min={def.param.min} max={def.param.max} step={1} onChange={setParam} format={(v) => String(v)} color={C1} />}
              <Toggle label={en?'Also show complement $A^c$':'Ver también el complemento $A^c$'} checked={comp} onChange={setComp} color={C2} />
            </>
          )}
        </>
      }
      readouts={
        tab === 'uniform' ? (
          <>
            <Readout label={en?'Total mass $\\sum_{k \\ge 1} c$':'Masa total $\\sum_{k \\ge 1} c$'} value={c === 0 ? '0' : '∞'} emphasis color={C1} />
            <Readout label={en?'$N$ where the sum exceeds 1':'$N$ en el que la suma supera 1'} value={c === 0 ? (en?'never':'nunca') : `N > ${fcount(1 / c)}`} />
            <Readout label={en?'Sum of the first $10^{10}$ points':'Suma de los primeros $10^{10}$ puntos'} value={c === 0 ? '0' : 1e10 * c >= 1e4 ? fcount(1e10 * c) : num(1e10 * c, 2)} />
            <Callout tone="warn">
              <RichText text={c === 0 ? (en?'With $c = 0$ the sum is $0 \\neq 1$.':'Con $c = 0$ la suma es $0 \\neq 1$.') : (en?'With $c > 0$ the sum diverges: $\\sum c = \\infty \\neq 1$. No $c$ normalizes.':'Con $c > 0$ la suma diverge, así que tampoco vale: $\\sum c = \\infty \\neq 1$. No existe ningún $c$ que normalice.')} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={en?'Natural density $d(A)$':'Densidad natural $d(A)$'} value={lim === null ? (en?'does not exist':'no existe') : num(lim, 3)} emphasis color={C1} />
            <Readout label={en?'$f_N(A)$ at $N = 10^6$':'$f_N(A)$ en $N = 10^6$'} value={num(lastF, 3)} />
            <Readout label="$f_N(A) + f_N(A^c)$" value={en?'1 (always)':'1 (siempre)'} />
            <Callout tone={note.tone}>
              <RichText text={en?notesEn[kind]:note.text} />
            </Callout>
          </>
        )
      }
    >
      {tab === 'uniform' ? (
        <LineChart
          height={narrow ? 250 : 320}
          series={series1}
          marker={c > 0 ? Math.min(1e10, 1 / c) : undefined}
          endDots={false}
          x={{ label: en?'N points summed':'N puntos sumados', log: true, domain: [1, 1e10], format: pow10 }}
          y={{ label: en?'partial sum':'suma parcial', log: true, domain: [1e-10, 1e10], format: pow10 }}
        />
      ) : (
        <LineChart
          height={narrow ? 250 : 320}
          series={series2}
          endDots={false}
          x={{ label: 'N', log: true, domain: [1, 1e6], format: pow10 }}
          y={{ label: en?'relative frequency':'frecuencia relativa', domain: [0, 1], format: (v) => num(v, 1) }}
        />
      )}
    </Widget>
  );
}
