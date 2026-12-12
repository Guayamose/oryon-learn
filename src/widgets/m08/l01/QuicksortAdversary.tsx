import { useMemo, useState } from 'react';
import { Widget, LineChart, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, num, fmtCount, VIZ } from '@/widgets/kit';
import { makeInput, countComparisons, type InputKind, type PivotRule } from './lib';

/*
  Interactivo 4 de m08-l01: cuando el peor caso es un ataque.
  Pregunta: ¿puede alguien fabricar la entrada que hunda a un quicksort concreto, sin ver su código?
  El lector elige la regla de pivote y ve, en log-log, las comparaciones que hace sobre entradas aleatorias,
  ordenadas, «en tubo de órgano» y sobre la que construye el adversario de McIlroy (que solo observa las
  comparaciones). Con pivote aleatorio el adversario falla, salvo que conozca la semilla.
*/

const RULES: { value: PivotRule; label: string }[] = [
  { value: 'first', label: 'Primer elemento' },
  { value: 'middle', label: 'Elemento central' },
  { value: 'median3', label: 'Mediana de tres' },
  { value: 'random', label: 'Aleatorio' },
];
const KINDS: { kind: InputKind; name: string; color: string }[] = [
  { kind: 'random', name: 'entrada aleatoria', color: VIZ(1) },
  { kind: 'sorted', name: 'ya ordenada', color: VIZ(3) },
  { kind: 'organ', name: 'tubo de órgano', color: VIZ(4) },
  { kind: 'adversary', name: 'construida por el adversario', color: VIZ(8) },
];
const ENGLISH_INPUT_NAMES: Record<InputKind, string> = {
  random: 'random input',
  sorted: 'sorted',
  reversed: 'reverse-sorted',
  organ: 'organ-pipe',
  adversary: 'adversarial',
};
const KS = [5, 6, 7, 8, 9, 10, 11];

export default function QuicksortAdversary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [rule, setRule] = useState<PivotRule>('first');
  const [k, setK] = useState(10);
  const [seed, setSeed] = useState(99);
  const [knows, setKnows] = useState(false);

  const advSeed = knows ? seed : 1;
  const table = useMemo(() => {
    const out: Record<string, { n: number; c: number }[]> = {};
    for (const kd of KINDS) {
      out[kd.kind] = KS.map((kk) => {
        const n = 2 ** kk;
        return { n, c: countComparisons(makeInput(kd.kind, n, rule, advSeed), rule, seed) };
      });
    }
    return out;
  }, [rule, seed, advSeed]);

  const n = 2 ** k;
  const at = (kind: string) => table[kind].find((p) => p.n === n)?.c ?? 0;
  const nlogn = n * Math.log2(n);
  const adv = at('adversary');
  const killed = adv > 0.2 * n * n;

  const series = [
    { name: 'n log₂ n', color: 'var(--ink-3)', dashed: true, points: KS.map((kk) => [2 ** kk, 2 ** kk * kk] as [number, number]) },
    { name: 'n²/2', color: 'var(--ink-2)', dashed: true, points: KS.map((kk) => [2 ** kk, (4 ** kk) / 2] as [number, number]) },
    ...KINDS.map((kd) => ({
      name: english ? ENGLISH_INPUT_NAMES[kd.kind] : kd.name,
      color: kd.color,
      points: table[kd.kind].map((p) => [p.n, p.c] as [number, number]),
    })),
  ];
  const allCounts = series.flatMap((s) => s.points.map((p) => p[1]));
  const yDomain: [number, number] = [Math.min(...allCounts), Math.max(...allCounts)];

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setRule('first');
        setK(10);
        setSeed(99);
        setKnows(false);
      }}
      hint={english
        ? 'Each labeled panel uses the same axes. Compare the adversarial input with the $n\\log n$ and $n^2$ references and the other inputs.'
        : 'Cada panel etiquetado usa los mismos ejes. Compara la entrada adversaria con las referencias $n\\log n$ y $n^2$ y las demás entradas.'}
      controls={
        <>
          <Segmented<PivotRule> label={english ? 'Pivot rule' : 'Regla de pivote'} value={rule} onChange={setRule} options={english ? RULES.map((item, i) => ({ ...item, label: ['First element', 'Middle element', 'Median of three', 'Random'][i] })) : RULES} />
          <Slider label={english ? 'Size $n$' : 'Tamaño $n$'} value={k} min={5} max={11} step={1} onChange={setK} format={(v) => String(2 ** v)} />
          {rule === 'random' && (
            <>
              <Toggle label={english ? 'The adversary knows the seed' : 'El adversario conoce la semilla'} checked={knows} onChange={setKnows} color={VIZ(8)} />
              <div>
                <Button onClick={() => setSeed(seed + 1)}>{english ? 'Another machine seed' : 'Otra semilla del ordenador'}</Button>
              </div>
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Comparisons, random input' : 'Comparaciones, entrada aleatoria'} value={fmtCount(at('random'))} color={VIZ(1)} />
          <Readout label={english ? 'Comparisons, sorted input' : 'Comparaciones, ya ordenada'} value={fmtCount(at('sorted'))} color={VIZ(3)} />
          <Readout label={english ? 'Comparisons, adversary' : 'Comparaciones, adversario'} value={fmtCount(adv)} color={VIZ(8)} emphasis />
          <Readout label={english ? 'Adversary versus $n\\log_2 n$' : 'Adversario frente a $n\\log_2 n$'} value={`×${num(adv / nlogn, 1)}`} />
          {killed && (
            <Callout tone="warn">
              <RichText text={english
                ? `At $n = ${n}$ the adversary causes ${fmtCount(adv)} comparisons, ${Math.round((100 * adv) / ((n * n) / 2))}% of $n^2/2$ (${fmtCount((n * n) / 2)}): quadratic growth. A request like this occupies the server ${num(adv / at('random'), 0)} times longer than random input.`
                : `Con $n = ${n}$ el adversario consigue ${fmtCount(adv)} comparaciones, el ${Math.round((100 * adv) / ((n * n) / 2))} % de $n^2/2$ (${fmtCount((n * n) / 2)}): crecimiento cuadrático. Una petición así ocupa al servidor ${num(adv / at('random'), 0)} veces más que una entrada aleatoria.`} />
            </Callout>
          )}
          {!killed && rule === 'random' && (
            <Callout tone="good">
              <RichText text={english
                ? "The adversary fixes its answers without knowing the machine's random choices. Its input is one among many, and expected cost remains $O(n\\log n)$ for every fixed input."
                : 'El adversario fija sus respuestas sin conocer las monedas del ordenador: la entrada que fabrica es una más, y el coste esperado sigue siendo $O(n\\log n)$ para cualquier entrada fija.'} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>{english ? 'Comparisons versus input size (both axes logarithmic)' : 'Comparaciones frente al tamaño de la entrada (ambos ejes logarítmicos)'}</div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 260px),1fr))',gap:'0.75rem'}}>
          {series.map((s) => <div key={s.name} style={{minWidth:0}}><p>{s.name}</p><LineChart series={[s]} x={{ log: true, domain:[2 ** KS[0],2 ** KS[KS.length-1]], label: english ? 'size n' : 'tamaño n', format: fmtCount }} y={{ log: true, domain:yDomain, format: fmtCount }} height={210} endDots={false} /></div>)}
        </div>
      </div>
    </Widget>
  );
}
