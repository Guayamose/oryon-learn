import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Parametric,
  Polygon,
  Curve,
  PointMark,
  Segmented,
  Toggle,
  Button,
  Slider,
  ControlGroup,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  useAnimationFrame,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { DEFAULT_CONS, q4, kktProject, conValue, conGrad, regionPolygon, add, sub, scl, nrm, dot, nf, type Con } from './lib';

/*
  Interactivo 2 de m06-l05: restricciones activas y multiplicadores.
  Pregunta: ¿cómo decide el problema qué restricciones «pesan» en el óptimo y cuánto?
  Problema: min ½‖x − c‖² sobre una región convexa (un disco recortado por tres rectas). El lector arrastra c, el
  mínimo sin restricciones. El interactivo resuelve el sistema KKT por enumeración de conjuntos activos, marca las
  restricciones activas y dibuja −∇f₀ = c − x* como combinación cónica Σ λᵢ∇fᵢ de los gradientes activos
  (los sumandos se encadenan punta con cola hasta llegar a c). Cuando c entra en la región, todos los multiplicadores
  se anulan; cuando c sale por una cara, el multiplicador de esa cara crece desde 0 (con normal unitaria, es la
  distancia de c a la recta).
*/

const COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)'];
const NAMES = ['f_1', 'f_2', 'f_3', 'f_4'];
const VIEW = { x: [-3.4, 3.4] as [number, number], y: [-1.7, 3.7] as [number, number] };
const C0: Vec2 = [1.18, 3.2];
const B0 = [2, 1.35, 1.45, 1.1];
/** c exactamente sobre la recta f₄ (y = −1.1) con la región por defecto: activa con λ₄ = 0 */
const C_DEG: Vec2 = [0.3, -1.1];

const buildCons = (b: number[]): Con[] =>
  DEFAULT_CONS.map((g, i) => (g.kind === 'disc' ? { kind: 'disc', R: b[i] } : { kind: 'lin', a: g.a, b: b[i] }));

const clampC = (p: Vec2): Vec2 => [Math.max(VIEW.x[0] + 0.1, Math.min(VIEW.x[1] - 0.1, p[0])), Math.max(VIEW.y[0] + 0.1, Math.min(VIEW.y[1] - 0.1, p[1]))];

export default function KktActiveSet({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [c, setC] = useState<Vec2>(C0);
  const [b, setB] = useState<number[]>(B0);
  const [feas, setFeas] = useState(false);
  const [mode, setMode] = useState<'drag' | 'tour'>('drag');
  const [t, setT] = useState(0);
  const narrow = useNarrow();

  const cons = useMemo(() => buildCons(b), [b]);
  const sol = useMemo(() => kktProject(c, cons), [c, cons]);
  const poly = useMemo(() => regionPolygon(cons), [cons]);

  useAnimationFrame((_, dt) => {
    const nt = t + dt;
    setT(nt);
    const r = 2.5 * (1 + Math.sin(1.25 * nt - 1.2));
    const phi = 0.5 * nt + 1.1;
    setC(clampC([r * Math.cos(phi), 0.3 + 0.85 * r * Math.sin(phi)]));
  }, mode === 'tour');

  const x = sol.x;
  const g = cons.map((cn) => conValue(cn, x));
  const active = g.map((v) => Math.abs(v) < 1e-6);
  const gradF: Vec2 = sub(x, c); // ∇f₀(x*)
  const resid = (() => {
    let s: Vec2 = gradF;
    cons.forEach((cn, i) => (s = add(s, scl(conGrad(cn, x), sol.lambda[i]))));
    return nrm(s);
  })();
  const comp = cons.reduce((acc, _cn, i) => acc + Math.abs(sol.lambda[i] * g[i]), 0);
  const nActive = active.filter(Boolean).length;
  const nPos = sol.lambda.filter((l) => l > 1e-9).length;

  /* borde de la región, coloreado por la restricción que lo define */
  const edges = useMemo(() => {
    const out: { idx: number; pts: Vec2[] }[] = [];
    let curRun: { idx: number; pts: Vec2[] } | null = null;
    const n = poly.length;
    for (let k = 0; k <= n; k++) {
      const p0 = poly[k % n];
      const p1 = poly[(k + 1) % n];
      const mid: Vec2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      let best = 0;
      let bv = Infinity;
      cons.forEach((cn, i) => {
        const v = Math.abs(conValue(cn, mid));
        if (v < bv) {
          bv = v;
          best = i;
        }
      });
      if (!curRun || curRun.idx !== best) {
        curRun = { idx: best, pts: [p0] };
        out.push(curRun);
      }
      curRun.pts.push(p1);
    }
    return out;
  }, [poly, cons]);

  /* cono de los gradientes activos y cono de direcciones factibles */
  const actGrads = cons.map((cn, i) => (active[i] ? conGrad(cn, x) : null)).filter(Boolean) as Vec2[];
  const R = Math.max(1.4, nrm(sub(c, x)) + 0.35);
  const normalCone = useMemo(() => {
    if (actGrads.length < 2) return null;
    const [u1, u2] = actGrads;
    const a1 = Math.atan2(u1[1], u1[0]);
    let da = Math.atan2(u2[1], u2[0]) - a1;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < 1e-6 || Math.abs(Math.abs(da) - Math.PI) < 1e-6) return null;
    const pts: Vec2[] = [x];
    for (let k = 0; k <= 24; k++) {
      const a = a1 + (da * k) / 24;
      pts.push([q4(x[0] + R * Math.cos(a)), q4(x[1] + R * Math.sin(a))]);
    }
    return pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actGrads.map((v) => v.join()).join('|'), x[0], x[1], R]);

  const feasCone = useMemo(() => {
    if (!feas) return null;
    const N = 240;
    const ok: boolean[] = [];
    for (let k = 0; k < N; k++) {
      const a = (2 * Math.PI * k) / N;
      const d: Vec2 = [Math.cos(a), Math.sin(a)];
      ok.push(actGrads.every((u) => dot(u, d) <= 1e-9));
    }
    const k0 = ok.findIndex((v) => !v);
    if (k0 < 0) return { full: true, pts: Array.from({ length: N }, (_, k) => [q4(x[0] + 0.9 * Math.cos((2 * Math.PI * k) / N)), q4(x[1] + 0.9 * Math.sin((2 * Math.PI * k) / N))] as Vec2) };
    const pts: Vec2[] = [x];
    for (let j = 1; j <= N; j++) {
      const idx = (k0 + j) % N;
      if (ok[idx]) {
        const a = (2 * Math.PI * idx) / N;
        pts.push([q4(x[0] + 0.9 * Math.cos(a)), q4(x[1] + 0.9 * Math.sin(a))]);
      }
    }
    return pts.length > 1 ? { full: false, pts } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feas, actGrads.map((v) => v.join()).join('|'), x[0], x[1]]);

  /* cadena Σ λᵢ ∇fᵢ de punta a cola desde x* hasta c */
  const chain: { from: Vec2; to: Vec2; i: number }[] = [];
  {
    let cur = x;
    cons.forEach((cn, i) => {
      if (sol.lambda[i] > 1e-9) {
        const nxt = add(cur, scl(conGrad(cn, x), sol.lambda[i]));
        chain.push({ from: cur, to: nxt, i });
        cur = nxt;
      }
    });
  }

  const radii = useMemo(() => {
    const r0 = nrm(sub(c, x));
    const base = [0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.2];
    return { r0, others: base.filter((r) => Math.abs(r - r0) > 0.16 && r > r0 * 0 + 0.0) };
  }, [c, x]);

  const reset = () => {
    setMode('drag');
    setC(C0);
    setB(B0);
    setFeas(false);
  };

  const status =
    nActive === 0
      ? en ? '$\\vb{c}$ is inside the region: the optimum is $\\vb{c}$ itself and all multipliers are $0$.' : '$\\vb{c}$ está dentro de la región: el óptimo es el propio $\\vb{c}$ y todos los multiplicadores valen $0$.'
      : nPos === 0
        ? en ? 'The optimum touches the boundary but no multiplier is positive: $\\vb{c}$ lies exactly on the boundary (degenerate active constraint, $f_i = 0$ and $\\lambda_i = 0$).' : 'El óptimo toca el borde pero ningún multiplicador es positivo: $\\vb{c}$ está justo en la frontera (restricción activa degenerada, $f_i = 0$ y $\\lambda_i = 0$).'
        : nPos === 1
          ? en ? 'One constraint pushes: the optimum is the projection of $\\vb{c}$ onto its boundary, and its multiplier is the distance from $\\vb{c}$ to that boundary (the normal is unit length).' : 'Una restricción empuja: el óptimo es la proyección de $\\vb{c}$ sobre su borde y su multiplicador es la distancia de $\\vb{c}$ a ese borde (la normal es unitaria).'
          : en ? 'Two active constraints: $-\\nabla f_0$ lies within the cone generated by their gradients and both multipliers are positive.' : 'Dos restricciones activas: $-\\nabla f_0$ queda dentro del cono que generan sus gradientes y los dos multiplicadores son positivos.';

  const plotH = narrow ? 320 : 430;
  const fmtLam = (i: number) => {
    if (!active[i]) return `${en ? 'inactive' : 'inactiva'} (${nf(g[i], 2)})`;
    return `λ = ${nf(sol.lambda[i], 3)}`;
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Drag $\vb{c}$, the unconstrained minimum of $f_0 = \tfrac12\|\vb{x} - \vb{c}\|^2$. With “Tour” it enters and leaves the region; use the sliders to move the constraints.` : String.raw`Arrastra $\vb{c}$, el mínimo sin restricciones de $f_0 = \tfrac12\|\vb{x} - \vb{c}\|^2$. Con «Recorrer» sale y entra de la región; con los deslizadores puedes mover las propias restricciones.`}
      controls={
        <>
          <Segmented
            label={en ? 'Move' : 'Mover'}
            value={mode}
            options={[
              { value: 'drag', label: en ? 'Manually' : 'A mano' },
              { value: 'tour', label: en ? 'Tour' : 'Recorrer' },
            ]}
            onChange={setMode}
          />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => (setMode('drag'), setC([0.2, 0.4]))}>{en ? 'c inside' : 'c dentro'}</Button>
            <Button onClick={() => (setMode('drag'), setC([2.6, -0.1]))}>{en ? 'One active' : 'Una activa'}</Button>
            <Button onClick={() => (setMode('drag'), setC(C0))}>{en ? 'Two active' : 'Dos activas'}</Button>
            <Button onClick={() => (setMode('drag'), setB(B0), setC(C_DEG))}>{en ? 'Degenerate active' : 'Activa degenerada'}</Button>
          </div>
          <Toggle label={en ? String.raw`Feasible directions at $\vb{x}^\star$` : String.raw`Direcciones factibles en $\vb{x}^\star$`} checked={feas} onChange={setFeas} />
          <ControlGroup title={en ? 'Shift constraints' : 'Desplazar restricciones'}>
            <Slider label={en ? '$R$ of $f_1$ (disk)' : '$R$ de $f_1$ (disco)'} value={b[0]} min={1.3} max={3} step={0.05} onChange={(v) => setB([v, b[1], b[2], b[3]])} color={COLORS[0]} />
            <Slider label={en ? '$b_2$ of $f_2$' : '$b_2$ de $f_2$'} value={b[1]} min={0.3} max={2.4} step={0.05} onChange={(v) => setB([b[0], v, b[2], b[3]])} color={COLORS[1]} />
            <Slider label={en ? '$b_3$ of $f_3$' : '$b_3$ de $f_3$'} value={b[2]} min={0.3} max={2.4} step={0.05} onChange={(v) => setB([b[0], b[1], v, b[3]])} color={COLORS[2]} />
            <Slider label={en ? '$b_4$ of $f_4$' : '$b_4$ de $f_4$'} value={b[3]} min={0.3} max={2.0} step={0.05} onChange={(v) => setB([b[0], b[1], b[2], v])} color={COLORS[3]} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          {cons.map((_cn, i) => (
            <Readout key={i} label={`$${NAMES[i]}$ ${i === 0 ? (en ? '(disk)' : '(disco)') : (en ? '(line)' : '(recta)')}`} value={fmtLam(i)} color={COLORS[i]} emphasis={sol.lambda[i] > 1e-9} />
          ))}
          <Readout label="$f_0(\vb{x}^\star)$" value={nf(0.5 * dot(gradF, gradF), 3)} />
          <Readout label="$\|\nabla f_0 + \sum_i \lambda_i \nabla f_i\|$" value={nf(resid, 6)} />
          <Readout label="$\sum_i \lambda_i f_i(\vb{x}^\star)$" value={nf(comp, 6)} />
          <Callout tone={nPos >= 2 ? 'good' : 'info'}>
            <RichText text={status} />
          </Callout>
        </>
      }
    >
      <Plot x={VIEW.x} y={VIEW.y} height={plotH} grid={false} ticks={false} ariaLabel={en ? 'Feasible region, optimum, active gradients and multipliers' : 'Región factible, óptimo, gradientes activos y multiplicadores'}>
        {poly.length > 0 && <Polygon points={poly} fill="var(--viz-1)" fillOpacity={0.07} stroke="none" />}
        {radii.others.map((r) => (
          <Parametric key={r} f={(a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]} t={[0, 2 * Math.PI]} color="var(--line-strong)" width={1} samples={90} />
        ))}
        {radii.r0 > 0.02 && <Parametric f={(a) => [c[0] + radii.r0 * Math.cos(a), c[1] + radii.r0 * Math.sin(a)]} t={[0, 2 * Math.PI]} color={ROLE.u} width={2} samples={120} />}
        {feasCone && (feasCone.full ? <Polygon points={feasCone.pts} fill="var(--viz-3)" fillOpacity={0.16} stroke="var(--viz-3)" width={1} /> : <Polygon points={feasCone.pts} fill="var(--viz-3)" fillOpacity={0.22} stroke="var(--viz-3)" width={1} />)}
        {normalCone && <Polygon points={normalCone} fill={ROLE.u} fillOpacity={0.11} stroke={ROLE.u} width={1} />}
        {edges.map((e, k) => (
          <Curve key={k} points={e.pts} color={COLORS[e.idx]} width={active[e.idx] ? 4.5 : 3} />
        ))}
        {/* gradientes unitarios de las restricciones activas */}
        {cons.map((cn, i) => (active[i] ? <Arrow key={`g${i}`} from={x} to={add(x, scl(conGrad(cn, x), 0.8))} color={COLORS[i]} width={1.75} opacity={0.75} label={`\\nabla ${NAMES[i]}`} labelOffset={[6, -6]} /> : null))}
        {/* −∇f₀ = c − x* */}
        {radii.r0 > 0.05 && <Arrow from={x} to={c} color={ROLE.u} width={2} dashed opacity={0.9} />}
        {chain.map((a) => (
          <Arrow key={`c${a.i}`} from={a.from} to={a.to} color={COLORS[a.i]} width={3.5} />
        ))}
        <PointMark at={x} color="var(--ink)" r={6} label="\vb{x}^\star" labelOffset={[10, 12]} />
        <Draggable
          value={c}
          onChange={(q) => {
            setMode('drag');
            setC(clampC(q));
          }}
          color={ROLE.u}
          r={8}
          label="\vb{c}"
          labelOffset={[12, -12]}
          name={en ? 'unconstrained minimum c' : 'mínimo sin restricciones c'}
          constrain={clampC}
        />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'contours of $f_0$ (circles around $\\vb{c}$)' : 'curvas de nivel de $f_0$ (círculos en torno a $\\vb{c}$)', color: ROLE.u, kind: 'line' },
            { label: '$-\\nabla f_0 = \\vb{c} - \\vb{x}^\\star$', color: ROLE.u, kind: 'dash' },
            { label: en ? '$\\lambda_i\\nabla f_i$ chained to $\\vb{c}$' : '$\\lambda_i\\nabla f_i$ encadenados hasta $\\vb{c}$', color: 'var(--viz-2)', kind: 'arrow' },
            { label: en ? 'cone of active gradients' : 'cono de los gradientes activos', color: ROLE.u, kind: 'area' },
            ...(feas ? [{ label: en ? 'feasible directions' : 'direcciones factibles', color: 'var(--viz-3)', kind: 'area' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
