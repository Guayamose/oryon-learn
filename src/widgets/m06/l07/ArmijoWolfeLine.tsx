import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Draggable,
  PointMark,
  Polygon,
  InfiniteLine,
  Segment,
  Segmented,
  Slider,
  Readout,
  Callout,
  Legend,
  RichText,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { SLICES, PlotText, acceptance, backtrack, fnum, inIntervals, type CurvatureMode, type SliceKey } from './lib';

/*
  Interactivo 4 de m06-l07: aceptar o rechazar un paso.
  Pregunta: ¿qué pasos α sobre el corte φ(α) = f(x + αd) aceptan Armijo y las condiciones de Wolfe, y qué hace el
  retroceso para entrar en ellos?
  El lector mueve c₁ y c₂, elige curvatura débil o fuerte y arrastra un α de prueba. Arriba, φ con la recta de Armijo;
  abajo, φ' con la banda de la condición de curvatura. Los intervalos aceptables se sombrean. Una animación reproduce el
  retroceso (α₀, βα₀, β²α₀, …) hasta el primer paso que cumple Armijo, y la lectura dice si ese paso cumple también la
  curvatura: la respuesta es «no» cuando el paso inicial es pequeño, que es justo por lo que Armijo solo no basta.
*/

const ALPHA0: Record<SliceKey, number> = { quad: 0.3, rosen: 0.03, wavy: 0.2 };

/** Paso de rejilla «bonito» para n marcas en [lo, hi]. */
function niceStepOf(lo: number, hi: number, n: number): number {
  const raw = (hi - lo) / n;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * pow;
}

/** Números del eje vertical dentro del plano (los ejes del kit cruzarían la figura por y = 0). */
function YLabels({ lo, hi, step }: { lo: number; hi: number; step: number }) {
  const vals: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) vals.push(Math.round(v / step) * step);
  return (
    <>
      {vals.map((v) => (
        <PlotText key={v} at={[0, v]} anchor="start" offset={[4, -8]} style={{ fontSize: 10.5, fontWeight: 500, fill: 'var(--ink-3)' }}>
          {fnum(v, 3)}
        </PlotText>
      ))}
    </>
  );
}

const fmtIv = (iv: [number, number][]) => (iv.length === 0 ? '∅' : iv.map(([a, b]) => `[${fnum(a, 2)}, ${fnum(b, 2)}]`).join(' ∪ '));

export default function ArmijoWolfeLine({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<SliceKey>('quad');
  const sl = SLICES[key];
  const [c1, setC1] = useState(0.1);
  const [c2, setC2] = useState(0.6);
  const [mode, setMode] = useState<CurvatureMode>('strong');
  const [a0, setA0] = useState(SLICES.quad.a0);
  const [beta, setBeta] = useState(0.5);
  const [alpha, setAlpha] = useState(ALPHA0.quad);
  const narrow = useNarrow();

  const c2e = Math.max(c2, c1 + 0.01);
  const p0 = sl.phi(0);
  const d0 = sl.dphi(0);
  const acc = useMemo(() => acceptance(sl, c1, c2e, mode), [sl, c1, c2e, mode]);
  const bt = useMemo(() => backtrack(sl.phi, p0, d0, a0, c1, beta, 40), [sl, p0, d0, a0, c1, beta]);
  const st = useStepper(bt.trials.length, { interval: 800, startAtEnd: true });
  useEffect(() => {
    st.setStep(bt.trials.length - 1);
    st.setPlaying(false);
  }, [bt.trials.length, key, c1, beta, a0]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeSlice = (k: SliceKey) => {
    setKey(k);
    setA0(SLICES[k].a0);
    setAlpha(ALPHA0[k]);
  };

  // dominios verticales
  const { yLo, yHi, dLo, dHi } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    let dlo = Infinity;
    let dhi = -Infinity;
    for (let i = 0; i <= 200; i++) {
      const a = (i / 200) * sl.amax;
      const v = sl.phi(a);
      const dv = sl.dphi(a);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
      dlo = Math.min(dlo, dv);
      dhi = Math.max(dhi, dv);
    }
    const span = hi - lo;
    const dsp = dhi - dlo;
    return { yLo: lo - 0.3 * span, yHi: hi + 0.05 * span, dLo: dlo - 0.08 * dsp, dHi: dhi + 0.08 * dsp };
  }, [sl]);

  const aA = inIntervals(alpha, acc.armijo);
  const aC = inIntervals(alpha, acc.curvature);
  const phiAlpha = sl.phi(alpha);
  const dphiAlpha = sl.dphi(alpha);
  const accepted = bt.alpha;
  const btCurv = inIntervals(accepted, acc.curvature);
  const k = st.step;

  const lane = (iv: [number, number][], y0: number, y1: number, color: string, op: number) =>
    iv.map(([a, b], i) => <Polygon key={`${color}${i}`} points={[[a, y0], [b, y0], [b, y1], [a, y1]]} fill={color} fillOpacity={op} />);
  const lh = (yHi - yLo) * 0.055;

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (en) {
  if (c2 <= c1) {
    tone = 'warn';
    msg = `We require $0 < c_1 < c_2 < 1$, the assumption of the existence theorem: with $c_2 \\le c_1$ there may be no acceptable step. Using $c_2 = ${fnum(c2e, 3)}$.`;
  } else if (acc.both.length === 0) {
    tone = 'warn';
    msg = 'No $\\alpha$ in the window satisfies both conditions. With $c_1 < c_2$ y $\\varphi$ bounded below, acceptable steps exist, but may be outside the window: lower $c_1$.';
  } else if (aA && !aC && dphiAlpha > 0) {
    msg = 'Your $\\alpha$ satisfies Armijo, but the slope is already too positive: you passed the bottom of the slice. Strong Wolfe rejects it; weak Wolfe does not.';
  } else if (aA && !aC) {
    msg = 'Your $\\alpha$ satisfies Armijo but not curvature: the step is so small that the slope remains almost as negative. Armijo alone accepts arbitrarily small steps.';
  } else if (aA && aC) {
    tone = 'good';
    msg = 'Your $\\alpha$ satisfies both conditions: it reduces $f$ enough and is not too short.';
  } else if (!aA && aC) {
    msg = 'It satisfies curvature but not Armijo: you have overshot the valley and $f$ does not decrease enough.';
  } else {
    msg = 'It satisfies neither condition: the decrease is insufficient and its slope is outside the curvature band.';
  }
  } else {
  if (c2 <= c1) {
    tone = 'warn';
    msg = `Se exige $0 < c_1 < c_2 < 1$, la hipótesis del teorema de existencia: con $c_2 \\le c_1$ puede no haber ningún paso aceptable. Se usa $c_2 = ${fnum(c2e, 3)}$.`;
  } else if (acc.both.length === 0) {
    tone = 'warn';
    msg = 'Ningún $\\alpha$ de la ventana cumple las dos condiciones. Con $c_1 < c_2$ y $\\varphi$ acotada inferiormente siempre existen, pero pueden quedar fuera de la ventana: baja $c_1$.';
  } else if (aA && !aC && dphiAlpha > 0) {
    msg = 'Tu $\\alpha$ cumple Armijo, pero la pendiente ya es demasiado positiva: te has pasado del fondo del corte. La versión fuerte lo rechaza; la débil, no.';
  } else if (aA && !aC) {
    msg = 'Tu $\\alpha$ cumple Armijo pero no la curvatura: el paso es tan pequeño que la pendiente sigue casi igual de negativa. Armijo solo aceptaría pasos arbitrariamente pequeños.';
  } else if (aA && aC) {
    tone = 'good';
    msg = 'Tu $\\alpha$ cumple las dos condiciones: reduce suficientemente $f$ y no se queda corto.';
  } else if (!aA && aC) {
    msg = 'Cumple la curvatura pero no Armijo: te has pasado del valle y $f$ no baja lo suficiente.';
  } else {
    msg = 'No cumple ninguna de las dos: ni baja lo bastante ni su pendiente cae en la banda de curvatura.';
  }
  }

  const hMain = narrow ? 200 : 240;
  const hDer = narrow ? 130 : 150;
  const xStep = niceStepOf(0, sl.amax, 6);
  const yStepA = niceStepOf(yLo, yHi, 4);
  const yStepD = niceStepOf(dLo, dHi, 3);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setKey('quad');
        setC1(0.1);
        setC2(0.6);
        setMode('strong');
        setA0(SLICES.quad.a0);
        setBeta(0.5);
        setAlpha(ALPHA0.quad);
      }}
      hint={en ? "Drag the large point on the curve to see which condition holds. Change $c_1$ and $c_2$, and play backtracking from a large or small initial step." : "Arrastra el punto grande sobre la curva y mira qué condición se cumple. Cambia $c_1$ y $c_2$, y reproduce el retroceso desde un paso inicial grande o pequeño."}
      controls={
        <>
          <Segmented<SliceKey>
            label={en ? "Function slice" : "Corte de la función"}
            value={key}
            onChange={changeSlice}
            options={(Object.keys(SLICES) as SliceKey[]).map((kk) => ({ value: kk, label: en ? ({quad: 'Parabola', rosen: 'Rosenbrock', wavy: 'Two valleys'} as Record<SliceKey, string>)[kk] : SLICES[kk].label }))}
          />
          <Segmented<CurvatureMode>
            label={en ? "Curvature" : "Curvatura"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'weak', label: en ? 'Weak' : 'Débil' },
              { value: 'strong', label: en ? 'Strong' : 'Fuerte' },
            ]}
          />
          <Slider label="$c_1$ (Armijo)" value={c1} min={0.001} max={0.9} step={0.001} onChange={setC1} format={(v) => fnum(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? "$c_2$ (curvature)" : "$c_2$ (curvatura)"} value={c2} min={0.02} max={0.99} step={0.01} onChange={setC2} format={(v) => fnum(Math.max(v, c1 + 0.01), 2)} color="var(--viz-3)" />
          <Slider label={en ? "Initial step $\\alpha_0$" : "Paso inicial $\\alpha_0$"} value={a0} min={0.01} max={sl.amax} step={sl.amax / 400} onChange={setA0} format={(v) => fnum(v, 3)} color="var(--viz-2)" />
          <Slider label={en ? "Backtracking factor $\\beta$" : "Factor de retroceso $\\beta$"} value={beta} min={0.2} max={0.9} step={0.05} onChange={setBeta} format={(v) => fnum(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Trial $\\alpha$" : "$\\alpha$ de prueba"} value={fnum(alpha, 3)} />
          <Readout label="Armijo" value={aA ? (en ? 'yes' : 'sí') : 'no'} color="var(--viz-1)" />
          <Readout label={en ? 'Curvature' : 'Curvatura'} value={aC ? (en ? 'yes' : 'sí') : 'no'} color="var(--viz-3)" />
          <Readout label={en ? "Wolfe steps" : "Pasos de Wolfe"} value={fmtIv(acc.both)} emphasis />
          <Readout label={en ? "Backtracking: trials and accepted $\\alpha$" : "Retroceso: pasos probados y $\\alpha$ aceptado"} value={`${bt.trials.length} ${en ? 'and' : 'y'} ${fnum(accepted, 3)}`} />
          <Readout label={en ? "Does the accepted step satisfy curvature?" : "¿El aceptado cumple la curvatura?"} value={btCurv ? (en ? 'yes' : 'sí') : 'no'} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot
          x={[0, sl.amax]}
          y={[yLo, yHi]}
          equal={false}
          height={hMain}
          grid="major"
          axes={false}
          xStep={xStep}
          yStep={yStepA}
          margin={{ left: 6, bottom: 4, top: 8, right: 10 }}
          ariaLabel={en ? "Phi of alpha with the Armijo line and acceptable steps" : "Corte phi de alfa con la recta de Armijo y los pasos aceptables"}
        >
          {lane(acc.both, yLo, yHi, 'var(--viz-6)', 0.1)}
          <YLabels lo={yLo} hi={yHi} step={yStepA} />
          <FunctionGraph f={(a) => p0 + a * d0} color="var(--ink-3)" width={1.3} dashed />
          <FunctionGraph f={(a) => p0 + c1 * a * d0} color="var(--viz-1)" width={2} />
          <FunctionGraph f={sl.phi} color="var(--ink)" width={2.6} samples={500} />
          {bt.trials.slice(0, k + 1).map((a, i) => {
            const last = i === bt.trials.length - 1 && bt.ok;
            return <PointMark key={i} at={[a, sl.phi(a)]} color={last ? 'var(--viz-1)' : 'var(--viz-8)'} r={5} hollow={!last} label={String(i + 1)} labelOffset={[0, -13]} />;
          })}
          <PlotText at={[sl.amax, p0 + c1 * sl.amax * d0]} anchor="end" offset={[-4, -10]} style={{ fill: 'var(--viz-1)' }}>{en ? 'Armijo line' : 'recta de Armijo'}</PlotText>
          <PlotText at={[0, yHi]} anchor="start" offset={[30, 12]} style={{ fill: 'var(--ink)' }}>φ(α)</PlotText>
          <Draggable
            value={[alpha, phiAlpha]}
            onChange={(p) => setAlpha(Math.max(0.002, Math.min(sl.amax, p[0])))}
            constrain={(p): Vec2 => {
              const x = Math.max(0.002, Math.min(sl.amax, p[0]));
              return [x, sl.phi(x)];
            }}
            color="var(--ink)"
            r={7.5}
            name={en ? "trial alpha step" : "paso alfa de prueba"}
          />
        </Plot>
        <div style={{ marginTop: 4 }}>
          <Plot
            x={[0, sl.amax]}
            y={[dLo, dHi]}
            equal={false}
            height={hDer}
            grid="major"
            axes={false}
            xStep={xStep}
            yStep={yStepD}
            margin={{ left: 6, bottom: 4, top: 6, right: 10 }}
            ariaLabel={en ? "Derivative phi prime with curvature condition band" : "Derivada phi prima con la banda de la condición de curvatura"}
          >
            {lane(acc.both, dLo, dHi, 'var(--viz-6)', 0.1)}
            <YLabels lo={dLo} hi={dHi} step={yStepD} />
            <Polygon
              points={
                mode === 'weak'
                  ? [[0, c2e * d0], [sl.amax, c2e * d0], [sl.amax, dHi], [0, dHi]]
                  : [[0, c2e * d0], [sl.amax, c2e * d0], [sl.amax, -c2e * d0], [0, -c2e * d0]]
              }
              fill="var(--viz-3)"
              fillOpacity={0.14}
            />
            <InfiniteLine point={[0, c2e * d0]} direction={[1, 0]} color="var(--viz-3)" width={1.6} />
            {mode === 'strong' && <InfiniteLine point={[0, -c2e * d0]} direction={[1, 0]} color="var(--viz-3)" width={1.6} />}
            <InfiniteLine point={[0, d0]} direction={[1, 0]} color="var(--ink-3)" width={1.2} dashed />
            <InfiniteLine point={[0, 0]} direction={[1, 0]} color="var(--axis)" width={1} />
            <FunctionGraph f={sl.dphi} color="var(--ink)" width={2.4} samples={500} />
            <PlotText at={[sl.amax, c2e * d0]} anchor="end" offset={[-4, 11]} style={{ fill: 'var(--viz-3)' }}>c₂ φ′(0)</PlotText>
            <PlotText at={[sl.amax, d0]} anchor="end" offset={[-4, -9]} style={{ fill: 'var(--ink-3)' }}>φ′(0)</PlotText>
            <PlotText at={[0, dHi]} anchor="start" offset={[30, 12]} style={{ fill: 'var(--ink)' }}>φ′(α)</PlotText>
            <PointMark at={[alpha, dphiAlpha]} color="var(--ink)" r={5.5} />
          </Plot>
        </div>
        <div style={{ marginTop: 4 }}>
          <Plot
            x={[0, sl.amax]}
            y={[0, 3.3]}
            equal={false}
            height={74}
            grid="major"
            xStep={xStep}
            yStep={100}
            margin={{ left: 6, bottom: 22, top: 4, right: 10 }}
            xLabel={en ? 'step α' : 'paso α'}
            ariaLabel={en ? "Step intervals satisfying Armijo, curvature, and both" : "Intervalos de pasos que cumplen Armijo, la curvatura y ambas"}
          >
            {lane(acc.armijo, 2.25, 3.1, 'var(--viz-1)', 0.7)}
            {lane(acc.curvature, 1.2, 2.05, 'var(--viz-3)', 0.7)}
            {lane(acc.both, 0.15, 1, 'var(--viz-6)', 0.85)}
            <PlotText at={[0, 2.68]} anchor="start" offset={[5, 0]} style={{ fontSize: 10.5 }}>Armijo</PlotText>
            <PlotText at={[0, 1.63]} anchor="start" offset={[5, 0]} style={{ fontSize: 10.5 }}>{en ? 'curvature' : 'curvatura'}</PlotText>
            <PlotText at={[0, 0.58]} anchor="start" offset={[5, 0]} style={{ fontSize: 10.5 }}>{en ? 'both' : 'ambas'}</PlotText>
            <Segment from={[alpha, 0]} to={[alpha, 3.3]} color="var(--ink)" width={1.5} />
          </Plot>
        </div>
        <div style={{ marginTop: '0.35rem' }}>
          <Player locale={locale} stepper={st} label={(s) => `${en ? 'trial' : 'prueba'} ${s + 1} ${en ? 'of' : 'de'} ${bt.trials.length}`} />
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: '$\\varphi(\\alpha)$', color: 'var(--ink)', kind: 'line' },
              { label: en ? 'Armijo line' : 'recta de Armijo', color: 'var(--viz-1)', kind: 'line' },
              { label: en ? 'tangent at 0' : 'tangente en 0', color: 'var(--ink-3)', kind: 'dash' },
              { label: en ? 'curvature band' : 'banda de curvatura', color: 'var(--viz-3)', kind: 'area' },
              { label: en ? 'Wolfe steps' : 'pasos de Wolfe', color: 'var(--viz-6)', kind: 'area' },
              { label: en ? 'backtracking: rejected step' : 'retroceso: paso rechazado', color: 'var(--viz-8)', kind: 'dot' },
              { label: en ? 'backtracking: accepted step (satisfies Armijo)' : 'retroceso: paso aceptado (cumple Armijo)', color: 'var(--viz-1)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
