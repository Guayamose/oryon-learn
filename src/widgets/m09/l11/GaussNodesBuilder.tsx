import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, Polygon, Curve, Label, Slider, Toggle, Button, Readout, Callout, RichText, Legend, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { interpWeights, exactnessDegree, nodalCosines, newtonNodesStep, gaussLegendre, applyRule } from './lib';

/*
  Interactivo 2 de m09-l11: construye tus propios nodos.
  Pregunta: ¿dónde hay que poner n nodos para que la regla interpolatoria integre exactamente el mayor grado?
  Arrastras los nodos en [−1, 1]; los pesos salen de imponer exactitud en P_0…P_{n−1} (sistema lineal en la base
  de Legendre) y se mide el grado real de exactitud con los residuos Σ w_j P_k(x_j) − ∫P_k. Abajo, lo lejos que
  está el polinomio nodal ω de ser ortogonal a cada P_k: el grado es n − 1 + (número de P_k iniciales con los
  que ω es ortogonal). «Buscar» aplica Newton a las ecuaciones ∫ω P_k = 0 y los nodos llegan a los ceros de P_n.
*/

const SEP = 0.02;
const closedNodes = (n: number) => (n === 1 ? [0] : Array.from({ length: n }, (_, i) => -1 + (2 * i) / (n - 1)));

export default function GaussNodesBuilder({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [n, setN] = useState(3);
  const [x, setX] = useState<number[]>(closedNodes(3));
  const [sym, setSym] = useState(false);
  const [ghost, setGhost] = useState(false);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState(0);

  const w = useMemo(() => interpWeights(x), [x]);
  const deg = w ? exactnessDegree(x, w) : -1;
  const cosines = useMemo(() => nodalCosines(x), [x]);
  const gl = gaussLegendre(n);
  const errExp = w ? Math.abs(x.reduce((s, xi, i) => s + w[i] * Math.exp(xi), 0) - (Math.E - 1 / Math.E)) / (Math.E - 1 / Math.E) : NaN;
  const errGauss = Math.abs(applyRule(gl, Math.exp, -1, 1) - (Math.E - 1 / Math.E)) / (Math.E - 1 / Math.E);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setX((cur) => {
        const nx = newtonNodesStep(cur);
        const moved = Math.max(...nx.map((v, i) => Math.abs(v - cur[i])));
        if (moved < 1e-14) setRunning(false);
        return nx;
      });
      setSteps((s) => {
        if (s >= 30) setRunning(false);
        return s + 1;
      });
    }, 420);
    return () => window.clearInterval(id);
  }, [running]);

  const reset = (m: number) => {
    setRunning(false);
    setSteps(0);
    setN(m);
    setX(closedNodes(m));
  };

  const move = (i: number, v: number) => {
    setRunning(false);
    setSteps(0);
    setX((cur) => {
      const nx = [...cur];
      const lo = i === 0 ? -1 : nx[i - 1] + SEP;
      const hi = i === n - 1 ? 1 : nx[i + 1] - SEP;
      if (sym) {
        const j = n - 1 - i;
        if (j === i) return nx; // el nodo central queda en 0
        const lim = i < j ? Math.min(hi, -SEP / 2) : Math.max(lo, SEP / 2);
        const t = i < j ? Math.max(lo, Math.min(lim, v)) : Math.min(hi, Math.max(lim, v));
        nx[i] = t;
        nx[j] = -t;
        return nx;
      }
      nx[i] = Math.max(lo, Math.min(hi, v));
      return nx;
    });
  };

  const toggleSym = (on: boolean) => {
    setSym(on);
    if (on) setX((cur) => cur.map((v, i) => (v - cur[n - 1 - i]) / 2));
  };

  const wmax = Math.max(1, ...(w ?? [1]).map((v) => Math.abs(v)));
  const ytop = 1.15 * wmax;
  const ybot = -0.55 * wmax;
  const omega = (t: number) => x.reduce((p, xi) => p * (t - xi), 1);
  const omMax = useMemo(() => {
    let m = 0;
    for (let i = 0; i <= 200; i++) m = Math.max(m, Math.abs(omega(-1 + i / 100)));
    return m || 1;
  }, [x]); // eslint-disable-line react-hooks/exhaustive-deps
  const omScale = (0.4 * wmax) / omMax;
  const omPts: Vec2[] = Array.from({ length: 201 }, (_, i) => {
    const t = -1 + i / 100;
    return [t, omScale * omega(t)];
  });
  const bw = narrow ? 0.045 : 0.035;
  const minW = w ? Math.min(...w) : NaN;
  const isGauss = deg === 2 * n - 1;

  return (
    <Widget locale={locale}
      onReset={() => {
        setSym(false);
        setGhost(false);
        reset(3);
      }}
      hint={tr("Arrastra los nodos (puntos azules). Las barras son los pesos. Busca la colocación con el mayor grado de exactitud, o pulsa «Buscar» para que Newton la encuentre.", "Drag the nodes (blue points). The bars are weights. Find the placement with the highest exactness degree, or press “Search” to have Newton find it.")}
      controls={
        <>
          <Slider label={tr("Nodos $n$", "Nodes $n$")} value={n} min={1} max={10} step={1} onChange={(v) => reset(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Toggle label={tr("Simetría respecto a 0", "Symmetry about 0")} checked={sym} onChange={toggleSym} />
          <Toggle label={tr("Mostrar los ceros de $P_n$", "Show zeros of $P_n$")} checked={ghost} onChange={setGhost} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => { setSteps(0); setRunning(true); }} disabled={running || n === 1}>
              {tr("Buscar con Newton", "Search with Newton")}
            </Button>
            <Button onClick={() => reset(n)}>{tr("Equiespaciados", "Equally spaced")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Grado de exactitud", "Degree of exactness")} value={String(deg)} emphasis />
          <Readout label={tr("Garantizado · máximo posible", "Guaranteed · maximum possible")} value={`${n - 1} · ${2 * n - 1}`} />
          <Readout label={tr("Peso mínimo", "Minimum weight")} value={w ? num(minW, 4) : '·'} color={minW < 0 ? 'var(--viz-8)' : undefined} />
          <Readout label={tr("Error relativo en $\\int_{-1}^1 e^x\\,dx$", "Relative error in $\\int_{-1}^1 e^x\\,dx$")} value={!Number.isFinite(errExp) ? '·' : errExp < 1e-16 ? '< 1e−16' : errExp.toExponential(1).replace('-', '−')} />
          <Readout label={tr("El mismo con Gauss de $n$ nodos", "Same with $n$-node Gauss")} value={errGauss < 1e-16 ? '< 1e−16' : errGauss.toExponential(1).replace('-', '−')} />
          {running || steps > 0 ? <Readout label={tr("Pasos de Newton", "Newton steps")} value={String(steps)} /> : null}
          {isGauss && n > 1 && (
            <Callout tone="good">
              <RichText text={locale === 'en' ? `Degree $2n - 1 = ${2 * n - 1}$: the nodes are zeros of $P_${n}$ and $\\omega$ is orthogonal to $P_0, \\dots, P_{${n - 1}}$.` : `Grado $2n - 1 = ${2 * n - 1}$: los nodos son los ceros de $P_${n}$ y $\\omega$ es ortogonal a $P_0, \\dots, P_{${n - 1}}$.`} />
            </Callout>
          )}
          {w && minW < 0 && (
            <Callout tone="warn">
              <RichText text={tr("Hay pesos negativos: la regla resta valores de $f$ y amplifica el ruido. Con nodos de Gauss nunca ocurre.", "There are negative weights: the rule subtracts values of $f$ and amplifies noise. This never happens with Gauss nodes.")} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-1.08, 1.08]} y={[ybot, ytop]} equal={false} height={narrow ? 220 : 260} grid ticks ariaLabel={tr("Nodos, pesos y polinomio nodal", "Nodes, weights and nodal polynomial")}>
        <Segment from={[-1, 0]} to={[1, 0]} color="var(--viz-axis)" width={1.25} />
        {ghost && gl.x.map((g, i) => <Segment key={`g${i}`} from={[g, ybot]} to={[g, ytop]} color="var(--ink-3)" width={1} dashed />)}
        <Curve points={omPts} color="var(--viz-7)" width={1.5} dashed />
        {w &&
          x.map((xi, i) => (
            <Polygon
              key={`w${i}`}
              points={[
                [xi - bw, 0],
                [xi + bw, 0],
                [xi + bw, w[i]],
                [xi - bw, w[i]],
              ]}
              fill={w[i] < 0 ? 'var(--viz-8)' : 'var(--viz-1)'}
              fillOpacity={0.3}
              stroke={w[i] < 0 ? 'var(--viz-8)' : 'var(--viz-1)'}
              width={1}
            />
          ))}
        {w && !narrow && n <= 7 && x.map((xi, i) => <Label key={`l${i}`} at={[xi, w[i]]} text={num(w[i], 3)} offset={[Math.abs(xi) < 0.12 ? 26 : 0, w[i] < 0 ? 14 : -10]} size={11} />)}
        {x.map((xi, i) => (
          <Draggable key={`d${i}`} value={[xi, 0]} onChange={(v) => move(i, v[0])} constrain={(v) => [Math.max(-1, Math.min(1, v[0])), 0]} color="var(--viz-1)" r={narrow ? 8 : 7} name={`${tr('nodo', 'node')} ${i + 1}`} />
        ))}
      </Plot>
      <Legend
        items={[
          { label: tr("nodos $x_j$", "nodes $x_j$"), color: 'var(--viz-1)', kind: 'dot' },
          { label: tr("pesos $w_j$", "weights $w_j$"), color: 'var(--viz-1)', kind: 'area' },
          { label: tr('$\\omega(x) = \\prod_j (x - x_j)$, escalado', '$\\omega(x) = \\prod_j (x - x_j)$, scaled'), color: 'var(--viz-7)', kind: 'dash' },
          ...(ghost ? [{ label: `${tr('ceros de', 'zeros of')} $P_${n}$`, color: 'var(--ink-3)', kind: 'dash' as const }] : []),
        ]}
      />
      <CosineBars c={cosines} narrow={narrow} locale={locale} />
    </Widget>
  );
}


/** Barras de log₁₀ |cos ∠(ω, P_k)| sobre un suelo en 10⁻¹⁴: una barra a ras de suelo significa ω ⊥ P_k. */
function CosineBars({ c, narrow, locale }: { c: number[]; narrow: boolean; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const lo = -14;
  const n = c.length;
  const h = c.map((v) => Math.max(lo, Math.log10(Math.max(1e-300, Math.abs(v)))) - lo); // altura sobre el suelo
  const xr: [number, number] = [-1.3, Math.max(n, 2) - 0.4];
  return (
    <div style={{ marginTop: '0.4rem' }}>
      <div style={{ font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.15rem' }}>
        <RichText text={tr("$\\abs{\\cos\\angle(\\omega, P_k)}$ en escala logarítmica: una barra a ras de suelo significa $\\omega \\perp P_k$", "$\\abs{\\cos\\angle(\\omega, P_k)}$ on a log scale: a bar at the floor means $\\omega \\perp P_k$")} />
      </div>
      <Plot x={xr} y={[-2.6, 15.5]} equal={false} height={narrow ? 120 : 130} grid={false} ticks={false} axes={false} ariaLabel={tr("Ortogonalidad del polinomio nodal con cada P_k", "Orthogonality of the nodal polynomial to each P_k")}>
        {[0, 7, 14].map((y) => (
          <g key={y}>
            <Segment from={[-0.6, y]} to={[xr[1], y]} color="var(--ink-3)" width={1} dashed opacity={0.5} />
            <Label at={[-0.95, y]} text={y === 14 ? '1' : y === 7 ? '1e−7' : '1e−14'} size={10} />
          </g>
        ))}
        {h.map((v, k) => (
          <g key={k}>
            <Polygon
              points={[
                [k - 0.28, 0],
                [k + 0.28, 0],
                [k + 0.28, Math.max(v, 0.15)],
                [k - 0.28, Math.max(v, 0.15)],
              ]}
              fill={v <= 4 ? 'var(--viz-3)' : 'var(--viz-2)'}
              fillOpacity={0.6}
              stroke={v <= 4 ? 'var(--viz-3)' : 'var(--viz-2)'}
              width={1}
            />
            <Label at={[k, -1.5]} tex={`P_{${k}}`} size={11} />
          </g>
        ))}
      </Plot>
    </div>
  );
}
