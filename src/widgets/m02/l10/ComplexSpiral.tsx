import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Parametric,
  Segmented,
  Select,
  MatrixInput,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  ControlGroup,
  Player,
  useStepper,
  useTween,
  usePlot,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { complexBasis, eig2x2, mv, num, tn, px, ClientOnly, useNarrow } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 5 de m02-l10: autovalores complejos como rotación más escala.
  Pregunta: ¿qué hace una matriz real cuyos autovalores son complejos?
  Los iterados xₖ = Aᵏx₀ describen una espiral elíptica. Si λ = a − bi tiene autovector v = u + iw, en la base
  (u, w) la matriz es C = [[a, −b], [b, a]] = |λ|·R(φ): al pasar a esas coordenadas (transición animada) la elipse
  se vuelve círculo y cada paso es exactamente un giro de φ = arg(a + bi) seguido de un escalado por |λ|.
*/

type PresetKey = 'out' | 'closed' | 'in' | 'rot';
const PRESETS: Record<PresetKey, { label: string; A: Mat2 }> = {
  out: { label: 'Espiral hacia fuera', A: [[0.8, -0.9], [0.6, 0.7]] },
  closed: { label: 'Órbita cerrada (det = 1)', A: [[1, -1], [0.5, 0.5]] },
  in: { label: 'Espiral hacia dentro', A: [[0.6, -0.8], [0.5, 0.5]] },
  rot: { label: 'Rotación de 90°', A: [[0, -1], [1, 0]] },
};
const K = 16;
const X0: Vec2 = [1, 0.2];

const lerpM = (a: Mat2, b: Mat2, t: number): Mat2 => [
  [a[0][0] + (b[0][0] - a[0][0]) * t, a[0][1] + (b[0][1] - a[0][1]) * t],
  [a[1][0] + (b[1][0] - a[1][0]) * t, a[1][1] + (b[1][1] - a[1][1]) * t],
];
const inv = (m: Mat2): Mat2 => {
  const d = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  return [
    [m[1][1] / d, -m[0][1] / d],
    [-m[1][0] / d, m[0][0] / d],
  ];
};

function OrbitDots({ pts, upto }: { pts: Vec2[]; upto: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.slice(0, upto + 1).map((p, k) => (
        <circle key={k} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={k === upto ? 0 : 4} fill={ROLE.w} stroke="var(--viz-surface)" strokeWidth={1.5} opacity={Math.max(0.25, 1 - (upto - k) * 0.06)} />
      ))}
    </g>
  );
}

export default function ComplexSpiral({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('out');
  const [A, setA] = useState<Mat2>(PRESETS.out.A);
  const [x0, setX0] = useState<Vec2>(X0);
  const [view, setView] = useState<'std' | 'can'>('std');
  const stepper = useStepper(K + 1, { interval: 380, startAtEnd: true });
  const narrow = useNarrow();
  const k = stepper.step;

  const e = useMemo(() => eig2x2(A), [A]);
  const cb = useMemo(() => complexBasis(A), [A]);
  const P: Mat2 | null = cb
    ? [
        [cb.u[0], cb.w[0]],
        [cb.u[1], cb.w[1]],
      ]
    : null;
  const Pinv = P ? inv(P) : null;
  const t = useTween(view === 'can' && Pinv ? 1 : 0, 650);
  const T: Mat2 = Pinv ? lerpM([[1, 0], [0, 1]], Pinv, t) : [[1, 0], [0, 1]];
  const show = (p: Vec2) => mv(T, p);

  const orbit = useMemo(() => {
    const xs: Vec2[] = [x0];
    let x = x0;
    for (let i = 0; i < K; i++) {
      x = mv(A, x);
      xs.push(x);
    }
    return xs;
  }, [A, x0]);

  // espiral continua: x(s) = P ρ^s R(sφ) P⁻¹ x₀
  const rho = cb ? Math.hypot(cb.a, cb.b) : 0;
  const phi = cb ? Math.atan2(cb.b, cb.a) : 0;
  const spiral = (s: number): Vec2 => {
    if (!P || !Pinv) return [NaN, NaN];
    const z = mv(Pinv, x0);
    const c = Math.cos(s * phi);
    const sn = Math.sin(s * phi);
    const g = rho ** s;
    return show(mv(P, [g * (c * z[0] - sn * z[1]), g * (sn * z[0] + c * z[1])]));
  };

  // ventana fija para toda la órbita en las dos vistas
  const R = useMemo(() => {
    let m = 1.5;
    const cands = [...orbit];
    for (const p of cands) {
      m = Math.max(m, Math.abs(p[0]), Math.abs(p[1]));
      if (Pinv) {
        const q = mv(Pinv, p);
        m = Math.max(m, Math.abs(q[0]), Math.abs(q[1]));
      }
    }
    return Math.min(6, m * 1.12);
  }, [orbit, Pinv]);

  const xk = show(orbit[k]);
  const choose = (key: PresetKey) => {
    setPreset(key);
    setA(PRESETS[key].A);
    setView('std');
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        choose('out');
        setX0(X0);
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      hint={english ? 'Play the orbit and then switch to the $(\\vb{u}, \\vb{w})$ basis: the ellipse becomes a circle.' : 'Reproduce la órbita y después cambia a la base $(\\vb{u}, \\vb{w})$: la elipse se vuelve círculo.'}
      controls={
        <>
          <Select label={english ? 'Matrix' : 'Matriz'} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((key) => ({ value: key, label: english ? ({ out: 'Outward spiral', closed: 'Closed orbit (det = 1)', in: 'Inward spiral', rot: '90° rotation' })[key] : PRESETS[key].label }))} onChange={choose} />
          <ControlGroup title={english ? 'Entries of A' : 'Entradas de A'}>
            <ClientOnly minHeight={64}>
              <MatrixInput
                value={A}
                onChange={(m) => {
                  setA(m as Mat2);
                }}
                step={0.05}
                name="A"
                columnColors={[ROLE.e1, ROLE.e2]}
              />
            </ClientOnly>
          </ControlGroup>
          <Segmented
            label={english ? 'Coordinates' : 'Coordenadas'}
            value={view}
            options={[
              { value: 'std', label: english ? 'Standard' : 'Estándar' },
              { value: 'can', label: 'Base (u, w)' },
            ]}
            onChange={(v) => cb && setView(v)}
          />
          <Player stepper={stepper} label={(s) => `k = ${s}`} />
        </>
      }
      readouts={
        cb ? (
          <>
            <LiveTex tex={`\\lambda = ${tn(cb.a)} \\pm ${tn(cb.b)}\\,i`} />
            <Readout label={english ? '$|\\lambda|$ (scale per step)' : '$|\\lambda|$ (escala por paso)'} value={num(rho, 3)} emphasis />
            <Readout label={english ? '$\\varphi = \\arg\\lambda$ (rotation per step)' : '$\\varphi = \\arg\\lambda$ (giro por paso)'} value={`${num((phi * 180) / Math.PI, 1)}°`} emphasis />
            <LiveTex tex={`\\mat{C} = \\begin{bmatrix} ${tn(cb.a)} & ${tn(-cb.b)} \\\\ ${tn(cb.b)} & ${tn(cb.a)} \\end{bmatrix}`} caption={english ? 'Matrix of A in the (u, w) basis' : 'Matriz de A en la base (u, w)'} />
            <Readout label="$\|\vb{x}_k\|$" value={num(Math.hypot(...orbit[k]), 3)} />
          </>
        ) : (
          <Callout tone="warn">
            <RichText
              text={english ? `Real eigenvalues (${e.kind === 'real' ? `$${tn(e.l1)}$ and $${tn(e.l2)}$` : `double $${tn(e.l1)}$`}): there is no rotation plane. Try making $a_{12}a_{21}$ more negative.` : `Autovalores reales (${e.kind === 'real' ? `$${tn(e.l1)}$ y $${tn(e.l2)}$` : `$${tn(e.l1)}$ doble`}): no hay plano de rotación. Prueba a hacer $a_{12}a_{21}$ más negativo.`}
            />
          </Callout>
        )
      }
    >
      <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 340 : 470} grid="major" ticks={false} ariaLabel={english ? 'Orbit of x under powers of A' : 'Órbita de x bajo potencias de A'}>
        {P && <Parametric f={spiral} t={[0, K]} samples={600} color={ROLE.w} width={1.25} opacity={0.4} />}
        {P && Pinv && (
          <Parametric
            f={(s) => {
              const z = mv(Pinv, x0);
              const r0 = Math.hypot(...z);
              return show(mv(P, [r0 * Math.cos(s), r0 * Math.sin(s)]));
            }}
            t={[0, 2 * Math.PI]}
            color="var(--ink-3)"
            width={1}
            dashed
          />
        )}
        {P && <Arrow to={show([P[0][0], P[1][0]])} color={ROLE.e1} width={2.5} label="\vb{u}" labelOffset={[6, -18]} />}
        {P && <Arrow to={show([P[0][1], P[1][1]])} color={ROLE.e2} width={2.5} label="\vb{w}" labelOffset={[6, -18]} />}
        <OrbitDots pts={orbit.map(show)} upto={k} />
        <Arrow to={xk} color={ROLE.w} width={2.75} label={`\\vb{x}_{${k}}`} labelOffset={xk[0] >= 0 ? [8, -16] : [-38, -16]} />
        <Draggable
          value={show(x0)}
          onChange={(p) => {
            const d = T[0][0] * T[1][1] - T[0][1] * T[1][0];
            setX0(Math.abs(d) > 1e-6 ? mv(inv(T), p) : p);
            stepper.setPlaying(false);
          }}
          color="var(--ink-2)"
          r={6.5}
          label="\vb{x}_0"
          labelOffset={[10, 6]}
          name={english ? 'initial vector x0' : 'vector inicial x0'}
        />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'iterates $\\vb{x}_k = \\mat{A}^k\\vb{x}_0$' : 'iterados $\\vb{x}_k = \\mat{A}^k\\vb{x}_0$', color: ROLE.w, kind: 'dot' },
            { label: '$\\vb{u} = \\operatorname{Re}\\vb{v}$', color: ROLE.e1, kind: 'arrow' },
            { label: '$\\vb{w} = \\operatorname{Im}\\vb{v}$', color: ROLE.e2, kind: 'arrow' },
            { label: english ? 'orbit of $\\vb{x}_0$ if $|\\lambda| = 1$' : 'órbita de $\\vb{x}_0$ si $|\\lambda| = 1$', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
