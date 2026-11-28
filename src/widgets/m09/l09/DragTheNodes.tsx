import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Segment, PointMark, Draggable, Slider, Button, Readout, Callout, RichText, Legend, useNarrow, clamp, type Vec2 } from '@/widgets/kit';
import { chebRoots, nodalAbs, PlotText, sci, texSci } from './lib';

/*
  Interactivo 2 de m09-l09: mueve los nodos.
  Pregunta: ¿dónde hay que poner m nodos en [−1, 1] para que max|ω(x)| = max ∏|x − x_j| sea lo más pequeño posible?
  El lector arrastra los nodos por el eje. Se dibuja |ω(x)| (relleno) y se marca el máximo de cada «joroba»
  (entre nodos consecutivos y en los dos tramos de los extremos); la mayor, en rojo. Empezando en nodos
  equiespaciados, las jorobas de los extremos son unas 7.8 veces mayores que las centrales con m = 7 (y la proporción crece con m): para bajar el máximo
  hay que acercar nodos a los extremos hasta igualar todas las jorobas (equioscilación). «Revelar» muestra las raíces
  de T_m, que lo consiguen con max|ω| = 2^{1−m}. Todo es cálculo exacto del producto en una rejilla fina.
*/

const GRID = 801;
const TS = Array.from({ length: GRID }, (_, i) => -1 + (2 * i) / (GRID - 1));
const equi = (m: number) => Array.from({ length: m }, (_, j) => -1 + (2 * j) / (m - 1));

function bumps(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const edges = [-1, ...s, 1];
  const out: { at: Vec2; h: number }[] = [];
  for (let k = 0; k < edges.length - 1; k++) {
    const a = edges[k];
    const b = edges[k + 1];
    if (b - a < 1e-9) continue;
    let best = -1;
    let bx = a;
    const N = 60;
    for (let i = 0; i <= N; i++) {
      const t = a + ((b - a) * i) / N;
      const v = nodalAbs(xs, t);
      if (v > best) {
        best = v;
        bx = t;
      }
    }
    // refina con sección dorada (|ω| es unimodal entre dos nodos consecutivos)
    let lo = Math.max(a, bx - (b - a) / N);
    let hi = Math.min(b, bx + (b - a) / N);
    for (let it = 0; it < 40; it++) {
      const m1 = lo + (hi - lo) * 0.382;
      const m2 = lo + (hi - lo) * 0.618;
      if (nodalAbs(xs, m1) < nodalAbs(xs, m2)) lo = m1;
      else hi = m2;
    }
    const xm = (lo + hi) / 2;
    const hm = Math.max(best, nodalAbs(xs, xm));
    if (hm > 0) out.push({ at: [xm, hm], h: hm });
  }
  return out;
}

export default function DragTheNodes({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [m, setM] = useState(7);
  const [xs, setXs] = useState<number[]>(() => equi(7));
  const [reveal, setReveal] = useState(false);
  const [best, setBest] = useState<number | null>(null);
  const narrow = useNarrow();

  const opt = 2 ** (1 - m);
  const equiMax = useMemo(() => Math.max(...TS.map((t) => nodalAbs(equi(m), t))), [m]);
  const curve = useMemo(() => TS.map((t) => [t, nodalAbs(xs, t)] as Vec2), [xs]);
  const bs = useMemo(() => bumps(xs), [xs]);
  const maxW = Math.max(...bs.map((b) => b.h));
  const minW = Math.min(...bs.map((b) => b.h));
  const yTop = 1.18 * Math.max(maxW, opt);
  const cheb = chebRoots(m);

  const setNodes = (next: number[]) => {
    setXs(next);
    const mx = Math.max(...TS.map((t) => nodalAbs(next, t)));
    setBest((b) => (b === null ? mx : Math.min(b, mx)));
  };
  const changeM = (k: number) => {
    setM(k);
    setXs(equi(k));
    setBest(null);
  };

  const ratioOpt = maxW / opt;
  const status = locale === 'en' ? (ratioOpt < 1.01 ? { tone: 'good' as const, text: `All lobes have height $2^{1-m} = ${texSci(opt, 3)}$: the smallest possible maximum.` } : ratioOpt < 1.25 ? { tone: 'good' as const, text: `Within ${Math.round((ratioOpt - 1) * 100)}% of optimum. Notice the lobes have almost the same height.` } : maxW / minW > 3 ? { tone: 'info' as const, text: `The tallest lobe is ${maxW / minW > 100 ? sci(maxW / minW, 2) : (maxW / minW).toFixed(1)} times the shortest. Lower the maximum by moving a node toward the red one.` } : null) :
    ratioOpt < 1.01
      ? { tone: 'good' as const, text: `Todas las jorobas miden lo mismo, $2^{1-m} = ${texSci(opt, 3)}$: es el mínimo posible.` }
      : ratioOpt < 1.25
        ? { tone: 'good' as const, text: `A un ${Math.round((ratioOpt - 1) * 100)} % del óptimo. Fíjate en que las jorobas tienen casi la misma altura.` }
        : maxW / minW > 3
          ? { tone: 'info' as const, text: `La joroba más alta es ${maxW / minW > 100 ? sci(maxW / minW, 2) : (maxW / minW).toFixed(1)} veces la más baja. Para bajar el máximo, quita altura a la roja acercando un nodo hacia ella.` }
          : null;

  return (
    <Widget locale={locale}
      onReset={() => {
        changeM(7);
        setReveal(false);
      }}
      hint={tr("Arrastra los nodos por el eje (o usa las flechas del teclado) intentando bajar la joroba más alta. Cuando creas que has llegado al mínimo, revela los nodos de Chebyshev.", "Drag nodes along the axis (or use arrow keys) to lower the tallest lobe. When you think you have reached the minimum, reveal the Chebyshev nodes.")}
      controls={
        <>
          <Slider label={tr("Número de nodos $m$", "Number of nodes $m$")} value={m} min={3} max={10} step={1} onChange={(v) => changeM(Math.round(v))} format={(v) => String(Math.round(v))} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setReveal((r) => !r)}>
              {reveal ? tr("Ocultar Chebyshev", "Hide Chebyshev") : tr("Revelar Chebyshev", "Reveal Chebyshev")}
            </Button>
            <Button onClick={() => setNodes(cheb.slice())} disabled={!reveal}>
              {tr("Colocar en Chebyshev", "Place at Chebyshev nodes")}
            </Button>
            <Button onClick={() => setNodes(equi(m))}>{tr("Equiespaciados", "Equally spaced")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\max_{[-1,1]} |\omega(x)|$" value={sci(maxW, 3)} emphasis />
          <Readout label={tr("Con equiespaciados", "With equally spaced nodes")} value={sci(equiMax, 3)} />
          <Readout label={tr("Tu mejor marca", "Your best result")} value={best === null ? tr("mueve algún nodo", "move a node") : sci(best, 3)} />
          <Readout label={tr("Joroba más alta / más baja", "Tallest / shortest lobe")} value={maxW / minW > 1e4 ? sci(maxW / minW, 2) : (maxW / minW).toFixed(2)} />
          {reveal && <Readout label={tr("Óptimo $2^{1-m}$ (raíces de $T_m$)", "Optimum $2^{1-m}$ (roots of $T_m$)")} value={sci(opt, 3)} color="var(--viz-3)" emphasis />}
          {reveal && <Readout label={tr("Tu máximo / óptimo", "Your maximum / optimum")} value={ratioOpt.toFixed(3)} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-1.08, 1.08]} y={[-0.16 * yTop, yTop]} equal={false} height={narrow ? 250 : 320} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 10, bottom: 8 }} ariaLabel={tr("Valor absoluto del polinomio nodal con nodos arrastrables", "Absolute value of the nodal polynomial with draggable nodes")}>
        <Segment from={[-1.08, 0]} to={[1.08, 0]} color="var(--viz-axis)" width={1.25} />
        {[-1, -0.5, 0, 0.5, 1].map((v) => (
          <g key={v}>
            <Segment from={[v, 0]} to={[v, -0.03 * yTop]} color="var(--viz-axis)" width={1} />
            <PlotText at={[v, -0.1 * yTop]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {String(v).replace('-', '−')}
            </PlotText>
          </g>
        ))}
        <Polygon points={[[-1, 0], ...curve, [1, 0]]} fill="var(--viz-1)" fillOpacity={0.14} width={0} stroke="none" />
        <Curve points={curve} color="var(--viz-1)" width={2} />
        {reveal && (
          <>
            <Segment from={[-1, opt]} to={[1, opt]} color="var(--viz-3)" width={1.5} dashed />
            {cheb.map((c, i) => (
              <Segment key={i} from={[c, 0]} to={[c, 0.1 * yTop]} color="var(--viz-3)" width={2} opacity={0.8} />
            ))}
          </>
        )}
        {bs.map((b, i) => (
          <g key={i}>
            <PointMark at={b.at} color={b.h >= maxW * (1 - 1e-9) ? 'var(--viz-8)' : 'var(--ink-2)'} r={b.h >= maxW * (1 - 1e-9) ? 4.5 : 3} hollow={b.h < maxW * (1 - 1e-9)} />
            {!narrow && bs.length <= 11 && (
              <PlotText at={b.at} offset={[0, -11]} style={{ fontSize: 10.5, fontWeight: 500, fill: b.h >= maxW * (1 - 1e-9) ? 'var(--viz-8)' : 'var(--ink-2)' }}>
                {sci(b.h, 2)}
              </PlotText>
            )}
          </g>
        ))}
        {xs.map((x, j) => (
          <Draggable
            key={j}
            value={[x, 0]}
            onChange={(p) => {
              const next = xs.slice();
              next[j] = clamp(p[0], -1, 1);
              setNodes(next);
            }}
            constrain={(p) => [clamp(p[0], -1, 1), 0]}
            snap={0.01}
            color="var(--viz-1)"
            r={6.5}
            name={`${tr('nodo', 'node')} ${j + 1}`}
          />
        ))}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$|\\omega(x)| = \\prod_j |x - x_j|$', color: 'var(--viz-1)', kind: 'area' },
            { label: tr("joroba más alta", "tallest lobe"), color: 'var(--viz-8)', kind: 'dot' },
            ...(reveal ? [{ label: tr("raíces de $T_m$ y nivel $2^{1-m}$", "roots of $T_m$ and level $2^{1-m}$"), color: 'var(--viz-3)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
