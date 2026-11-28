import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, PointMark, Polygon, Curve, Slider, Segmented, Readout, Legend, Callout, RichText, clamp, type Vec2 } from '@/widgets/kit';
import { PlotText, panelTitle, useNarrow, fx, gammaPdf, gammaCdf } from './lib';

/**
 * Interactivo 1 de m04-l06: la densidad depende de la medida de referencia.
 * La ley P = π·δ₀ + (1 − π)·Gamma(k) (escalada por c) es mixta. Se le pide una «densidad» respecto de tres medidas
 * de referencia: Lebesgue, conteo y Lebesgue + δ₀. Para cada una se compara P(A) con ∫_A p dμ en un intervalo A que
 * el lector arrastra: solo con la referencia adecuada coinciden siempre. Además, el factor de escala c muestra que
 * el valor de la densidad cambia con las unidades y que la masa del átomo no.
 */

type Ref = 'leb' | 'count' | 'mix';

const ATOM = 'var(--viz-2)';
const CONT = 'var(--viz-1)';
const LOST = 'var(--viz-8)';

export default function DensityReferenceMeasure({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [ref, setRef] = useState<Ref>('leb');
  const [pi, setPi] = useState(0.35);
  const [k, setK] = useState(2);
  const [c, setC] = useState(1);
  const [a, setA] = useState(-0.6);
  const [b, setB] = useState(1.8);
  const narrow = useNarrow();

  const reset = () => {
    setRef('leb');
    setPi(0.35);
    setK(2);
    setC(1);
    setA(-0.6);
    setB(1.8);
  };

  // al cambiar de unidades, A se reescala con la variable: es el mismo suceso medido en otras unidades
  const changeUnits = (nc: number) => {
    setA((v) => (v * nc) / c);
    setB((v) => (v * nc) / c);
    setC(nc);
  };

  // la parte continua de Y = c·X: densidad (1 − π)/c · g(y/c)
  const dens = (y: number) => (y <= 0 ? 0 : ((1 - pi) / c) * gammaPdf(y / c, k));
  const cdfC = (y: number) => (1 - pi) * gammaCdf(y / c, k);

  const xMax = 7 * c;
  const xMin = -1.3 * c;
  const peak = useMemo(() => {
    let m = 0;
    for (let i = 1; i <= 200; i++) m = Math.max(m, ((1 - pi) / c) * gammaPdf((i / 200) * xMax / c, k));
    return m;
  }, [pi, k, c, xMax]);
  const top = Math.max(pi, peak) * 1.3 + 0.02;
  const bot = -0.2 * top;
  const barY = bot * 0.68;

  const hasAtom = a <= 0 && b >= 0;
  const pA = (hasAtom ? pi : 0) + (b > 0 ? cdfC(b) - cdfC(Math.max(a, 0)) : 0);
  const contA = b > 0 ? cdfC(b) - cdfC(Math.max(a, 0)) : 0;
  const atomA = hasAtom ? pi : 0;
  // ∫_A p dμ para cada referencia
  const approx = ref === 'leb' ? contA : ref === 'count' ? atomA : contA + atomA;
  const lost = pA - approx;
  const lostText = ref === 'leb' ? (en ? "the atom" : 'el átomo') : ref === 'count' ? (en ? "the continuous part" : 'la parte continua') : (en ? 'nothing' : 'nada');

  const curve = useMemo(() => {
    const pts: Vec2[] = [];
    const n = 140;
    for (let i = 0; i <= n; i++) {
      const y = (i / n) * xMax;
      pts.push([y, dens(y)]);
    }
    return pts;
  }, [pi, k, c, xMax]); // eslint-disable-line react-hooks/exhaustive-deps

  const shade = useMemo(() => {
    const lo = Math.max(a, 0);
    if (b <= lo) return [] as Vec2[];
    const n = 60;
    const pts: Vec2[] = [[lo, 0]];
    for (let i = 0; i <= n; i++) {
      const y = lo + ((b - lo) * i) / n;
      pts.push([y, dens(y)]);
    }
    pts.push([b, 0]);
    return pts;
  }, [a, b, pi, k, c]); // eslint-disable-line react-hooks/exhaustive-deps

  const margin = { left: 40, right: 12, top: 12, bottom: 26 };
  const showCont = ref !== 'count';

  const verdict =
    ref === 'mix' ? (
      <Callout tone="good">
        <RichText text={en ? "With $\\mu = \\delta_0 + \\lambda$ the identity $P(A) = \\int_A p\\,\\dd\\mu$ holds for **every** interval: $p(0) = \\pi$ supplies the atom and $p(y)$ for $y > 0$ the continuous part. This measure is $\\sigma$-finite and $P \\ll \\mu$, so Radon–Nikodym guarantees this $p$." : "Con $\\mu = \\delta_0 + \\lambda$ la identidad $P(A) = \\int_A p\\,\\dd\\mu$ se cumple para **todo** intervalo: $p(0) = \\pi$ aporta el átomo y $p(y)$ para $y > 0$ la parte continua. Es una medida $\\sigma$-finita y $P \\ll \\mu$, luego Radon-Nikodym garantiza esta $p$."} />
      </Callout>
    ) : ref === 'leb' ? (
      <Callout tone={hasAtom ? 'warn' : 'info'}>
        <RichText
          text={
            hasAtom
              ? en ? `There is no Lebesgue density: $\\lambda(\\{0\\}) = 0$ but $P(\\{0\\}) = ${fx(pi, 2)} > 0$, so $P \\not\\ll \\lambda$. The density captures only the continuous part and loses atom mass ${fx(lost, 3)}.` : `Respecto de Lebesgue no hay densidad: $\\lambda(\\{0\\}) = 0$ pero $P(\\{0\\}) = ${fx(pi, 2)} > 0$, así que $P \\not\\ll \\lambda$. La «densidad» solo recoge la parte continua y se pierde la masa ${fx(lost, 3)} del átomo.`
              : (en ? "Nothing is noticeable while $A$ excludes $0$, but the law is still not absolutely continuous. Drag an endpoint of $A$ across $0$." : 'Mientras $A$ no contenga el $0$ no se nota nada, pero la ley sigue sin ser absolutamente continua. Arrastra un extremo de $A$ hasta cruzar el $0$.')
          }
        />
      </Callout>
    ) : (
      <Callout tone={b > 0 ? 'warn' : 'info'}>
        <RichText
          text={
            b > 0
              ? en ? `Counting measure is not $\\sigma$-finite on $\\R$ (it is infinite on every interval), so Radon–Nikodym does not apply. Summing $p(y)$ over an interval gives ${fx(atomA, 3)} although $P(A) = ${fx(pA, 3)}$: an uncountable sum of zeros cannot recover continuous mass.` : `La medida de conteo no es $\\sigma$-finita en $\\R$ (es infinita en cada intervalo) y Radon-Nikodym no se aplica. Sumar $p(y)$ sobre un intervalo da ${fx(atomA, 3)} aunque $P(A) = ${fx(pA, 3)}$: una suma de ceros no numerable no recupera la masa continua.`
              : (en ? "With $A$ left of $0$ everything is $0$. Extend $A$ right of $0$ and the point sum stops agreeing with $P(A)$." : 'Con $A$ a la izquierda del $0$ todo vale $0$. Extiende $A$ hacia la derecha del $0$ y la suma por puntos dejará de coincidir con $P(A)$.')
          }
        />
      </Callout>
    );

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Change the reference measure and drag the endpoints of $A$ along the axis. Only the correct reference always reproduces $P(A)$. Use $c$ to change units: $A$ rescales with the variable, $P(A)$ stays unchanged and continuous density is divided by $c$." : "Cambia la medida de referencia y arrastra los extremos de $A$ sobre el eje. Solo la referencia adecuada reproduce siempre $P(A)$. Con $c$ cambias las unidades: $A$ se reescala con la variable, $P(A)$ no cambia y la densidad continua se divide por $c$."}
      controls={
        <>
          <Segmented<Ref>
            label={en ? "Reference measure $\\mu$" : "Medida de referencia $\\mu$"}
            value={ref}
            onChange={setRef}
            options={[
              { value: 'leb', label: 'Lebesgue' },
              { value: 'count', label: en ? 'Counting' : 'Conteo' },
              { value: 'mix', label: 'Lebesgue + δ₀' },
            ]}
          />
          <Slider label={en ? "Atom mass $\\pi$" : "Masa del átomo $\\pi$"} value={pi} min={0.05} max={0.85} step={0.01} onChange={setPi} color={ATOM} />
          <Slider label={en ? "Gamma shape $k$" : "Forma $k$ de la gamma"} value={k} min={1} max={5} step={0.1} onChange={setK} color={CONT} />
          <Slider label={en ? "Units: $Y = c\\,X$" : "Unidades: $Y = c\\,X$"} value={c} min={0.25} max={4} step={0.05} onChange={changeUnits} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$P(A)$, the true mass" : "$P(A)$, la masa verdadera"} value={fx(pA, 4)} />
          <Readout label={en ? "$\\int_A p\\,\\dd\\mu$ with this reference" : "$\\int_A p\\,\\dd\\mu$ con esta referencia"} value={fx(approx, 4)} emphasis />
          <Readout label={en ? "Lost mass" : "Masa que se pierde"} value={`${fx(lost, 4)}  (${lostText})`} color={Math.abs(lost) > 1e-6 ? LOST : undefined} />
          <Readout label={en ? "Atom height $p(0)$" : "Altura del átomo $p(0)$"} value={ref === 'leb' ? (en ? "does not exist (∞ required)" : 'no existe (haría falta ∞)') : fx(pi, 3)} />
          <Readout label={en ? "Continuous density at $y = c$ (point $x = 1$)" : "Densidad continua en $y = c$ (el punto $x = 1$)"} value={fx(dens(c), 3)} />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "The law $P = \\pi\\,\\delta_0 + (1 - \\pi)\\,\\mathrm{Gamma}$ and its density relative to the chosen reference" : "La ley $P = \\pi\\,\\delta_0 + (1 - \\pi)\\,\\mathrm{Gamma}$ y su «densidad» respecto de la referencia elegida"} />
        </div>
        <Plot x={[xMin, xMax]} y={[bot, top]} equal={false} height={narrow ? 280 : 340} grid={false} ticks margin={margin} ariaLabel={en ? "Density of a mixed law relative to three reference measures" : "Densidad de una ley mixta respecto de tres medidas de referencia"}>
          {/* región A */}
          {showCont && shade.length > 0 && <Polygon points={shade} fill={CONT} fillOpacity={0.25} width={0} />}
          {/* la parte continua */}
          <Curve points={curve} color={CONT} width={showCont ? 3 : 2} opacity={showCont ? 1 : 0.3} dashed={!showCont} />
          {ref === 'count' && b > 0 && <Segment from={[Math.max(a, 0), 0]} to={[b, 0]} color={LOST} width={4} />}
          {ref === 'count' && <PlotText at={[xMax * 0.62, top * 0.5]} style={{ fill: 'var(--ink)' }}>{(en ? "p(y) = 0 for all y > 0" : 'p(y) = 0 para todo y > 0')}</PlotText>}
          {/* el átomo */}
          {ref === 'leb' ? (
            <g>
              <Segment from={[0, 0]} to={[0, top * 0.93]} color={ATOM} width={3} dashed />
              <PlotText at={[0, top * 0.97]} anchor="start" offset={[8, 0]} style={{ fill: 'var(--ink)' }}>{'p(0) = ∞'}</PlotText>
            </g>
          ) : (
            <g>
              <Segment from={[0, 0]} to={[0, pi]} color={ATOM} width={4} />
              <PointMark at={[0, pi]} color={ATOM} r={6} />
              <PlotText at={[0, pi]} anchor="start" offset={[10, -4]} style={{ fill: 'var(--ink)' }}>{`p(0) = ${fx(pi, 2)}`}</PlotText>
            </g>
          )}
          {hasAtom && <PointMark at={[0, 0]} color={ATOM} r={5} hollow />}
          {/* el intervalo A */}
          <Segment from={[a, barY]} to={[b, barY]} color="var(--ink)" width={5} />
          <PlotText at={[b, barY]} anchor="start" offset={[14, 0]} style={{ fill: 'var(--ink)', fontSize: 13 }}>A</PlotText>
          <Draggable value={[a, barY]} onChange={(p) => setA(clamp(p[0], xMin * 0.95, b - 0.1 * c))} constrain={(p) => [p[0], barY]} color="var(--ink)" r={6} name={en ? "left endpoint of A" : "extremo izquierdo de A"} />
          <Draggable value={[b, barY]} onChange={(p) => setB(clamp(p[0], a + 0.1 * c, xMax * 0.97))} constrain={(p) => [p[0], barY]} color="var(--ink)" r={6} name={en ? "right endpoint of A" : "extremo derecho de A"} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: en ? 'continuous part' : 'parte continua', color: CONT, kind: 'line' },
            { label: (en ? "atom at 0" : 'átomo en 0'), color: ATOM, kind: 'dot' },
            { label: en ? 'interval $A$' : 'intervalo $A$', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem' }}>{verdict}</div>
    </Widget>
  );
}
