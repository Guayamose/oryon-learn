import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  InfiniteLine,
  Curve,
  Draggable,
  Label,
  Segmented,
  Readout,
  Legend,
  RichText,
  Callout,
  Player,
  useStepper,
  LineChart,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { circle, fmtG, useMounted, useElementWidth } from './lib';

/*
  Fibonacci y la razón áurea.
  Pregunta: ¿de dónde sale la fórmula de Binet y por qué F_{k+1}/F_k → φ tan deprisa?
  El vector x_k = (F_{k+1}, F_k) avanza por la matriz de Fibonacci. Se dibuja su dirección: oscila a un lado y
  a otro de la recta del autovector de φ y se pega a ella. La tabla separa cada F_k en sus dos sumandos
  c₁φᵏ + c₂ψᵏ: el segundo cambia de signo y se encoge, y el error de la razón cae como (|ψ|/φ)ᵏ = φ⁻²ᵏ.
*/

const PHI = (1 + Math.sqrt(5)) / 2;
const PSI = (1 - Math.sqrt(5)) / 2;
const KMAX = 20;
const K0 = 6;
const V1: Vec2 = [PHI, 1];
const V2: Vec2 = [PSI, 1];

type Start = 'fib' | 'lucas' | 'free';
const STARTS: Record<Exclude<Start, 'free'>, Vec2> = { fib: [1, 0], lucas: [1, 2] };

/** Coordenadas de x en la base (v₁, v₂) = ((φ, 1), (ψ, 1)): x = c₁v₁ + c₂v₂. */
const coords = (x: Vec2): Vec2 => {
  const c1 = (x[0] - PSI * x[1]) / (PHI - PSI);
  const c2 = (PHI * x[1] - x[0]) / (PHI - PSI);
  return [c1, c2];
};
const unit = (v: Vec2): Vec2 => {
  const n = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / n, v[1] / n];
};

/** Interactivo de m02-l11: la matriz de Fibonacci, su autovector dominante y la fórmula de Binet. */
export default function FibonacciEigen({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Fib locale={locale} /> : <div style={{ minHeight: 600 }} aria-busy="true" />;
}

function Fib({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [start, setStart] = useState<Start>('fib');
  const [free, setFree] = useState<Vec2>(unit([-0.55, 1]));
  const stepper = useStepper(KMAX + 1, { interval: 750 });
  const k = stepper.step;
  useEffect(() => stepper.setStep(K0), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [tableRef, tableW] = useElementWidth<HTMLDivElement>(300);

  const x0: Vec2 = start === 'free' ? free : STARTS[start];
  const traj = useMemo(() => {
    const xs: Vec2[] = [x0];
    for (let i = 0; i < KMAX; i++) {
      const [a, b] = xs[i];
      xs.push([a + b, a]);
    }
    return xs;
  }, [x0[0], x0[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const [c1, c2] = coords(x0);
  const xk = traj[k];
  const ratio = xk[1] !== 0 ? xk[0] / xk[1] : Infinity;
  const err = Math.abs(ratio - PHI);
  const angle = (Math.atan2(xk[0] * V1[1] - xk[1] * V1[0], xk[0] * V1[0] + xk[1] * V1[1]) * 180) / Math.PI;
  const integer = start !== 'free';

  // error de la razón y referencia (|ψ|/φ)^k ajustada en el primer punto finito
  const errSeries = useMemo(() => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= KMAX; i++) {
      const [a, b] = traj[i];
      const e = b !== 0 ? Math.abs(a / b - PHI) : NaN;
      pts.push([i, Number.isFinite(e) && e > 1e-16 ? e : NaN]);
    }
    const first = pts.find((p) => Number.isFinite(p[1]));
    const ref: [number, number][] = first ? pts.map(([i]) => [i, first[1] * (Math.abs(PSI) / PHI) ** (i - first[0])]) : [];
    return { pts, ref };
  }, [traj]);

  const rows = [];
  for (let i = Math.max(0, k - 5); i <= k; i++) rows.push(i);
  const narrow = tableW < 300;
  const num = (v: number, d = 4) => (integer && Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : fmtG(v, d));

  return (
    <Widget
      locale={locale}
      hint={en ? "Play and watch the direction of $\\vb{x}_k$ approach the eigenvector of $\\varphi$. Try “Free” and drag $\\vb{x}_0$ near the line of $\\psi$." : "Reproduce y mira la dirección de $\\vb{x}_k$ pegarse al autovector de $\\varphi$. Prueba «Libre» y arrastra $\\vb{x}_0$ cerca de la recta de $\\psi$."}
      onReset={() => {
        setStart('fib');
        setFree(unit([-0.55, 1]));
        stepper.setPlaying(false);
        stepper.setStep(K0);
      }}
      controls={
        <>
          <Segmented<Start>
            label={en ? "Initial vector $\\vb{x}_0$" : "Vector inicial $\\vb{x}_0$"}
            value={start}
            onChange={(v) => {
              setStart(v);
              stepper.reset();
            }}
            options={[
              { value: 'fib', label: 'Fibonacci' },
              { value: 'lucas', label: 'Lucas' },
              { value: 'free', label: (en ? 'Free' : 'Libre') },
            ]}
          />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            <RichText text={start === 'fib' ? '$\\vb{x}_0 = (F_1, F_0) = (1, 0)$' : start === 'lucas' ? '$\\vb{x}_0 = (L_1, L_0) = (1, 2)$' : (en ? 'Drag $\\vb{x}_0$ around the circle.' : 'Arrastra $\\vb{x}_0$ por la circunferencia.')} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Step $k$" : "Paso $k$"} value={String(k)} />
          <Readout label={en ? "$c_1$ (weight of $\\varphi$)" : "$c_1$ (peso de $\\varphi$)"} value={fmtG(c1, 4)} color={ROLE.e1} />
          <Readout label={en ? "$c_2$ (weight of $\\psi$)" : "$c_2$ (peso de $\\psi$)"} value={fmtG(c2, 4)} color={ROLE.e2} />
          <Readout label={en ? "Ratio $x_{k,1} / x_{k,2}$" : "Razón $x_{k,1} / x_{k,2}$"} value={Number.isFinite(ratio) ? ratio.toFixed(10) : '∞'} emphasis />
          <Readout label={en ? "$\\abs{\\text{ratio} - \\varphi}$" : "$\\abs{\\text{razón} - \\varphi}$"} value={Number.isFinite(err) ? fmtG(err, 2) : '∞'} />
          <Readout label={en ? "Angle with $\\vb{v}_1$" : "Ángulo con $\\vb{v}_1$"} value={`${fmtG(angle, 3)}°`} />
          {Math.abs(c1) < 0.04 && (
            <Callout tone="warn">
              <RichText text={en ? "$\\vb{x}_0$ is almost on the line of $\\psi$: with $c_1 \\approx 0$ the dominant term takes a long time to take over." : "$\\vb{x}_0$ está casi sobre la recta de $\\psi$: con $c_1 \\approx 0$ el término dominante tarda mucho en mandar."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: (en ? 'direction of $\\vb{x}_k$' : 'dirección de $\\vb{x}_k$'), color: ROLE.u, kind: 'arrow' },
            { label: (en ? 'eigenvector of $\\varphi \\approx 1.618$' : 'autovector de $\\varphi \\approx 1.618$'), color: ROLE.e1, kind: 'dash' },
            { label: (en ? 'eigenvector of $\\psi \\approx -0.618$' : 'autovector de $\\psi \\approx -0.618$'), color: ROLE.e2, kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 230px', minWidth: 0, maxWidth: 330 }}>
          <Plot x={[-1.25, 1.25]} y={[-1.25, 1.25]} grid={false} xStep={1} yStep={1} ariaLabel={en ? "Direction of the Fibonacci vector on the unit circle" : "Dirección del vector de Fibonacci sobre la circunferencia unidad"}>
            <Curve points={circle(1)} color="var(--ink-3)" width={1} opacity={0.6} />
            <InfiniteLine point={[0, 0]} direction={V1} color={ROLE.e1} width={1.5} dashed />
            <InfiniteLine point={[0, 0]} direction={V2} color={ROLE.e2} width={1.5} dashed />
            {traj.slice(0, k).map((x, i) => (
              <Arrow key={i} to={unit(x)} color={ROLE.u} width={1.25} opacity={0.18 + 0.5 * ((i + 1) / (k + 1))} headSize={6} />
            ))}
            <Arrow to={unit(xk)} color={ROLE.u} width={2.75} />
            <Label at={unit(V1)} tex="\varphi" offset={[8, -18]} />
            <Label at={[-unit(V2)[0], -unit(V2)[1]]} tex="\psi" offset={[6, 0]} />
            {start === 'free' && (
              <Draggable value={free} onChange={(p) => setFree(unit(p))} color={ROLE.u} r={6} label="\vb{x}_0" name={en ? "Initial direction x0" : "Dirección inicial x0"} />
            )}
          </Plot>
        </div>
        <div ref={tableRef} style={{ flex: '1 1 260px', minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', marginBottom: 6 }}>
            <RichText text={`${en ? "Second coordinate" : "Segunda coordenada"}: $x_{k,2} = c_1\\varphi^k + c_2\\psi^k$${integer ? (start === 'fib' ? ' $= F_k$' : ' $= L_k$') : ''}`} />
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums', fontSize: narrow ? 12 : 13 }}>
            <thead>
              <tr style={{ color: 'var(--ink-3)', textAlign: 'right' }}>
                <th style={TH}>
                  <RichText text="$k$" />
                </th>
                <th style={TH}>
                  <RichText text="$x_{k,2}$" />
                </th>
                <th style={TH}>
                  <span style={{ ...SW, background: ROLE.e1 }} />
                  <RichText text="$c_1\varphi^k$" />
                </th>
                <th style={TH}>
                  <span style={{ ...SW, background: ROLE.e2 }} />
                  <RichText text="$c_2\psi^k$" />
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const a = c1 * PHI ** i;
                const b = c2 * PSI ** i;
                return (
                  <tr key={i} style={{ textAlign: 'right', fontWeight: i === k ? 650 : 400, color: i === k ? 'var(--ink)' : 'var(--ink-2)', borderTop: '1px solid var(--line)' }}>
                    <td style={TD}>{i}</td>
                    <td style={TD}>{num(traj[i][1])}</td>
                    <td style={TD}>{fmtG(a, narrow ? 4 : 6)}</td>
                    <td style={TD}>{fmtG(b, narrow ? 3 : 4)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {start === 'fib' && (
            <div style={{ marginTop: 8, fontSize: 'var(--text-xs)', color: 'var(--ink-3)', lineHeight: 1.5 }}>
              <RichText text={en ? "Here $c_1 = -c_2 = 1/\\sqrt{5}$ and $\\abs{c_2\\psi^k} < 1/2$: rounding the orange term already gives $F_k$." : "Aquí $c_1 = -c_2 = 1/\\sqrt{5}$ y $\\abs{c_2\\psi^k} < 1/2$: redondear el sumando naranja ya da $F_k$."} />
            </div>
          )}
        </div>
      </div>
      <div style={{ marginTop: 10 }}>
        <Player locale={locale} stepper={stepper} label={(s) => `k = ${s}`} />
      </div>
      <div style={{ marginTop: 10 }}>
        <LineChart
          height={190}
          marker={k}
          endDots={false}
          series={[
            { name: (en ? 'ratio error' : 'error de la razón'), points: errSeries.pts, color: ROLE.u },
            { name: (en ? 'slope (|ψ|/φ)ᵏ ≈ 0.382ᵏ' : 'pendiente (|ψ|/φ)ᵏ ≈ 0.382ᵏ'), points: errSeries.ref, color: 'var(--ink-3)', dashed: true },
          ]}
          x={{ label: 'k', domain: [0, KMAX] }}
          y={{ label: (en ? '|ratio − φ|' : '|razón − φ|'), log: true, domain: [1e-10, 10], format: (v) => `10${supExp(Math.round(Math.log10(v)))}` }}
        />
      </div>
    </Widget>
  );
}

const TH = { padding: '2px 6px', fontWeight: 500 } as const;
const TD = { padding: '3px 6px' } as const;
const SW = { display: 'inline-block', width: 8, height: 8, borderRadius: 2, marginRight: 4, verticalAlign: 'middle' } as const;
const SUPS: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const supExp = (n: number) => String(n).split('').map((c) => SUPS[c] ?? c).join('');
