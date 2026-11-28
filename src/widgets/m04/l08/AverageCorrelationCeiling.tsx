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
  Slider,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  rng,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, panelTitle, twoCols, useNarrow, num } from './lib';

/*
  Interactivo 3 de m04-l08: el techo de la correlación.
  Pregunta: ¿cuánto baja la varianza de una media si los n datos están correlacionados?
  Modelo de factor común: X_i = √ρ Z + √(1−ρ) ε_i, con varianza 1 y correlación ρ entre cada par. A la izquierda, la
  curva Var(X̄) = ρ + (1−ρ)/n en doble escala logarítmica, junto con la simulación y la recta 1/n de los independientes.
  A la derecha, trayectorias de la media móvil: con ρ > 0 no convergen a 0, se pegan al nivel √ρ Z de su propio Z.
*/

const R = 400; // repeticiones para estimar la varianza
const NMAX = 256;
const PATHS = 10;
const GRID = [1, 2, 4, 8, 16, 32, 64, 128, 256];
const LOGMAX = Math.log10(NMAX);
const L10 = (x: number) => Math.log10(x);

function simulate(seed: number) {
  const g = rng(seed);
  const Z = Array.from({ length: R }, () => g.normal());
  const S = new Float64Array(R * (NMAX + 1)); // sumas parciales de ε
  for (let r = 0; r < R; r++) {
    let s = 0;
    for (let k = 1; k <= NMAX; k++) {
      s += g.normal();
      S[r * (NMAX + 1) + k] = s;
    }
  }
  return { Z, S };
}

export default function AverageCorrelationCeiling({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [rho, setRho] = useState(0.1);
  const [logn, setLogn] = useState(6); // n = 2^(logn)
  const [seed, setSeed] = useState(11);

  const sim = useMemo(() => simulate(seed), [seed]);
  const n = Math.max(1, Math.min(NMAX, Math.round(Math.pow(2, logn / 1))));
  const th = (k: number) => rho + (1 - rho) / k;

  const meanAt = (r: number, k: number) => Math.sqrt(rho) * sim.Z[r] + (Math.sqrt(1 - rho) * sim.S[r * (NMAX + 1) + k]) / k;

  const simVar = useMemo(() => {
    const out: { k: number; v: number }[] = [];
    for (const k of GRID) {
      let s = 0;
      let s2 = 0;
      for (let r = 0; r < R; r++) {
        const x = Math.sqrt(rho) * sim.Z[r] + (Math.sqrt(1 - rho) * sim.S[r * (NMAX + 1) + k]) / k;
        s += x;
        s2 += x * x;
      }
      out.push({ k, v: (s2 - (s * s) / R) / (R - 1) });
    }
    return out;
  }, [sim, rho]);

  const paths = useMemo(
    () =>
      Array.from({ length: PATHS }, (_, r) =>
        Array.from({ length: NMAX }, (_, i) => [L10(i + 1), meanAt(r, i + 1)] as Vec2),
      ),
    [sim, rho], // eslint-disable-line react-hooks/exhaustive-deps
  );

  let simAtN = NaN;
  {
    let s = 0;
    let s2 = 0;
    for (let r = 0; r < R; r++) {
      const x = meanAt(r, n);
      s += x;
      s2 += x * x;
    }
    simAtN = (s2 - (s * s) / R) / (R - 1);
  }

  const vth = th(n);
  const neff = n / (1 + (n - 1) * rho);
  const status = (() => {
    if (rho < 0.005) return { tone: 'good' as const, text: (en ? "Without correlation, variance falls as $1/n$ and trajectories converge to $0$." : 'Sin correlación: la varianza cae como $1/n$ y las trayectorias convergen a $0$.') };
    if (n >= 64 && vth < 1.5 * rho) return { tone: 'warn' as const, text: (en ? "You have reached the floor $\\rho\\sigma^2$: adding correlated data barely helps. Trajectories have settled at different levels." : 'Ya estás pegado al techo $\\rho\\sigma^2$: añadir más datos correlacionados apenas ayuda. Las trayectorias se han estancado en niveles distintos.') };
    return null;
  })();

  const yMin = -2.55;
  const yMax = 0.24;
  const xTicks = GRID;
  const plotH = narrow ? 260 : 300;
  const pad = 0.13;
  const LEFT = -0.2;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setRho(0.1);
        setLogn(6);
        setSeed(11);
      }}
      hint={en ? "Increase $\\rho$ from $0$: the curve bends toward floor $\\rho$. On the right, means no longer meet at $0$." : "Sube $\\rho$ desde $0$: la curva se dobla y se apoya en el techo $\\rho$. A la derecha, las medias ya no se juntan en $0$."}
      controls={
        <>
          <Slider label={en ? "Pairwise correlation $\\rho$" : "Correlación por pares $\\rho$"} value={rho} min={0} max={0.99} step={0.01} onChange={setRho} color={ROLE.v} />
          <Slider label={en ? "Number of observations $n$" : "Número de datos $n$"} value={logn} min={0} max={8} step={0.125} onChange={setLogn} format={() => String(n)} color={ROLE.u} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New simulation" : "Nueva simulación"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\operatorname{Var}(\\bar X)/\\sigma^2$ exact" : "$\\operatorname{Var}(\\bar X)/\\sigma^2$ exacta"} value={num(vth, 4)} emphasis color={ROLE.u} />
          <Readout label={(en ? `Simulation (${R} repetitions)` : `Simulación (${R} repeticiones)`)} value={num(simAtN, 4)} color={ROLE.w} />
          <Readout label={en ? "If independent, $1/n$" : "Si fuesen independientes, $1/n$"} value={num(1 / n, 4)} />
          <Readout label={en ? "Floor $\\rho$ (as $n \\to \\infty$)" : "Techo $\\rho$ (cuando $n \\to \\infty$)"} value={num(rho, 4)} color={ROLE.v} />
          <Readout label={en ? "Effective sample size $n_{\\mathrm{ef}}$" : "Tamaño efectivo $n_{\\mathrm{ef}}$"} value={num(neff, 2)} emphasis />
          <Readout label={en ? "Maximum possible $n_{\\mathrm{ef}}$, $1/\\rho$" : "Máximo posible de $n_{\\mathrm{ef}}$, $1/\\rho$"} value={rho < 0.005 ? '∞' : num(1 / rho, 1)} />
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
            <RichText text={en ? "Variance of the mean versus $n$ (log–log, horizontal: $n$)" : "Varianza de la media frente a $n$ (log-log, horizontal: $n$)"} />
          </div>
          <Plot x={[LEFT, LOGMAX + pad]} y={[yMin - 0.32, yMax]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Variance of the mean versus n" : "Varianza de la media frente a n"}>
            {xTicks.map((k) => (
              <g key={k}>
                <Segment from={[L10(k), yMin]} to={[L10(k), yMax - 0.02]} color="var(--viz-grid)" width={1} />
                {(k === 1 || k === 4 || k === 16 || k === 64 || k === 256 || !narrow) && (
                  <PlotText at={[L10(k), yMin - 0.16]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                    {String(k)}
                  </PlotText>
                )}
              </g>
            ))}
            {[0, -1, -2].map((e) => (
              <g key={e}>
                <Segment from={[LEFT, e]} to={[LOGMAX + pad, e]} color="var(--viz-grid)" width={1} />
                <PlotText at={[LEFT + 0.01, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {e === 0 ? '1' : e === -1 ? '0.1' : '0.01'}
                </PlotText>
              </g>
            ))}
            <Segment from={[0, 0]} to={[LOGMAX, -LOGMAX]} color="var(--ink-3)" width={1.5} dashed />
            {rho > 0.0035 && <Segment from={[LEFT, L10(rho)]} to={[LOGMAX + pad, L10(rho)]} color={ROLE.v} width={1.75} dashed />}
            <FunctionGraph f={(x) => L10(th(Math.pow(10, x)))} domain={[0, LOGMAX]} color={ROLE.u} width={2.75} samples={160} />
            {simVar.map((s) => (
              <PointMark key={s.k} at={[L10(s.k), L10(Math.max(1e-4, s.v))]} color={ROLE.w} r={4.2} />
            ))}
            <Segment from={[L10(n), yMin]} to={[L10(n), yMax - 0.02]} color={ROLE.u} width={1.25} opacity={0.5} />
            <PointMark at={[L10(n), L10(vth)]} color={ROLE.u} r={6.5} hollow />
            <PlotText at={[LOGMAX * 0.82, -LOGMAX * 0.82 + 0.28]} style={{ fill: 'var(--ink-3)', fontSize: 11 }}>
              {'σ²/n'}
            </PlotText>
            {rho > 0.0035 && (
              <PlotText at={[0.12, L10(rho)]} anchor="start" offset={[0, -10]} style={{ fill: ROLE.v, fontSize: 11 }}>
                {en ? 'floor ρσ²' : 'techo ρσ²'}
              </PlotText>
            )}
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$\\rho + (1-\\rho)/n$', color: ROLE.u, kind: 'line' },
                { label: (en ? "simulation" : 'simulación'), color: ROLE.w, kind: 'dot' },
                { label: (en ? "$1/n$ (independent)" : '$1/n$ (independientes)'), color: 'var(--ink-3)', kind: 'dash' },
                { label: (en ? "floor $\\rho$" : 'techo $\\rho$'), color: ROLE.v, kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Running means $\\bar X_k$ from ${PATHS} repetitions, with band $\\pm 2$ standard deviations (horizontal: $k$)` : `Medias acumuladas $\\bar X_k$ de ${PATHS} repeticiones, con banda $\\pm 2$ desv. típ. (horizontal: $k$)`)} />
          </div>
          <Plot x={[LEFT, LOGMAX + pad]} y={[-3.5, 3]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Running mean trajectories" : "Trayectorias de la media móvil"}>
            {xTicks.map((k) => (
              <g key={k}>
                <Segment from={[L10(k), -3]} to={[L10(k), 3]} color="var(--viz-grid)" width={1} />
                {(k === 1 || k === 4 || k === 16 || k === 64 || k === 256 || !narrow) && (
                  <PlotText at={[L10(k), -3.25]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                    {String(k)}
                  </PlotText>
                )}
              </g>
            ))}
            {[-2, 0, 2].map((e) => (
              <g key={e}>
                <Segment from={[LEFT, e]} to={[LOGMAX + pad, e]} color={e === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={1} />
                <PlotText at={[LEFT + 0.01, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {e < 0 ? `−${-e}` : String(e)}
                </PlotText>
              </g>
            ))}
            <Region f={(x) => 2 * Math.sqrt(th(Math.pow(10, x)))} g={(x) => -2 * Math.sqrt(th(Math.pow(10, x)))} a={0} b={LOGMAX} color={ROLE.u} opacity={0.12} samples={120} />
            {paths.map((p, i) => (
              <Curve key={i} points={p} color={ROLE.u} width={1.4} opacity={0.6} />
            ))}
            <Segment from={[L10(n), -3]} to={[L10(n), 3]} color={ROLE.u} width={1.25} opacity={0.5} />
            {paths.map((p, i) => (
              <PointMark key={`e${i}`} at={p[n - 1]} color={ROLE.u} r={3.4} />
            ))}
          </Plot>
        </div>
      </div>
    </Widget>
  );
}
