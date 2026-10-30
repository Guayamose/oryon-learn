import { useMemo, useState } from 'react';
import { Widget, Plot, usePlot, FunctionGraph, Segment, PointMark, Draggable, Polygon, Slider, Select, Toggle, Readout, Callout, RichText, Legend, useNarrow, ROLE } from '@/widgets/kit';
import { WITNESS, firstViolation, minimalC, sci, sciFromLog10, type WitnessPreset } from './lib';

/*
  Interactivo 2 de m08-l01: testigos de la definición de O grande.
  Pregunta: ¿qué significa «existen c y n0 tales que, para todo n >= n0, f(n) <= c·g(n)»?
  El lector fija c y n0 (con deslizadores o arrastrando n0). Arriba, f frente a c·g; abajo, el cociente f/g frente
  a la altura c: la definición dice que el cociente debe quedar por debajo de c desde n0 en adelante. Si la
  relación es falsa, el interactivo muestra el n que rompe la elección actual, por grande que sea c.
*/

const DEFAULTS: Record<string, { logc: number; n0: number }> = {
  poly: { logc: Math.log10(4), n0: 3 },
  'nlogn-n2': { logc: 0, n0: 2 },
  'n2-nlogn': { logc: 0, n0: 2 },
  slow: { logc: 0, n0: 2 },
};

/** Texto SVG en coordenadas del plano (tinta, con halo del color de fondo). */
function PlotText({ at, children, anchor = 'middle', offset = [0, 0] }: { at: [number, number]; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: [number, number] }) {
  const { sx, sy } = usePlot();
  return (
    <text
      x={Math.round((sx(at[0]) + offset[0]) * 100) / 100}
      y={Math.round((sy(at[1]) + offset[1]) * 100) / 100}
      textAnchor={anchor}
      dominantBaseline="middle"
      style={{ fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 600, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' }}
    >
      {children}
    </text>
  );
}

const PLAIN: Record<string, string> = {
  poly: 'f = 3n² + 10n,  g = n²',
  'nlogn-n2': 'f = n log n,  g = n²',
  'n2-nlogn': 'f = n²,  g = n log n',
  'n2-2n': 'f = n²,  g = 2ⁿ',
  shift: 'f = 2ⁿ⁺¹,  g = 2ⁿ',
  double: 'f = 2²ⁿ,  g = 2ⁿ',
  slow: 'f = n log n,  g = 100 n',
  'lin-quad': 'f = 100 n,  g = n²',
};

const fmtC = (c: number) => (c >= 100 ? String(Math.round(c)) : c >= 10 ? c.toFixed(1) : c.toFixed(2));

export default function BigOWitness() {
  const [id, setId] = useState('poly');
  const [logc, setLogc] = useState(DEFAULTS.poly.logc);
  const [n0, setN0] = useState(DEFAULTS.poly.n0);
  const [reveal, setReveal] = useState(false);
  const narrow = useNarrow();

  const P: WitnessPreset = WITNESS.find((w) => w.id === id) ?? WITNESS[0];
  const c = 10 ** logc;
  const N = P.nmax;

  const choose = (k: string) => {
    setId(k);
    const d = DEFAULTS[k] ?? { logc: 0, n0: 1 };
    setLogc(d.logc);
    setN0(d.n0);
    setReveal(false);
  };

  const viol = useMemo(() => firstViolation(P, c, n0), [P, c, n0]);
  const cmin = useMemo(() => minimalC(P, n0), [P, n0]);
  const violInPlot = viol && viol.n !== null && viol.n <= N ? viol.n : null;

  // alturas de los dos paneles
  const { ymax, rmax } = useMemo(() => {
    let yM = 0;
    let rM = 0;
    for (let n = 1; n <= N; n += Math.max(1, N / 200)) {
      const cg = c * P.g(n);
      yM = Math.max(yM, cg, Math.min(P.f(n), 3 * cg + 1e-9));
      rM = Math.max(rM, Math.min(P.f(n) / Math.max(P.g(n), 1e-9), 6 * c));
    }
    return { ymax: yM * 1.12 || 1, rmax: Math.max(rM * 1.1, c * 1.6) };
  }, [P, c, N]);
  const ratio = (n: number) => P.f(n) / Math.max(P.g(n), 1e-12);

  const fmtN = (v: { n: number | null; lnN: number }) => (v.n !== null ? String(v.n) : sciFromLog10(v.lnN / Math.LN10, 1));

  const verdict = (() => {
    if (viol) {
      const tail = P.truth ? 'Sube $c$ o $n_0$.' : 'Puedes subir $c$, pero siempre habrá un $n$ mayor que rompa la cota.';
      if (viol.n !== null && viol.n >= n0) {
        const fv = P.f(viol.n);
        const gv = c * P.g(viol.n);
        return {
          tone: 'warn' as const,
          text: `La desigualdad falla en $n = ${viol.n}$: $f(${viol.n}) = ${sci(fv, 2)}$ y $c\\,g(${viol.n}) = ${sci(gv, 2)}$. ${tail}`,
        };
      }
      return {
        tone: 'warn' as const,
        text: `Con $c = ${fmtC(c)}$ el primer $n \\ge n_0$ que rompe la desigualdad es $n \\approx ${fmtN(viol)}$. ${tail}`,
      };
    }
    if (P.truth) return { tone: 'good' as const, text: `Testigo válido: $f(n) \\le ${fmtC(c)}\\, g(n)$ para todo $n \\ge ${n0}$. Cualquier $c$ mayor también sirve; el menor posible con este $n_0$ es $${sci(cmin, 3)}$.` };
    return { tone: 'info' as const, text: 'En el rango explorado (hasta $n = e^{10^6}$) todavía no rompe, pero el cociente no está acotado: no existe ningún testigo.' };
  })();

  const plotH = narrow ? 210 : 260;
  const ratioH = narrow ? 120 : 140;
  const xStep = N <= 14 ? 2 : N <= 40 ? 5 : N <= 120 ? 20 : 50;

  return (
    <Widget
      layout="bottom"
      onReset={() => choose(id)}
      hint="Fija $c$ y $n_0$ (o arrastra $n_0$ por el eje). La definición exige que $f(n) \le c\,g(n)$ para TODOS los $n \ge n_0$."
      controls={
        <>
          <Select<string> label="Pareja f, g" value={id} onChange={choose} options={WITNESS.map((w) => ({ value: w.id, label: PLAIN[w.id] ?? w.id }))} />
          <Slider label="Constante $c$" value={logc} min={-1} max={3} step={0.01} onChange={setLogc} format={() => fmtC(c)} color={ROLE.v} />
          <Slider label="Umbral $n_0$" value={n0} min={1} max={N} step={1} onChange={setN0} format={(v) => String(v)} color={ROLE.u} />
          <Toggle label="Revelar el porqué" checked={reveal} onChange={setReveal} />
        </>
      }
      readouts={
        <>
          <Readout label="$f(n)$" value={P.fTex} tex />
          <Readout label="$g(n)$" value={P.gTex} tex />
          <Readout label="¿Es $f = O(g)$?" value={reveal ? (P.truth ? 'sí' : 'no') : 'por descubrir'} emphasis={reveal} />
          <Readout label="$c$ mínimo con este $n_0$" value={Number.isFinite(cmin) ? sci(cmin, 3) : 'no existe'} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
          {reveal && (
            <Callout tone="info">
              <RichText text={P.why} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={`$f(n) = ${P.fTex}$ frente a $c\\,g(n) = ${fmtC(c)}\\,(${P.gTex})$`} />
        </div>
        <Plot x={[0, N]} y={[0, ymax]} equal={false} height={plotH} grid="major" xStep={xStep} ticks={!narrow} margin={{ left: narrow ? 8 : 50, right: 10, top: 8, bottom: narrow ? 8 : 22 }} ariaLabel="La función f y el múltiplo c por g">
          <Polygon points={[[n0, 0], [N, 0], [N, ymax], [n0, ymax]]} fill="var(--accent)" fillOpacity={0.07} />
          <FunctionGraph f={(n) => c * P.g(n)} domain={[1, N]} color={ROLE.v} width={2.25} samples={300} />
          <FunctionGraph f={(n) => P.f(n)} domain={[1, N]} color={ROLE.u} width={2.5} samples={300} />
          <Segment from={[n0, 0]} to={[n0, ymax]} color="var(--accent)" width={1.5} dashed />
          {violInPlot !== null && <PointMark at={[violInPlot, Math.min(P.f(violInPlot), ymax)]} color={ROLE.v} r={6} hollow />}
          <Draggable
            value={[n0, ymax * 0.06]}
            onChange={(q) => setN0(Math.min(N, Math.max(1, Math.round(q[0]))))}
            constrain={(q) => [Math.min(N, Math.max(1, Math.round(q[0]))), ymax * 0.06]}
            color="var(--accent)"
            r={8}
            label="n_0"
            labelOffset={[10, -14]}
            name="umbral n0"
          />
        </Plot>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.25rem' }}>
          <RichText text="Cociente $f(n)/g(n)$ frente a la altura $c$: debe quedar por debajo desde $n_0$" />
        </div>
        <Plot x={[0, N]} y={[0, rmax]} equal={false} height={ratioH} grid="major" xStep={xStep} ticks={false} margin={{ left: narrow ? 8 : 50, right: 10, top: 6, bottom: 6 }} ariaLabel="El cociente f entre g y la constante c">
          <Polygon points={[[n0, 0], [N, 0], [N, rmax], [n0, rmax]]} fill="var(--accent)" fillOpacity={0.07} />
          <Segment from={[0, c]} to={[n0, c]} color={ROLE.v} width={1.25} dashed opacity={0.6} />
          <Segment from={[n0, c]} to={[N, c]} color={ROLE.v} width={2.25} />
          <PlotText at={[N, c]} anchor="end" offset={[-6, c > rmax * 0.8 ? 12 : -10]}>{`c = ${fmtC(c)}`}</PlotText>
          <FunctionGraph f={ratio} domain={[1, N]} color={ROLE.e2} width={2.25} samples={300} />
          <Segment from={[n0, 0]} to={[n0, rmax]} color="var(--accent)" width={1.5} dashed />
          {violInPlot !== null && <PointMark at={[violInPlot, Math.min(ratio(violInPlot), rmax)]} color={ROLE.v} r={6} hollow />}
        </Plot>
        <div style={{ marginTop: 6 }}>
          <Legend
            items={[
              { label: '$f(n)$', color: ROLE.u, kind: 'line' },
              { label: '$c\\,g(n)$ y la altura $c$', color: ROLE.v, kind: 'line' },
              { label: '$f(n)/g(n)$', color: ROLE.e2, kind: 'line' },
              { label: 'primer $n \\ge n_0$ que rompe', color: ROLE.v, kind: 'dot' },
              { label: 'zona $n \\ge n_0$', color: 'var(--accent)', kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
