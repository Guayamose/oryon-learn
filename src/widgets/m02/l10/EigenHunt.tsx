import { useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Parametric,
  InfiniteLine,
  FunctionGraph,
  PointMark,
  Segment,
  MatrixInput,
  Readout,
  Select,
  Button,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  useAnimationFrame,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { eig2x2, mv, num, short, PlotText, ClientOnly, useNarrow, prefersReducedMotion } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 1 de m02-l10: a la caza de autovectores.
  Pregunta: ¿qué direcciones deja A sin girar?
  El lector recorre el círculo unidad con x (arrastrando o con «Barrer») y ve Ax. Cuando x y Ax quedan en la misma
  recta, la recta se ilumina y se registra el autovalor λ = xᵀAx. Debajo, la gráfica del área con signo
  det[x  Ax] frente al ángulo de x: sus ceros son las direcciones propias. Con una rotación la curva nunca toca
  el cero (autovalores complejos); con la cizalla lo toca sin cruzarlo (raíz doble, una sola dirección).
*/

type PresetKey = 'general' | 'sym' | 'reflect' | 'shear' | 'rot' | 'scale';
const PRESETS: Record<PresetKey, { label: string; A: Mat2 }> = {
  general: { label: 'No simétrica', A: [[1.5, 1], [0.5, 2]] },
  sym: { label: 'Simétrica', A: [[2, 1], [1, 2]] },
  reflect: { label: 'Reflexión', A: [[0.6, 0.8], [0.8, -0.6]] },
  shear: { label: 'Cizalla', A: [[1, 1], [0, 1]] },
  rot: { label: 'Rotación de 60°', A: [[0.5, -0.866], [0.866, 0.5]] },
  scale: { label: 'Homotecia 1.5 I', A: [[1.5, 0], [0, 1.5]] },
};

const DEG = 180 / Math.PI;
/** θ en [0, π): una recta, no un vector. */
const lineAngle = (t: number) => ((t % Math.PI) + Math.PI) % Math.PI;
const dir = (t: number): Vec2 => [Math.cos(t), Math.sin(t)];
/** área con signo det[x Ax] para x = (cos t, sin t) */
const crossAt = (A: Mat2, t: number) => {
  const x = dir(t);
  const y = mv(A, x);
  return x[0] * y[1] - x[1] * y[0];
};
const BINS = 36;

interface Hit {
  t: number; // ángulo de la recta en [0, π)
  lambda: number;
}

export default function EigenHunt({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('general');
  const [A, setA] = useState<Mat2>(PRESETS.general.A);
  const [theta, setTheta] = useState(0.35);
  const [hits, setHits] = useState<Hit[]>([]);
  const [visited, setVisited] = useState<boolean[]>(() => Array(BINS).fill(false));
  const [sweeping, setSweeping] = useState(false);
  const swept = useRef(0);
  const narrow = useNarrow();

  const eig = useMemo(() => eig2x2(A), [A]);
  const isScalar = eig.kind === 'repeated' && !eig.defective;

  const x = dir(theta);
  const Ax = mv(A, x);
  const nAx = Math.hypot(...Ax);
  const cr = x[0] * Ax[1] - x[1] * Ax[0];
  const sinAng = nAx < 1e-9 ? 0 : cr / nAx;
  const aligned = Math.abs(sinAng) < 0.012;
  const lam = x[0] * Ax[0] + x[1] * Ax[1];
  const angleXAx = nAx < 1e-9 ? 0 : Math.atan2(cr, x[0] * Ax[0] + x[1] * Ax[1]) * DEG;

  const reset = (k: PresetKey = preset) => {
    setA(PRESETS[k].A);
    setTheta(0.35);
    setHits([]);
    setVisited(Array(BINS).fill(false));
    setSweeping(false);
  };

  /**
   * Registra las direcciones propias que el barrido de t0 a t1 atraviesa o alcanza. Se usan las direcciones exactas
   * (fórmula cerrada) para no confundir un toque tangente, como el de la cizalla, con un umbral numérico.
   */
  const record = (M: Mat2, t0: number, t1: number) => {
    const found: Hit[] = [];
    const e = eig2x2(M);
    const dirs: Vec2[] = e.kind === 'real' ? [e.v1!, e.v2!] : e.kind === 'repeated' && e.defective ? [e.v1!] : [];
    // diferencia angular entre rectas, en (−π/2, π/2]
    const wrap = (a: number) => {
      let d = ((a % Math.PI) + Math.PI) % Math.PI;
      if (d > Math.PI / 2) d -= Math.PI;
      return d;
    };
    for (const v of dirs) {
      const phi = Math.atan2(v[1], v[0]);
      const d0 = wrap(phi - t0);
      const d1 = wrap(phi - t1);
      const crossed = Math.abs(d1) < 1e-9 || (Math.abs(t1 - t0) < Math.PI / 2 && Math.sign(d0) !== Math.sign(d1) && Math.abs(d0 - d1) < Math.PI / 2);
      if (crossed) {
        const w = mv(M, v);
        found.push({ t: lineAngle(phi), lambda: v[0] * w[0] + v[1] * w[1] });
      }
    }
    // marca las casillas visitadas (de 5°) entre t0 y t1
    const span = Math.abs(t1 - t0);
    const steps = Math.max(1, Math.ceil(span / (Math.PI / BINS / 2)));
    setVisited((prev) => {
      const next = [...prev];
      for (let i = 0; i <= steps; i++) {
        const t = lineAngle(t0 + ((t1 - t0) * i) / steps);
        next[Math.min(BINS - 1, Math.floor((t / Math.PI) * BINS))] = true;
      }
      return next;
    });
    if (found.length && !(eig2x2(M).kind === 'repeated' && !eig2x2(M).defective)) {
      setHits((prev) => {
        const next = [...prev];
        for (const h of found) {
          const dup = next.some((p) => {
            const d = Math.abs(p.t - h.t);
            return Math.min(d, Math.PI - d) < 0.03;
          });
          if (!dup) next.push(h);
        }
        return next.sort((p, q) => q.lambda - p.lambda);
      });
    }
  };

  const moveTo = (t: number) => {
    // tramo más corto desde el ángulo actual (theta puede haber acumulado vueltas durante un barrido):
    // evita registrar como recorridas direcciones por las que no se ha pasado
    const d = Math.atan2(Math.sin(t - theta), Math.cos(t - theta));
    record(A, theta, theta + d);
    setTheta(theta + d);
  };

  // imán: cerca de una dirección propia, se coloca exactamente sobre ella
  const snapAngle = (t: number) => {
    if (eig.kind === 'complex' || isScalar) return t;
    const cands = [eig.v1, eig.v2].filter(Boolean) as Vec2[];
    for (const v of cands) {
      for (const s of [1, -1]) {
        const tv = Math.atan2(s * v[1], s * v[0]);
        let d = t - tv;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < 0.045) return tv;
      }
    }
    return t;
  };

  useAnimationFrame(
    (_t, dt) => {
      const step = Math.min(dt, 0.05) * ((2 * Math.PI) / 6);
      const nt = theta + step;
      record(A, theta, nt);
      setTheta(nt);
      swept.current += step;
      if (swept.current >= 2 * Math.PI) setSweeping(false);
    },
    sweeping,
  );

  const startSweep = () => {
    if (prefersReducedMotion()) {
      // sin animación: recorre la vuelta entera de golpe
      const n = 720;
      let t = theta;
      for (let i = 0; i < n; i++) {
        record(A, t, t + (2 * Math.PI) / n);
        t += (2 * Math.PI) / n;
      }
      setTheta(t);
      return;
    }
    swept.current = 0;
    setSweeping(true);
  };

  const coverage = visited.filter(Boolean).length / BINS;
  const R = 3.2;
  const curveMax = useMemo(() => {
    let m = 0.2;
    for (let i = 0; i <= 180; i++) m = Math.max(m, Math.abs(crossAt(A, (i * Math.PI) / 180)));
    return m;
  }, [A]);

  const onMatrix = (m: number[][]) => {
    setA(m as Mat2);
    setHits([]);
    setVisited(Array(BINS).fill(false));
  };

  const status = (() => {
    if (isScalar) return { tone: 'info' as const, text: english ? `All directions are eigenlines: $\\mat{A} = ${short(eig.l1)}\\,\\mat{I}$ stretches everything equally.` : `Todas las direcciones son propias: $\\mat{A} = ${short(eig.l1)}\\,\\mat{I}$ estira todo por igual.` };
    if (coverage < 0.999) return null;
    if (hits.length === 0) return { tone: 'warn' as const, text: english ? 'You visited every direction and $\\mat{A}\\vb{x}$ never lies on the line of $\\vb{x}$: there are no real eigenvalues. They are complex.' : 'Has recorrido todas las direcciones y $\\mat{A}\\vb{x}$ nunca cae sobre la recta de $\\vb{x}$: no hay autovalores reales. Son complejos.' };
    if (hits.length === 1) return { tone: 'warn' as const, text: english ? 'One invariant line: the curve touches zero without crossing (a double root), and there is no eigenvector basis.' : 'Una sola recta invariante: la curva toca el cero sin cruzarlo (raíz doble) y no hay una base de autovectores.' };
    return { tone: 'good' as const, text: english ? 'Two invariant lines: in their basis, $\\mat{A}$ only stretches.' : 'Dos rectas invariantes: en la base que forman, $\\mat{A}$ solo estira.' };
  })();

  const plotH = narrow ? 320 : 440;

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={english ? 'Drag the tip of $\\vb{x}$ around the circle or press “Sweep”. When $\\mat{A}\\vb{x}$ lies on the line of $\\vb{x}$, you have found an eigenvector.' : 'Arrastra la punta de $\\vb{x}$ por el círculo o pulsa «Barrer». Cuando $\\mat{A}\\vb{x}$ cae sobre la recta de $\\vb{x}$, has encontrado un autovector.'}
      controls={
        <>
          <Select
            label={english ? 'Matrix' : 'Matriz'}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: english ? ({ general: 'Nonsymmetric', sym: 'Symmetric', reflect: 'Reflection', shear: 'Shear', rot: '60° rotation', scale: 'Scaling 1.5 I' })[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setPreset(k);
              reset(k);
            }}
          />
          <ControlGroup title={english ? 'Entries of A' : 'Entradas de A'}>
            <ClientOnly minHeight={64}>
              <MatrixInput value={A} onChange={onMatrix} step={0.05} name="A" columnColors={[ROLE.e1, ROLE.e2]} />
            </ClientOnly>
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={startSweep} disabled={sweeping}>
              {english ? 'Sweep' : 'Barrer'}
            </Button>
            <Button
              onClick={() => {
                setHits([]);
                setVisited(Array(BINS).fill(false));
              }}
            >
              {english ? 'Clear record' : 'Borrar registro'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Angle of $\\vb{x}$' : 'Ángulo de $\\vb{x}$'} value={`${num(((theta * DEG) % 360 + 360) % 360, 1)}°`} />
          <Readout label={english ? 'Angle from $\\vb{x}$ to $\\mat{A}\\vb{x}$' : 'Ángulo de $\\vb{x}$ a $\\mat{A}\\vb{x}$'} value={`${num(angleXAx, 1)}°`} emphasis={aligned} />
          <Readout label="$\det[\vb{x}\;\mat{A}\vb{x}]$" value={num(cr, 3)} />
          {aligned && <Readout label="$\lambda = \vb{x}\T\mat{A}\vb{x}$" value={num(lam, 3)} emphasis />}
          <Readout label={english ? 'Directions visited' : 'Direcciones recorridas'} value={`${Math.round(coverage * 100)} %`} />
          <Readout label={english ? 'Recorded eigenvalues' : 'Autovalores registrados'} value={hits.length ? hits.map((h) => num(h.lambda, 2)).join(',  ') : (english ? 'none' : 'ninguno')} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-R, R]} y={[-2.7, 2.7]} height={plotH} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={english ? 'Vector x on the unit circle and its image Ax' : 'Vector x en el círculo unidad y su imagen Ax'}>
        {/* imagen del círculo unidad: la elipse que recorre Ax */}
        <Parametric f={(t) => mv(A, dir(t))} t={[0, 2 * Math.PI]} color={ROLE.w} width={1.25} opacity={0.35} dashed />
        <Parametric f={(t) => dir(t)} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.25} />
        {/* rectas propias registradas */}
        {hits.map((h, i) => (
          <g key={i}>
            <InfiniteLine point={[0, 0]} direction={dir(h.t)} color="var(--ink-2)" width={1.25} dashed opacity={0.75} />
          </g>
        ))}
        {/* recta de x */}
        <InfiniteLine point={[0, 0]} direction={x} color={aligned ? 'var(--accent)' : ROLE.u} width={aligned ? 3 : 1} opacity={aligned ? 0.55 : 0.3} />
        {aligned && nAx > 0.05 && <Arrow to={Ax} color="var(--accent)" width={9} opacity={0.22} headSize={0} />}
        <Arrow to={Ax} color={ROLE.w} width={2.75} label="\mat{A}\vb{x}" labelOffset={Ax[0] >= 0 ? [10, -14] : [-44, -14]} />
        <Arrow to={x} color={ROLE.u} width={2.5} />
        <Draggable
          value={x}
          onChange={(p) => {
            if (sweeping) setSweeping(false);
            moveTo(snapAngle(Math.atan2(p[1], p[0])));
          }}
          color={ROLE.u}
          r={7}
          label="\vb{x}"
          labelOffset={x[0] >= 0 ? [12, 6] : [-28, 6]}
          name={english ? 'vector x on the unit circle' : 'vector x en el círculo unidad'}
          constrain={(p) => {
            const n = Math.hypot(...p) || 1;
            return [p[0] / n, p[1] / n];
          }}
        />
        {hits.map((h, i) => {
          const d = dir(h.t);
          const s = d[1] < -0.05 || (Math.abs(d[1]) <= 0.05 && d[0] < 0) ? -1 : 1;
          const at: Vec2 = [s * d[0] * 2.55, s * d[1] * 2.55];
          return (
            <PlotText key={`t${i}`} at={at} offset={[0, -12]}>
              {`λ = ${short(h.lambda, 2)}`}
            </PlotText>
          );
        })}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: english ? '$\\vb{x}$ on the unit circle' : '$\\vb{x}$ en el círculo unidad', color: ROLE.u, kind: 'arrow' },
            { label: english ? '$\\mat{A}\\vb{x}$ and its ellipse' : '$\\mat{A}\\vb{x}$ y la elipse que recorre', color: ROLE.w, kind: 'arrow' },
            { label: english ? 'recorded eigenline' : 'recta propia registrada', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.25rem 0 0.1rem 0.25rem' }}>
          <RichText text={english ? '$\\det[\\vb{x}\\;\\mat{A}\\vb{x}]$ by angle of the line of $\\vb{x}$: zero at eigendirections' : '$\\det[\\vb{x}\\;\\mat{A}\\vb{x}]$ según el ángulo de la recta de $\\vb{x}$: se anula en las direcciones propias'} />
        </div>
        <Plot
          x={[0, 180]}
          y={[-curveMax * 1.6, curveMax * 1.2]}
          equal={false}
          height={narrow ? 130 : 150}
          grid={false}
          axes={false}
          ticks={false}
          margin={{ left: 10, bottom: 4, top: 6, right: 10 }}
          ariaLabel={english ? 'Signed area det[x Ax] versus the angle of x' : 'Área con signo det[x Ax] en función del ángulo de x'}
        >
          {[0, 30, 60, 90, 120, 150, 180].map((d) => (
            <g key={d}>
              <Segment from={[d, -curveMax * 1.2]} to={[d, curveMax * 1.2]} color="var(--viz-grid)" width={1} />
              <PlotText at={[d, -curveMax * 1.42]} anchor={d === 0 ? 'start' : d === 180 ? 'end' : 'middle'} offset={[d === 0 ? 3 : d === 180 ? -3 : 0, 0]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                {`${d}°`}
              </PlotText>
            </g>
          ))}
          <Segment from={[0, 0]} to={[180, 0]} color="var(--viz-axis)" width={1.25} />
          <FunctionGraph f={(d) => crossAt(A, d / DEG)} color={ROLE.w} width={2} />
          {hits.flatMap((h, i) =>
            (h.t * DEG < 0.5 ? [h.t * DEG, 180] : [h.t * DEG]).map((d) => <PointMark key={`${i}-${d}`} at={[d, 0]} color="var(--ink-2)" r={4.5} hollow />),
          )}
          <PointMark at={[lineAngle(theta) * DEG, crossAt(A, lineAngle(theta))]} color={ROLE.u} r={5} />
        </Plot>
      </div>
    </Widget>
  );
}
