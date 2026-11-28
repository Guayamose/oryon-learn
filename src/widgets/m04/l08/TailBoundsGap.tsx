import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Curve,
  FunctionGraph,
  PointMark,
  Region,
  Select,
  Slider,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, panelTitle, twoCols, useNarrow, num, stdLaws, extremeAtom, type LawKey } from './lib';

/*
  Interactivo 5 de m04-l08: cotas de cola frente a la realidad (Chebyshev).
  Pregunta: ¿cuánta masa queda a más de k desviaciones típicas de la media, y cuánto de pesimista es 1/k²?
  A la izquierda, la ley estandarizada Z = (X − μ)/σ con sus dos colas sombreadas más allá de ±k. A la derecha, la cola
  exacta P(|Z| ≥ k) en escala logarítmica frente a la cota min(1, 1/k²). La «ley extrema» (tres átomos, 0 y ±k) toca la
  cota en k: es la prueba de que Chebyshev no se puede mejorar usando solo media y varianza.
*/

const KMAX = 6;
const YMIN = -5;

export default function TailBoundsGap({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [lawKey, setLawKey] = useState<LawKey>('normal');
  const [k, setK] = useState(2);

  const laws = useMemo(() => stdLaws(k), [k]);
  const law = laws.find((l) => l.key === lawKey)!;
  const p = law.tail(k);
  const bound = Math.min(1, 1 / (k * k));
  const extreme = lawKey === 'extreme';
  // átomo exterior de la ley extrema: ±k si k ≥ 1; con k < 1, ±1 (la de tres átomos no existiría)
  const ke = extremeAtom(k);

  const ly = (v: number) => Math.log10(Math.max(v, 1e-9));
  const tailCurve: Vec2[] = useMemo(() => {
    if (extreme) {
      const y0 = Math.log10(1 / (ke * ke));
      return [
        [0.02, y0],
        [ke, y0],
        [ke, YMIN - 0.2],
      ];
    }
    const tail = laws.find((l) => l.key === lawKey)!.tail;
    const pts: Vec2[] = [];
    for (let i = 0; i <= 240; i++) {
      const x = (KMAX * i) / 240;
      const t = tail(x);
      if (t < Math.pow(10, YMIN)) {
        pts.push([x, YMIN - 0.3]); // la cola cae por debajo de la ventana: se dibuja la caída y se corta
        break;
      }
      pts.push([x, ly(t)]);
    }
    return pts;
  }, [lawKey, extreme, laws, ke]);

  const ymaxDensity = { normal: 0.45, laplace: 0.75, exp: 1.05, unif: 0.36, t3: 0.7, extreme: 1.05 }[lawKey];
  const zmax = 5.6;

  const status = (() => {
    if (extreme && k < 1) return { tone: 'info' as const, text: (en ? "With $k < 1$ there is no three-atom law (mass $1/k^2$ would exceed $1$). The bound is $1$, attained by the equally likely two-atom law $\\pm\\sigma$: it is always distance $\\sigma \\ge k\\sigma$ from the mean." : 'Con $k < 1$ no hay ley de tres átomos (la masa $1/k^2$ superaría $1$). La cota vale $1$ y la alcanza la ley de dos átomos $\\pm\\sigma$ equiprobables: siempre está a distancia $\\sigma \\ge k\\sigma$ de la media.') };
    if (extreme) return { tone: 'good' as const, text: (en ? `With mass $1 - 1/k^2$ at the mean and $1/(2k^2)$ at each $\\pm k\\sigma$, the inequality is an equality at $k = ${num(k, 2)}$. No bound based only on $\\mu$ y $\\sigma$ can be better.` : `Con masa $1 - 1/k^2$ en la media y $1/(2k^2)$ en cada $\\pm k\\sigma$, la desigualdad es una igualdad en $k = ${num(k, 2)}$. Ninguna cota basada solo en $\\mu$ y $\\sigma$ puede ser mejor.`) };
    if (k < 1) return { tone: 'info' as const, text: (en ? "For $k \\le 1$ the bound $1/k^2$ is at least $1$ and says nothing." : 'Para $k \\le 1$ la cota $1/k^2$ vale $1$ o más: no dice nada.') };
    if (lawKey === 't3') return { tone: 'warn' as const, text: (en ? "The t law with 3 degrees of freedom has finite variance but infinite fourth moment: its tail decays as $k^{-3}$, much slower than the normal, making Chebyshev relatively less loose here." : 'La $t$ con 3 grados de libertad tiene varianza finita pero cuarto momento infinito: su cola decae como $k^{-3}$, mucho más despacio que la normal, y por eso la cota de Chebyshev es relativamente menos mala aquí.') };
    return null;
  })();

  const plotH = narrow ? 250 : 290;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setLawKey('normal');
        setK(2);
      }}
      hint={en ? "Change the law and move $k$. The extreme law touches the bound at the selected $k$, proving sharpness." : "Cambia de ley y mueve $k$. Con la «ley extrema» la cota se toca exactamente en el $k$ elegido: es la prueba de que es ajustada."}
      controls={
        <>
          <Select label={en ? "Law of $X$" : "Ley de $X$"} value={lawKey} options={laws.map((l) => ({ value: l.key, label: en ? ({ normal: 'Normal', laplace: 'Laplace', exp: 'Exponential', unif: 'Uniform', t3: 'Student t (3 df)', extreme: 'Extreme law' } as Record<LawKey, string>)[l.key] : l.label }))} onChange={setLawKey} />
          <Slider label={en ? "Distance $k$ (in standard deviations)" : "Distancia $k$ (en desviaciones típicas)"} value={k} min={0.5} max={5} step={0.05} onChange={setK} color={ROLE.v} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\Pr(\\abs{X - \\mu} \\ge k\\sigma)$ exact" : "$\\Pr(\\abs{X - \\mu} \\ge k\\sigma)$ exacta"} value={num(p, p < 0.001 ? 5 : 4)} emphasis color={ROLE.u} />
          <Readout label={en ? "Chebyshev bound $\\min(1, 1/k^2)$" : "Cota de Chebyshev $\\min(1, 1/k^2)$"} value={num(bound, 4)} color={ROLE.v} />
          <Readout label={en ? "Bound / actual" : "Cota / realidad"} value={p > 1e-9 ? `×${num(bound / p, bound / p < 10 ? 2 : 0)}` : '∞'} />
          <Readout label={en ? "Kurtosis $m_4/\\sigma^4$" : "Curtosis $m_4/\\sigma^4$"} value={Number.isFinite(law.kurt) ? num(law.kurt, 2) : (en ? "∞ (does not exist)" : '∞ (no existe)')} />
          <Readout label={en ? "Character" : "Carácter"} value={en ? ({ normal: 'light tails', laplace: 'exponential tails', exp: 'asymmetric', unif: 'bounded', t3: 'heavy tail: finite variance and infinite fourth moment', extreme: k >= 1 ? 'three atoms: Chebyshev bound attained' : 'two atoms ±1: trivial bound 1 attained' } as Record<LawKey, string>)[lawKey] : law.note} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "The law of $Z = (X - \\mu)/\\sigma$ and its tails beyond $k$" : "La ley de $Z = (X - \\mu)/\\sigma$ y sus colas a más de $k$"} />
          </div>
          <Plot x={[-zmax, zmax]} y={[-0.13 * ymaxDensity, ymaxDensity]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Standardized density with shaded tails" : "Densidad estandarizada con las colas sombreadas"}>
            {[-4, -2, 0, 2, 4].map((d) => (
              <g key={d}>
                <Segment from={[d, 0]} to={[d, ymaxDensity]} color="var(--viz-grid)" width={1} />
                <PlotText at={[d, -0.07 * ymaxDensity]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {d < 0 ? `−${-d}σ` : d === 0 ? 'μ' : `${d}σ`}
                </PlotText>
              </g>
            ))}
            <Segment from={[-zmax, 0]} to={[zmax, 0]} color="var(--viz-axis)" width={1.25} />
            {!extreme && (
              <>
                <Region f={law.pdf} a={k} b={zmax} color={ROLE.v} opacity={0.35} samples={160} />
                <Region f={law.pdf} a={-zmax} b={-k} color={ROLE.v} opacity={0.35} samples={160} />
                <FunctionGraph f={law.pdf} domain={[-zmax, zmax]} color={ROLE.u} width={2.5} samples={400} />
              </>
            )}
            {extreme &&
              [
                { z: -ke, m: 1 / (2 * ke * ke) },
                { z: 0, m: 1 - 1 / (ke * ke) },
                { z: ke, m: 1 / (2 * ke * ke) },
              ]
                .filter((a) => a.m > 1e-9)
                .map((a, i) => (
                <g key={i}>
                  <Segment from={[a.z, 0]} to={[a.z, Math.min(a.m, 1) * ymaxDensity * 0.95]} color={a.z === 0 ? ROLE.u : ROLE.v} width={5} />
                  <PointMark at={[a.z, Math.min(a.m, 1) * ymaxDensity * 0.95]} color={a.z === 0 ? ROLE.u : ROLE.v} r={5} />
                </g>
              ))}
            <Segment from={[-k, 0]} to={[-k, ymaxDensity]} color={ROLE.v} width={1.5} dashed />
            <Segment from={[k, 0]} to={[k, ymaxDensity]} color={ROLE.v} width={1.5} dashed />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Exact tail $\\Pr(\\abs{Z} \\ge k)$ versus bound $1/k^2$ (log scale, horizontal: $k$)" : "Cola exacta $\\Pr(\\abs{Z} \\ge k)$ frente a la cota $1/k^2$ (log, horizontal: $k$)"} />
          </div>
          <Plot x={[-0.5, KMAX + 0.05]} y={[YMIN - 0.5, 0.35]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Exact tail and Chebyshev bound on a logarithmic scale" : "Cola exacta y cota de Chebyshev en escala logarítmica"}>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <g key={d}>
                <Segment from={[d, YMIN]} to={[d, 0.1]} color="var(--viz-grid)" width={1} />
                <PlotText at={[d, YMIN - 0.27]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {String(d)}
                </PlotText>
              </g>
            ))}
            {[0, -1, -2, -3, -4, -5].map((e) => (
              <g key={e}>
                <Segment from={[-0.5, e]} to={[KMAX + 0.05, e]} color="var(--viz-grid)" width={1} />
                <PlotText at={[-0.47, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {e === 0 ? '1' : `10⁻${'¹²³⁴⁵'[-e - 1]}`}
                </PlotText>
              </g>
            ))}
            <FunctionGraph f={(x) => ly(Math.min(1, 1 / (Math.max(x, 1e-6) * Math.max(x, 1e-6))))} domain={[0.02, KMAX]} color={ROLE.v} width={2} dashed samples={240} />
            <Curve points={tailCurve} color={ROLE.u} width={2.75} />
            <Segment from={[k, YMIN]} to={[k, 0.1]} color={ROLE.v} width={1.25} opacity={0.5} />
            <PointMark at={[k, ly(bound)]} color={ROLE.v} r={5} />
            {p > 1e-5 && <PointMark at={[k, ly(p)]} color={ROLE.u} r={5.5} />}
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "exact tail of selected law" : 'cola exacta de la ley elegida'), color: ROLE.u, kind: 'line' },
                { label: (en ? "Chebyshev bound $1/k^2$" : 'cota de Chebyshev $1/k^2$'), color: ROLE.v, kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
