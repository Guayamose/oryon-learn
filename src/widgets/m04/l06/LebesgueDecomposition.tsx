import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Segment, PointMark, Slider, Segmented, Readout, Legend, RichText, type Vec2 } from '@/widgets/kit';
import { PlotText, panelTitle, twoCols, useNarrow, fx, sci, cantorF } from './lib';

/**
 * Interactivo (extra) de m04-l06: la descomposición de Lebesgue como una derivada que se calcula con lupa.
 * La ley ν = m_d·(átomos) + m_a·(Beta(2,2)) + m_c·(Cantor) se apila en capas en su función de distribución. Se mide
 * R(h) = ν((x₀−h, x₀+h])/(2h) al encoger h: en un átomo explota como 1/h, en un punto con densidad converge a ella
 * y en el conjunto de Cantor la parte singular se dispara o se apaga según el punto, nunca converge a una densidad.
 */

const ATOMS: { x: number; p: number }[] = [
  { x: 0.2, p: 0.6 },
  { x: 0.75, p: 0.4 },
];
const C_D = 'var(--viz-7)';
const C_A = 'var(--viz-1)';
const C_C = 'var(--viz-2)';
const JMAX = 16;

const Fd = (x: number) => ATOMS.reduce((s, a) => s + (a.x <= x ? a.p : 0), 0);
const Fa = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 3 * x * x - 2 * x * x * x);
const Fc = (x: number) => cantorF(x);
const dens = (x: number) => (x <= 0 || x >= 1 ? 0 : 6 * x * (1 - x));

/** ¿está x en el conjunto de Cantor (sin un 1 en sus primeros 14 dígitos ternarios)? */
function inCantor(x: number): boolean {
  if (x < 0 || x > 1) return false;
  let t = x;
  for (let i = 0; i < 14; i++) {
    t *= 3;
    const d = Math.floor(t + 1e-12);
    t -= d;
    if (d === 1 && t > 1e-9) return false;
    if (d >= 3) return true;
  }
  return true;
}

type Preset = 'atom' | 'dens' | 'cantor' | 'free';

export default function LebesgueDecomposition({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [wd, setWd] = useState(0.25);
  const [wa, setWa] = useState(0.45);
  const [wc, setWc] = useState(0.3);
  const [x0, setX0] = useState(0.2);
  const [j, setJ] = useState(3);
  const [preset, setPreset] = useState<Preset>('atom');
  const narrow = useNarrow();

  const tot = wd + wa + wc || 1;
  const md = wd / tot;
  const ma = wa / tot;
  const mc = wc / tot;

  const pick = (p: Preset) => {
    setPreset(p);
    if (p === 'atom') setX0(0.2);
    if (p === 'dens') setX0(0.4);
    if (p === 'cantor') setX0(0.25);
  };
  const reset = () => {
    setWd(0.25);
    setWa(0.45);
    setWc(0.3);
    setJ(3);
    pick('atom');
  };

  const h = 2 ** -j;
  const ratios = (jj: number) => {
    const hh = 2 ** -jj;
    const lo = x0 - hh;
    const hi = x0 + hh;
    return {
      d: (md * (Fd(hi) - Fd(lo))) / (2 * hh),
      a: (ma * (Fa(hi) - Fa(lo))) / (2 * hh),
      c: (mc * (Fc(hi) - Fc(lo))) / (2 * hh),
    };
  };
  const now = ratios(j);

  // capas apiladas de F
  const layers = useMemo(() => {
    const xs: number[] = [];
    const N = 500;
    for (let i = 0; i <= N; i++) xs.push(i / N);
    for (const a of ATOMS) xs.push(a.x - 1e-7, a.x);
    xs.sort((p, q) => p - q);
    const l1 = xs.map((x) => md * Fd(x));
    const l2 = xs.map((x, i) => l1[i] + ma * Fa(x));
    const l3 = xs.map((x, i) => l2[i] + mc * Fc(x));
    const last = xs.length - 1;
    const band = (top: number[], bottom: number[]): Vec2[] => [...xs.map((x, i) => [x, top[i]] as Vec2), ...xs.map((_, i) => [xs[last - i], bottom[last - i]] as Vec2)];
    const zero = xs.map(() => 0);
    return {
      d: band(l1, zero),
      a: band(l2, l1),
      c: band(l3, l2),
      top: xs.map((x, i) => [x, l3[i]] as Vec2),
    };
  }, [md, ma, mc]);

  // R(h) en escala logarítmica para j = 0..JMAX
  const curves = useMemo(() => {
    const mk = (key: 'd' | 'a' | 'c' | 't') => {
      const pts: Vec2[] = [];
      for (let jj = 0; jj <= JMAX; jj++) {
        const r = ratios(jj);
        const v = key === 't' ? r.d + r.a + r.c : r[key];
        pts.push([jj, v > 1e-12 ? Math.log10(v) : NaN]);
      }
      return pts;
    };
    return { d: mk('d'), a: mk('a'), c: mk('c'), t: mk('t') };
  }, [md, ma, mc, x0]); // eslint-disable-line react-hooks/exhaustive-deps

  const atomHere = ATOMS.find((a) => Math.abs(a.x - x0) < 1e-9);
  const cant = inCantor(x0);
  const verdict = atomHere
    ? en ? `At an atom, $R(h) \\approx m/(2h)$ with $m = ${fx(md * atomHere.p, 3)}$: it grows without bound, since $\\nu(\\{x_0\\}) > 0$ but $\\lambda(\\{x_0\\}) = 0$.` : `En un átomo, $R(h) \\approx m/(2h)$ con $m = ${fx(md * atomHere.p, 3)}$: sube sin cota, ya que $\\nu(\\{x_0\\}) > 0$ pero $\\lambda(\\{x_0\\}) = 0$.`
    : cant
      ? (en ? "At a point in the Cantor set, the singular part has no atom but its ratio grows without bound, like $h^{\\log 2/\\log 3 - 1}$ with small oscillations: slower than at an atom, and without converging to a finite density." : 'En un punto del conjunto de Cantor, la parte singular no tiene átomo pero su razón crece sin cota, como $h^{\\log 2/\\log 3 - 1}$ y con pequeñas oscilaciones: más despacio que en un átomo, y sin converger a ninguna densidad finita.')
      : (en ? "Away from the atoms and Cantor set, only the absolutely continuous part survives as $h$ shrinks: $R(h)$ converges to its density." : 'Fuera de los átomos y de Cantor, lo único que sobrevive al encoger $h$ es la parte absolutamente continua: $R(h)$ converge a su densidad.');

  const yTop = 5;
  const yBot = -2.2;
  const logTicks = [-2, 0, 2, 4];
  const TICK_LABELS: Record<number, string> = { [-2]: '10⁻²', 0: '1', 2: '10²', 4: '10⁴' };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Distribute mass among the three parts and choose where to look. Decrease $h$ using slider $j$ and observe how each part of $R(h)$ behaves." : "Reparte la masa entre las tres partes y elige dónde mirar. Baja $h$ con el deslizador $j$ y observa cómo se comporta cada parte de $R(h)$."}
      controls={
        <>
          <Slider label={en ? "Weight of atoms" : "Peso de los átomos"} value={wd} min={0} max={1} step={0.01} onChange={setWd} color={C_D} />
          <Slider label={en ? "Weight of the density part" : "Peso de la parte con densidad"} value={wa} min={0} max={1} step={0.01} onChange={setWa} color={C_A} />
          <Slider label={en ? "Weight of the Cantor part" : "Peso de la parte de Cantor"} value={wc} min={0} max={1} step={0.01} onChange={setWc} color={C_C} />
          <Segmented<Preset>
            label={en ? "Where to look" : "Dónde mirar"}
            value={preset}
            onChange={pick}
            options={[
              { value: 'atom', label: (en ? "Atom" : 'Átomo') },
              { value: 'dens', label: en ? 'Density' : 'Densidad' },
              { value: 'cantor', label: 'Cantor' },
              { value: 'free', label: en ? 'Free' : 'Libre' },
            ]}
          />
          <Slider label={en ? "Point $x_0$" : "Punto $x_0$"} value={x0} min={0.01} max={0.99} step={0.001} onChange={(v) => { setX0(v); setPreset('free'); }} />
          <Slider label={en ? "Magnifier: $h = 2^{-j}$, $j$" : "Lupa: $h = 2^{-j}$, $j$"} value={j} min={0} max={JMAX} step={1} onChange={setJ} format={(v) => `${v}  (h = ${sci(2 ** -v, 2)})`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Masses: atoms / density / Cantor" : "Masas: átomos / densidad / Cantor"} value={`${fx(md, 2)} / ${fx(ma, 2)} / ${fx(mc, 2)}`} />
          <Readout label="$R(h)$ total" value={sci(now.d + now.a + now.c, 3)} emphasis />
          <Readout label={en ? "from atoms" : "de los átomos"} value={sci(now.d, 3)} color={C_D} />
          <Readout label={en ? "from the density part" : "de la parte con densidad"} value={sci(now.a, 3)} color={C_A} />
          <Readout label={en ? "from the Cantor part" : "de la parte de Cantor"} value={sci(now.c, 3)} color={C_C} />
          <Readout label={en ? "Limiting density of the a.c. part at $x_0$" : "Densidad límite de la parte a.c. en $x_0$"} value={fx(ma * dens(x0), 3)} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Distribution function $F$ as three stacked layers" : "La función de distribución $F$ como tres capas apiladas"} />
          </div>
          <Plot x={[0, 1]} y={[-0.04, 1.06]} equal={false} height={narrow ? 250 : 290} grid={false} ticks margin={{ left: 36, right: 12, top: 10, bottom: 24 }} ariaLabel={en ? "Distribution function as the sum of discrete and continuous parts and the Cantor staircase" : "Función de distribución como suma de una parte discreta, una continua y la escalera de Cantor"}>
            <Polygon points={layers.d} fill={C_D} fillOpacity={0.45} width={0} />
            <Polygon points={layers.a} fill={C_A} fillOpacity={0.4} width={0} />
            <Polygon points={layers.c} fill={C_C} fillOpacity={0.45} width={0} />
            <Curve points={layers.top} color="var(--ink)" width={2} />
            {/* la lupa */}
            <Polygon points={[[Math.max(0, x0 - h), -0.04], [Math.min(1, x0 + h), -0.04], [Math.min(1, x0 + h), 1.06], [Math.max(0, x0 - h), 1.06]]} fill="var(--ink)" fillOpacity={0.12} width={0} />
            <Segment from={[x0, -0.04]} to={[x0, 1.06]} color="var(--ink)" width={1.5} dashed />
            <PointMark at={[x0, Math.min(1, layers.top.reduce((best, p) => (Math.abs(p[0] - x0) < Math.abs(best[0] - x0) ? p : best), layers.top[0])[1])]} color="var(--ink)" r={4.5} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$\\log_{10} R(h)$ as the window shrinks ($j$ increases, $h$ decreases)" : "$\\log_{10} R(h)$ al encoger la lupa ($j$ crece, $h$ disminuye)"} />
          </div>
          <Plot x={[-0.4, JMAX + 0.4]} y={[yBot - 0.7, yTop]} equal={false} height={narrow ? 250 : 290} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 10, bottom: 8 }} ariaLabel={en ? "Ratio of mass to length versus window size" : "Razón de masa a longitud en función del tamaño de la lupa"}>
            {logTicks.map((t) => (
              <g key={t}>
                <Segment from={[0, t]} to={[JMAX, t]} color="var(--viz-grid)" width={1} />
                <PlotText at={[0, t]} anchor="start" offset={[4, -9]} style={{ fontWeight: 400, fontSize: 10.5 }}>{`R = ${TICK_LABELS[t]}`}</PlotText>
              </g>
            ))}
            {[0, 4, 8, 12, 16].map((v) => (
              <g key={v}>
                <Segment from={[v, yBot]} to={[v, yTop]} color="var(--viz-grid)" width={1} />
                <PlotText at={[v, yBot - 0.4]} anchor={v === 16 ? 'end' : 'middle'} offset={[v === 16 ? 6 : 0, 0]} style={{ fontWeight: 400, fontSize: 11 }}>{v === 16 ? '16  (j)' : String(v)}</PlotText>
              </g>
            ))}
            <Curve points={curves.d} color={C_D} width={2.2} />
            <Curve points={curves.a} color={C_A} width={2.2} />
            <Curve points={curves.c} color={C_C} width={2.2} />
            <Curve points={curves.t} color="var(--ink)" width={3} />
            <Segment from={[j, yBot]} to={[j, yTop]} color="var(--ink-3)" width={1.25} dashed />
            {Number.isFinite(curves.t[j][1]) && <PointMark at={[j, curves.t[j][1]]} color="var(--ink)" r={5} />}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "atoms" : 'átomos'), color: C_D, kind: 'area' },
            { label: (en ? "density part" : 'parte con densidad'), color: C_A, kind: 'area' },
            { label: (en ? "Cantor part" : 'parte de Cantor'), color: C_C, kind: 'area' },
            { label: '$R(h)$ total', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem', fontSize: '0.88rem', color: 'var(--ink-2)' }}>
        <RichText text={verdict} />
      </div>
    </Widget>
  );
}
