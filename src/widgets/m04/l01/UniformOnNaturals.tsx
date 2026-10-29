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

export default function UniformOnNaturals() {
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
        { name: 'suma parcial $\\sum_{k \\le N} c = Nc$', points: ns1.map((m) => [m, m * c] as [number, number]), color: C1 },
        { name: 'masa total exigida: 1', points: ns1.map((m) => [m, 1] as [number, number]), color: REF, dashed: true },
      ]
    : [
        { name: 'suma parcial (siempre 0)', points: ns1.map((m) => [m, 1e-10] as [number, number]), color: C1 },
        { name: 'masa total exigida: 1', points: ns1.map((m) => [m, 1] as [number, number]), color: REF, dashed: true },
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
      { name: 'límite inferior $1/3$', points: ns2.map((m) => [m, 1 / 3] as [number, number]), color: REF, dashed: true },
      { name: 'límite superior $2/3$', points: ns2.map((m) => [m, 2 / 3] as [number, number]), color: REF, dashed: true },
    ]),
  ];
  const lastF = fN[fN.length - 1];

  const note = NOTES[kind];

  return (
    <Widget
      layout="side"
      onReset={() => {
        setTab('uniform');
        setExpC(-4);
        setZero(false);
        setKind('evens');
        setParam(7);
        setComp(false);
      }}
      hint={tab === 'uniform' ? 'Prueba a hacer $c$ tan pequeño como quieras: la suma acaba pasando de 1. Y con $c = 0$, no llega nunca.' : 'Compara el conjunto «un punto» con ℕ, y la cola con su intersección. Cada línea discontinua es la densidad $d(A)$.'}
      controls={
        <>
          <Segmented value={tab} onChange={setTab} options={[{ value: 'uniform', label: 'Masa uniforme $c$' }, { value: 'density', label: 'Densidad natural' }]} />
          {tab === 'uniform' ? (
            <>
              <Slider label="Masa por punto $c = 10^{e}$" value={expC} min={-9} max={0} step={0.1} onChange={setExpC} format={(v) => `e = ${num(v, 1)}`} color={C1} disabled={zero} />
              <Toggle label="Poner $c = 0$ exactamente" checked={zero} onChange={setZero} color={C1} />
            </>
          ) : (
            <>
              <Select label="Subconjunto $A \subseteq \mathbb{N}$" value={kind} options={SETS.map((s) => ({ value: s.value, label: s.label }))} onChange={(v) => { setKind(v); const d = SETS.find((s) => s.value === v)!; if (d.param) setParam(d.param.init); }} />
              {def.param && <Slider label={`Parámetro $${def.param.name}$`} value={p} min={def.param.min} max={def.param.max} step={1} onChange={setParam} format={(v) => String(v)} color={C1} />}
              <Toggle label="Ver también el complemento $A^c$" checked={comp} onChange={setComp} color={C2} />
            </>
          )}
        </>
      }
      readouts={
        tab === 'uniform' ? (
          <>
            <Readout label="Masa total $\sum_{k \ge 1} c$" value={c === 0 ? '0' : '∞'} emphasis color={C1} />
            <Readout label="$N$ en el que la suma supera 1" value={c === 0 ? 'nunca' : `N > ${fcount(1 / c)}`} />
            <Readout label="Suma de los primeros $10^{10}$ puntos" value={c === 0 ? '0' : 1e10 * c >= 1e4 ? fcount(1e10 * c) : num(1e10 * c, 2)} />
            <Callout tone="warn">
              <RichText text={c === 0 ? 'Con $c = 0$ la suma es $0 \\neq 1$.' : 'Con $c > 0$ la suma diverge, así que tampoco vale: $\\sum c = \\infty \\neq 1$. No existe ningún $c$ que normalice.'} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label="Densidad natural $d(A)$" value={lim === null ? 'no existe' : num(lim, 3)} emphasis color={C1} />
            <Readout label="$f_N(A)$ en $N = 10^6$" value={num(lastF, 3)} />
            <Readout label="$f_N(A) + f_N(A^c)$" value="1 (siempre)" />
            <Callout tone={note.tone}>
              <RichText text={note.text} />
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
          x={{ label: 'N puntos sumados', log: true, domain: [1, 1e10], format: pow10 }}
          y={{ label: 'suma parcial', log: true, domain: [1e-10, 1e10], format: pow10 }}
        />
      ) : (
        <LineChart
          height={narrow ? 250 : 320}
          series={series2}
          endDots={false}
          x={{ label: 'N', log: true, domain: [1, 1e6], format: pow10 }}
          y={{ label: 'frecuencia relativa', domain: [0, 1], format: (v) => num(v, 1) }}
        />
      )}
    </Widget>
  );
}
