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
const KS = [5, 6, 7, 8, 9, 10, 11];

export default function QuicksortAdversary() {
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
    ...KINDS.map((kd) => ({ name: kd.name, color: kd.color, points: table[kd.kind].map((p) => [p.n, p.c] as [number, number]) })),
  ];

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setRule('first');
        setK(10);
        setSeed(99);
        setKnows(false);
      }}
      hint="La curva roja es la entrada que fabrica el adversario mirando solo las respuestas de las comparaciones. Compara su pendiente con la de $n\log n$ y la de $n^2$. Si una curva no se ve, está debajo de la roja (mira las lecturas)."
      controls={
        <>
          <Segmented<PivotRule> label="Regla de pivote" value={rule} onChange={setRule} options={RULES} />
          <Slider label="Tamaño $n$" value={k} min={5} max={11} step={1} onChange={setK} format={(v) => String(2 ** v)} />
          {rule === 'random' && (
            <>
              <Toggle label="El adversario conoce la semilla" checked={knows} onChange={setKnows} color={VIZ(8)} />
              <div>
                <Button onClick={() => setSeed(seed + 1)}>Otra semilla del ordenador</Button>
              </div>
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label="Comparaciones, entrada aleatoria" value={fmtCount(at('random'))} color={VIZ(1)} />
          <Readout label="Comparaciones, ya ordenada" value={fmtCount(at('sorted'))} color={VIZ(3)} />
          <Readout label="Comparaciones, adversario" value={fmtCount(adv)} color={VIZ(8)} emphasis />
          <Readout label="Adversario frente a $n\log_2 n$" value={`×${num(adv / nlogn, 1)}`} />
          {killed && (
            <Callout tone="warn">
              <RichText text={`Con $n = ${n}$ el adversario consigue ${fmtCount(adv)} comparaciones, el ${Math.round((100 * adv) / ((n * n) / 2))} % de $n^2/2$ (${fmtCount((n * n) / 2)}): crecimiento cuadrático. Una petición así ocupa al servidor ${num(adv / at('random'), 0)} veces más que una entrada aleatoria.`} />
            </Callout>
          )}
          {!killed && rule === 'random' && (
            <Callout tone="good">
              <RichText text="El adversario fija sus respuestas sin conocer las monedas del ordenador: la entrada que fabrica es una más, y el coste esperado sigue siendo $O(n\log n)$ para cualquier entrada fija." />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>Comparaciones frente al tamaño de la entrada (ambos ejes logarítmicos)</div>
        <LineChart series={series} x={{ log: true, label: 'tamaño n', format: fmtCount }} y={{ log: true, format: fmtCount }} height={300} endDots={false} />
      </div>
    </Widget>
  );
}
