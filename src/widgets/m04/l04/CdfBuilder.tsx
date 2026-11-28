import type { Locale } from '@/lib/i18n';
const LABEL_EN: Record<string, string> = {
  "Continua (campana)": "Continuous (bell)",
  "Discreta (escalera)": "Discrete (staircase)",
  "Mixta: rampa, átomo, hueco": "Mixed: ramp, atom, gap",
  "Con un hueco (tramo plano)": "With a gap (flat stretch)"
};
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Segment,
  PointMark,
  Slider,
  Segmented,
  Select,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  rng,
  clamp,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { piecewiseLaw, MonoCurve, cdfBreaks, quantileBreaks, Bars, PlotText, panelTitle, twoCols, useNarrow, ksDistance, fx, type Piece } from './lib';

/*
  Interactivo 1 de m04-l04: constructor de funciones de distribución.
  Pregunta: ¿qué funciones son una función de distribución y qué ley describe cada una?
  El lector arrastra los nudos de una poligonal creciente. Dos nudos con la misma x forman un salto (un átomo) y dos
  con la misma y forman un tramo plano (un hueco); entre medias, una rampa (densidad uniforme). La plataforma
  corrige el trazo para que F sea creciente y continua por la derecha, muestra la ley resultante, la inversa
  generalizada F⁻¹ (el reflejo de F, con los saltos y los tramos planos intercambiados) y el histograma de muestras
  F⁻¹(U), que coincide con la ley dibujada.
*/

const XMIN = 0;
const XMAX = 6;
const BINS = 48; // anchura 0.125: bordes exactos en binario, los átomos caen siempre sobre un borde

type Knots = Vec2[];
const PRESETS: Record<string, { label: string; knots: Knots }> = {
  mixed: {
    label: 'Mixta: rampa, átomo, hueco',
    knots: [[0.5, 0], [1.5, 0.3], [1.5, 0.6], [3, 0.6], [4, 0.85], [4.5, 0.85], [4.5, 1]],
  },
  smooth: {
    label: 'Continua (campana)',
    knots: [[0.5, 0], [1.5, 0.06], [2.5, 0.25], [3.25, 0.5], [4, 0.75], [5, 0.94], [5.8, 1]],
  },
  discrete: {
    label: 'Discreta (escalera)',
    knots: [[1, 0], [1, 0.2], [2.5, 0.2], [2.5, 0.7], [4, 0.7], [4, 1], [5, 1]],
  },
  gap: {
    label: 'Con un hueco (tramo plano)',
    knots: [[0.5, 0], [1.25, 0.25], [2, 0.5], [3, 0.5], [4, 0.5], [4.75, 0.75], [5.5, 1]],
  },
};

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;

function toPieces(ks: Knots): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < ks.length - 1; i++) {
    const dx = ks[i + 1][0] - ks[i][0];
    const dy = ks[i + 1][1] - ks[i][1];
    if (dy < 1e-9) continue;
    if (dx < 1e-9) out.push({ type: 'atom', x: ks[i][0], p: dy });
    else out.push({ type: 'ramp', a: ks[i][0], b: ks[i + 1][0], m: dy });
  }
  return out;
}

export default function CdfBuilder({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [preset, setPreset] = useState('mixed');
  const [knots, setKnots] = useState<Knots>(PRESETS.mixed.knots);
  const [fixed, setFixed] = useState(false);
  const [xs, setXs] = useState(2.2);
  const [us, setUs] = useState(0.45);
  const [n, setN] = useState<'200' | '2000' | '20000'>('2000');
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();

  const pieces = useMemo(() => toPieces(knots), [knots]);
  const law = useMemo(() => piecewiseLaw(pieces, [XMIN, XMAX]), [pieces]);
  const N = knots.length;

  /** Mueve el nudo i corrigiendo el trazo: el orden en x y en y se conserva, y los nudos apilados (un salto) viajan juntos. */
  const move = (i: number, raw: Vec2) => {
    const ks = knots.map((k) => [k[0], k[1]] as Vec2);
    let a = i;
    let b = i;
    while (a > 0 && same(ks[a - 1][0], ks[i][0])) a--;
    while (b < N - 1 && same(ks[b + 1][0], ks[i][0])) b++;
    const leftX = a > 0 ? ks[a - 1][0] : XMIN;
    const rightX = b < N - 1 ? ks[b + 1][0] : XMAX;
    let x = clamp(Math.round(raw[0] / 0.05) * 0.05, leftX, rightX);
    if (a > 0 && Math.abs(x - leftX) < 0.09) x = leftX;
    if (b < N - 1 && Math.abs(x - rightX) < 0.09) x = rightX;
    const yLo = i > 0 ? ks[i - 1][1] : 0;
    const yHi = i < N - 1 ? ks[i + 1][1] : 1;
    let y = i === 0 ? 0 : i === N - 1 ? 1 : clamp(raw[1], yLo, yHi);
    if (i > 0 && i < N - 1) {
      if (Math.abs(y - yLo) < 0.03) y = yLo;
      if (Math.abs(y - yHi) < 0.03) y = yHi;
    }
    setFixed(raw[0] < leftX - 0.06 || raw[0] > rightX + 0.06 || (i > 0 && i < N - 1 && (raw[1] < yLo - 0.03 || raw[1] > yHi + 0.03)));
    for (let k = a; k <= b; k++) ks[k][0] = x;
    ks[i][1] = y;
    setKnots(ks);
    setPreset('custom');
  };

  const reset = (k = 'mixed') => {
    setKnots(PRESETS[k].knots.map((p) => [p[0], p[1]] as Vec2));
    setPreset(k);
    setFixed(false);
  };

  // muestras por inversión: F⁻¹(U) con U uniforme
  const count = Number(n);
  const samples = useMemo(() => {
    const r = rng(seed);
    const arr: number[] = new Array(count);
    for (let j = 0; j < count; j++) arr[j] = law.Q(Math.min(1 - 1e-12, Math.max(1e-12, r.uniform())));
    return arr;
  }, [law, count, seed]);

  const ks = useMemo(() => ksDistance([...samples].sort((p, q) => p - q), law.F, law.Fl), [samples, law]);

  const h = (XMAX - XMIN) / BINS;
  const hist = useMemo(() => {
    const atomXs = law.atoms.map((a) => a.x);
    const emp = new Array(BINS).fill(0);
    const atomCnt = atomXs.map(() => 0);
    for (const s of samples) {
      const ai = atomXs.indexOf(s);
      if (ai >= 0) atomCnt[ai]++;
      else {
        const b = Math.min(BINS - 1, Math.max(0, Math.ceil((s - XMIN) / h) - 1));
        emp[b]++;
      }
    }
    const atomCum = (x: number) => law.atoms.reduce((s, a) => s + (a.x <= x ? a.p : 0), 0);
    const th = emp.map((_, b) => {
      const lo = XMIN + b * h;
      const hi = lo + h;
      return law.F(hi) - atomCum(hi) - (law.F(lo) - atomCum(lo));
    });
    return { emp: emp.map((c) => c / count), th, atomEmp: atomCnt.map((c) => c / count) };
  }, [law, samples, count, h]);

  const yMax = Math.max(0.06, ...hist.emp, ...hist.th, ...hist.atomEmp, ...law.atoms.map((a) => a.p)) * 1.18;

  // lecturas
  const atomMass = law.atoms.reduce((s, a) => s + a.p, 0);
  const rampMass = pieces.reduce((s, p) => s + (p.type === 'ramp' ? p.m : 0), 0);
  const Fx = law.F(xs);
  const Fxl = law.Fl(xs);
  const qu = law.Q(us);
  const atomsText = law.atoms.length ? law.atoms.map((a) => `${fx(a.x, 2)} (${fx(a.p, 2)})`).join(',  ') : (en ? "none" : 'ninguno');
  const dens = pieces.filter((p): p is Extract<Piece, { type: 'ramp' }> => p.type === 'ramp').map((p) => fx(p.m / (p.b - p.a), 2));

  const hF = narrow ? 250 : 300;
  const margin = { left: 34, right: 12, top: 10, bottom: 24 };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => reset()}
      hint={en ? "Drag the blue knots. Put two at the same height to create a gap, or at the same $x$ to create an atom. The orange and gray probes read $F^{-1}(u)$ and $F(x)$." : "Arrastra los nudos azules. Pon dos a la misma altura para abrir un hueco y dos a la misma $x$ para crear un átomo. Las sondas naranja y gris leen $F^{-1}(u)$ y $F(x)$."}
      controls={
        <>
          <Select
            label={en ? "Starting point" : "Punto de partida"}
            value={preset}
            options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? (LABEL_EN[v.label] ?? v.label) : v.label })), ...(preset === 'custom' ? [{ value: 'custom', label: (en ? "Your drawing" : 'Tu dibujo') }] : [])]}
            onChange={(k) => k !== 'custom' && reset(k)}
          />
          <Slider label={en ? "Probe $x^*$" : "Sonda $x^*$"} value={xs} min={XMIN} max={XMAX} step={0.01} onChange={setXs} />
          <Slider label={en ? "Probe $u^*$" : "Sonda $u^*$"} value={us} min={0.01} max={0.99} step={0.01} onChange={setUs} color="var(--viz-2)" />
          <Segmented label={en ? "Samples" : "Muestras"} value={n} options={[{ value: '200', label: '200' }, { value: '2000', label: '2000' }, { value: '20000', label: '20 000' }]} onChange={setN} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New samples" : "Nuevas muestras"}</Button>
        </>
      }
      readouts={
        <>
          {fixed && (
            <Callout tone="warn">
              <RichText text={en ? "Curve corrected: $F$ cannot decrease or cross its neighbors. It remains right-continuous." : "Trazo corregido: $F$ no puede decrecer ni cruzar a sus vecinos. Queda continua por la derecha."} />
            </Callout>
          )}
          <Readout label={en ? "Mass of the atoms" : "Masa de los átomos"} value={fx(atomMass, 2)} />
          <Readout label={en ? "Mass with a density" : "Masa con densidad"} value={fx(rampMass, 2)} />
          <Readout label={en ? "Singular mass" : "Masa singular"} value="0.00" />
          <Readout label={en ? "$F(x^*)$ and $F(x^{*}-)$" : "$F(x^*)$ y $F(x^{*}-)$"} value={`${fx(Fx, 3)}  ${en ? "and" : "y"}  ${fx(Fxl, 3)}`} />
          <Readout label="$\Pr(X = x^*)$" value={fx(Fx - Fxl, 3)} emphasis={Fx - Fxl > 1e-9} />
          <Readout label="$F^{-1}(u^*)$" value={fx(qu, 3)} color="var(--viz-2)" />
          <Readout label={en ? "$F(F^{-1}(u^*))$ versus $u^*$" : "$F(F^{-1}(u^*))$ frente a $u^*$"} value={`${fx(law.F(qu), 3)} ≥ ${fx(us, 3)}`} />
          <Readout label="$\sup_x \abs{F_n - F}$" value={`${fx(ks, 4)}  (1/√n = ${fx(1 / Math.sqrt(count), 4)})`} />
          <Readout label={en ? "Atoms (mass)" : "Átomos (masa)"} value={atomsText} />
          <Readout label={en ? "Density of each ramp, from left to right" : "Densidad de cada rampa, de izquierda a derecha"} value={dens.length ? dens.join('  ·  ') : (en ? "none" : 'ninguna')} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$F(x) = \\Pr(X \\le x)$: drag the knots" : "$F(x) = \\Pr(X \\le x)$: arrastra los nudos"} />
          </div>
          <Plot x={[XMIN, XMAX]} y={[0, 1.06]} equal={false} height={hF} grid="major" xStep={1} yStep={0.25} margin={margin} ariaLabel={en ? "Distribution function drawn by the reader" : "Función de distribución dibujada por el lector"}>
            <Segment from={[XMIN, 1]} to={[XMAX, 1]} color="var(--ink-3)" width={1} dashed opacity={0.6} />
            <MonoCurve f={law.F} breaks={cdfBreaks(law)} t0={XMIN} t1={XMAX} color={ROLE.u} />
            {/* sonda en x */}
            <Segment from={[xs, 0]} to={[xs, Fx]} color="var(--ink-2)" width={1.25} dashed />
            {Fxl < Fx - 1e-9 && <PointMark at={[xs, Fxl]} color="var(--ink-2)" r={4} hollow />}
            <PointMark at={[xs, Fx]} color="var(--ink-2)" r={4.5} />
            {/* sonda en u: el punto (F⁻¹(u), u) y su caída al eje */}
            <Segment from={[0, us]} to={[qu, us]} color="var(--viz-2)" width={1.5} dashed />
            <Segment from={[qu, us]} to={[qu, 0]} color="var(--viz-2)" width={1.5} dashed />
            <PointMark at={[qu, us]} color="var(--viz-2)" r={5} />
            {knots.map((k, i) => (
              <Draggable key={i} value={k} onChange={(p) => move(i, p)} color={ROLE.u} r={5.5} name={en ? `curve knot ${i + 1}` : `nudo ${i + 1} de la poligonal`} />
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$F^{-1}(u) = \\inf\\{x : F(x) \\ge u\\}$: the reflection of $F$" : "$F^{-1}(u) = \\inf\\{x : F(x) \\ge u\\}$: el reflejo de $F$"} />
          </div>
          <Plot x={[0, 1]} y={[XMIN, XMAX]} equal={false} height={hF} grid="major" xStep={0.25} yStep={1} margin={margin} ariaLabel={en ? "Generalized inverse of the distribution function" : "Inversa generalizada de la función de distribución"}>
            <MonoCurve f={(u) => law.Q(Math.min(1 - 1e-9, Math.max(1e-9, u)))} breaks={quantileBreaks(law)} t0={0} t1={1} color="var(--viz-5)" />
            <Segment from={[us, XMIN]} to={[us, qu]} color="var(--viz-2)" width={1.5} dashed />
            <Segment from={[0, qu]} to={[us, qu]} color="var(--viz-2)" width={1.5} dashed />
            <PointMark at={[us, qu]} color="var(--viz-2)" r={5} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Frequency of $F^{-1}(U_1), \\dots, F^{-1}(U_n)$ per bin (bars) versus the mass given by $F$ (marks)" : "Frecuencia de $F^{-1}(U_1), \\dots, F^{-1}(U_n)$ por casilla (barras) frente a la masa que dice $F$ (marcas)"} />
        </div>
        <Plot x={[XMIN, XMAX]} y={[0, yMax]} equal={false} height={narrow ? 150 : 170} grid={false} xStep={1} margin={margin} ariaLabel={en ? "Sample histogram and theoretical mass" : "Histograma de las muestras y masa teórica"}>
          <Bars x0s={hist.emp.map((_, b) => XMIN + b * h)} x1s={hist.emp.map((_, b) => XMIN + (b + 1) * h)} hs={hist.emp} color="var(--viz-3)" />
          {hist.th.map((m, b) => m > 0 && <Segment key={b} from={[XMIN + b * h + 0.15 * h, m]} to={[XMIN + (b + 0.85) * h, m]} color="var(--ink)" width={2} />)}
          {law.atoms.map((a, i) => (
            <g key={i}>
              <Bars x0s={[a.x - 0.05]} x1s={[a.x + 0.05]} hs={[hist.atomEmp[i]]} color="var(--viz-3)" gap={0} />
              <PointMark at={[a.x, a.p]} color="var(--ink)" r={4} hollow />
              <PlotText at={[a.x, a.p]} offset={[0, -14]}>{fx(a.p, 2)}</PlotText>
            </g>
          ))}
        </Plot>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: '$F$', color: ROLE.u, kind: 'line' },
            { label: '$F^{-1}$', color: 'var(--viz-5)', kind: 'line' },
            { label: (en ? "probe $u^*$" : 'sonda $u^*$'), color: 'var(--viz-2)', kind: 'dash' },
            { label: (en ? "samples" : 'muestras'), color: 'var(--viz-3)', kind: 'area' },
            { label: (en ? "exact mass" : 'masa exacta'), color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
