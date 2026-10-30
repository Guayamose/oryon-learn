import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, ControlGroup, Readout, Callout, RichText, LineChart, useWidth, r2 } from '@/widgets/kit';
import { fmtInt, scenario, type PivotRule } from './lib';

type Kind = 'sorted' | 'random' | 'adversary';
const SIZES = [8, 16, 32, 64, 128, 256, 512, 1024, 2048];
const ADV_SEED = 1; // semilla contra la que el adversario construye su entrada
const OTHER_SEED = 7; // semilla con la que se ejecuta el algoritmo si el atacante NO la conoce
const C_SORTED = 'var(--viz-3)';
const C_RANDOM = 'var(--viz-1)';
const C_ADV = 'var(--viz-8)';

const RULES: { value: PivotRule; label: string }[] = [
  { value: 'first', label: 'Primero' },
  { value: 'median3', label: 'Mediana de tres' },
  { value: 'random', label: 'Aleatorio' },
];

/**
 * Interactivo 2 de m08-l04: el adversario de los pivotes.
 * Quicksort con partición de Hoare y tres reglas de pivote. El adversario de McIlroy construye, comparando, una
 * entrada que lo lleva a coste cuadrático. Con pivote aleatorio solo funciona si conoce la semilla.
 */
export default function PivotAdversary() {
  const [rule, setRule] = useState<PivotRule>('median3');
  const [kind, setKind] = useState<Kind>('adversary');
  const [n, setN] = useState(128);
  const [leak, setLeak] = useState(false);
  const [refS, W] = useWidth<HTMLDivElement>(300, 200);

  const runSeed = rule === 'random' && !leak ? OTHER_SEED : ADV_SEED;

  const sc = useMemo(() => scenario(n, rule, kind, ADV_SEED, runSeed), [n, rule, kind, runSeed]);

  // coste frente a n con las tres entradas (se recalcula solo al cambiar la regla o la semilla)
  const curves = useMemo(() => {
    const sorted: [number, number][] = [];
    const random: [number, number][] = [];
    const adv: [number, number][] = [];
    for (const m of SIZES) {
      sorted.push([m, scenario(m, rule, 'sorted', ADV_SEED, runSeed).run.comps]);
      let s = 0;
      for (let t = 0; t < 3; t++) s += scenario(m, rule, 'random', 10 + t, runSeed + t).run.comps;
      random.push([m, s / 3]);
      adv.push([m, scenario(m, rule, 'adversary', ADV_SEED, runSeed).run.comps]);
    }
    return { sorted, random, adv };
  }, [rule, runSeed]);

  const quad = SIZES.map((m) => [m, (m * m) / 2] as [number, number]);
  const nlog = SIZES.map((m) => [m, 2 * m * Math.log(m)] as [number, number]);

  /* ------------------------------ dispersión ------------------------------ */
  const H = Math.round(Math.max(190, Math.min(W * 0.9, 300)));
  const pad = 8;
  const maxDepth = Math.max(1, sc.run.depth);
  const dots = sc.input.map((v, i) => {
    const d = sc.run.depthOf[i];
    const level = Math.min(6, Math.max(2, 2 + Math.round((4 * d) / maxDepth)));
    return (
      <circle
        key={i}
        cx={r2(pad + (i / Math.max(1, n - 1)) * (W - 2 * pad))}
        cy={r2(H - pad - ((v - 1) / Math.max(1, n - 1)) * (H - 2 * pad))}
        r={n > 300 ? 1.6 : n > 120 ? 2.2 : 3}
        fill={`var(--seq-${level}00)`}
        stroke="var(--ink-3)"
        strokeWidth={0.4}
      />
    );
  });

  const comps = sc.run.comps;
  const ratio = comps / ((n * n) / 2);
  const ref = 2 * n * Math.log(n);

  const message = (() => {
    if (kind === 'adversary' && rule === 'random') {
      return leak
        ? 'El atacante conoce la semilla: puede simular el algoritmo, ajustar la entrada a sus elecciones y volver a ganar.'
        : 'El adversario construyó su entrada contra otra semilla. Para este algoritmo es una entrada cualquiera: coste de orden $n\\ln n$.';
    }
    if (kind === 'adversary') return `Esta entrada hace cuadrático al algoritmo: ${ratio.toFixed(2)} veces $n^2/2$ y una recursión de profundidad ${sc.run.depth}.`;
    if (kind === 'sorted' && rule === 'first') return 'Con el primero como pivote, una entrada ya ordenada es el peor caso: cada partición descarta un solo elemento.';
    if (kind === 'sorted') return 'Con esta regla la entrada ordenada deja de ser un problema. El adversario sí lo sigue siendo (prueba «Adversaria»).';
    return 'Una entrada aleatoria no pone en apuros a ninguna regla: el coste es de orden $n\\ln n$.';
  })();

  return (
    <Widget
      layout="bottom"
      hint="Elige regla y entrada. Con «Adversaria», el generador decide los valores mientras el algoritmo compara, de modo que cada pivote resulte de los menores de lo que queda."
      onReset={() => {
        setRule('median3');
        setKind('adversary');
        setN(128);
        setLeak(false);
      }}
      controls={
        <>
          <ControlGroup title="Algoritmo">
            <Segmented label="Regla de pivote" value={rule} onChange={setRule} options={RULES} />
            <Toggle label="El atacante conoce la semilla" checked={leak} onChange={setLeak} disabled={rule !== 'random'} />
          </ControlGroup>
          <ControlGroup title="Entrada">
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'sorted', label: 'Ordenada' },
                { value: 'random', label: 'Aleatoria' },
                { value: 'adversary', label: 'Adversaria' },
              ]}
            />
            <Slider label="$n$, tamaño" value={n} min={16} max={512} step={16} format={(x) => String(x)} onChange={setN} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Comparaciones" value={fmtInt(comps)} emphasis />
          <Readout label="Cociente con $n^2/2$" value={ratio.toFixed(2).replace('-', '−')} />
          <Readout label="Referencia $2n\ln n$" value={fmtInt(ref)} />
          <Readout label="Profundidad de recursión" value={String(sc.run.depth)} />
          <Callout tone={kind === 'adversary' && (rule !== 'random' || leak) ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.6rem 1rem', alignItems: 'start', minWidth: 0 }}>
        <div ref={refS} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            La entrada: posición (eje horizontal) y valor (vertical)
          </div>
          <svg width={W} height={H} role="img" aria-label="Permutación de entrada coloreada por profundidad de recursión" style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6 }}>
            {dots}
          </svg>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', padding: '0.25rem 0.1rem 0', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span>color = profundidad a la que se fija cada elemento:</span>
            <span aria-hidden="true" style={{ display: 'inline-flex', gap: 1 }}>
              {[2, 3, 4, 5, 6].map((k) => (
                <span key={k} style={{ width: 12, height: 8, background: `var(--seq-${k}00)` }} />
              ))}
            </span>
            <span>0 a {sc.run.depth}</span>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}><RichText text="Comparaciones frente a $n$ (ejes logarítmicos)" /></div>
          <LineChart
            height={H + 40}
            x={{ label: 'n', log: true, domain: [8, 2048], ticks: 5 }}
            y={{ label: 'comparaciones', log: true, domain: [10, 4e6], ticks: 6 }}
            endDots={false}
            marker={n}
            series={[
              { name: 'ordenada', points: curves.sorted, color: C_SORTED },
              { name: 'aleatoria', points: curves.random, color: C_RANDOM },
              { name: 'adversaria', points: curves.adv, color: C_ADV },
              { name: 'n²/2', points: quad, color: 'var(--ink-2)', dashed: true },
              { name: '2n ln n', points: nlog, color: 'var(--ink-3)', dashed: true },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
