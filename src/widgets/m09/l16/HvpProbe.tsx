import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Arrow, Draggable, Contours, InfiniteLine, PointMark, FunctionGraph, Segment, Select, Button, Toggle, Slider, Readout, LiveTex, Callout, RichText, ControlGroup, Legend, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { SURFACES, gradHv, hessian, eigSym2, fval, type SurfKey } from './lib';

/*
  Interactivo 1 de m09-l16: sonda de curvatura con HVP.
  Pregunta: ¿qué es H v y qué se puede averiguar de la curvatura sin formar nunca H?
  El lector arrastra el punto p y la dirección unitaria v. Se dibujan ∇f(p), ∇f(p + δv) y δ·Hv colocado en la punta
  de ∇f(p): el HVP es lo que cambia el gradiente al moverte en v. A la derecha, el corte φ(t) = f(p + tv) y su parábola
  local φ(0) + t ∇f·v + ½t² vᵀHv. Con «Paso de potencia» v ← Hv/‖Hv‖: v gira hacia la dirección de mayor curvatura en
  valor absoluto. Gradiente y Hv salen de dos evaluaciones con números hiperduales (exactos, sin diferencias finitas).
*/

const G_COL = ROLE.e1; // gradientes
const HV_COL = ROLE.w; // H v
const V_COL = ROLE.u; // dirección v

const unit = (v: Vec2): Vec2 => {
  const n = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / n, v[1] / n];
};

export default function HvpProbe({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [k, setK] = useState<SurfKey>('valle');
  const S = SURFACES[k];
  const [p, setP] = useState<Vec2>(S.p0);
  const [v, setV] = useState<Vec2>([1, 0]);
  const [iters, setIters] = useState(0);
  const [running, setRunning] = useState(false);
  const [showEig, setShowEig] = useState(false);
  const [DELTA, setDelta] = useState(0.3);

  const { f, g, Hv } = gradHv(k, p, v);
  const q: Vec2 = [p[0] + DELTA * v[0], p[1] + DELTA * v[1]];
  const gq = gradHv(k, q, v).g;
  const H = hessian(k, p);
  const E = eigSym2(H);
  const big = Math.abs(E.l1) >= Math.abs(E.l2) ? { l: E.l1, v: E.v1 } : { l: E.l2, v: E.v2 };
  const curv = v[0] * Hv[0] + v[1] * Hv[1];
  const slope = g[0] * v[0] + g[1] * v[1];
  const nHv = Math.hypot(Hv[0], Hv[1]);
  const angle = (Math.acos(Math.min(1, Math.abs(v[0] * big.v[0] + v[1] * big.v[1]))) * 180) / Math.PI;
  // diferencia de gradientes (∇f(q) − ∇f(p))/δ frente a H v
  const secant: Vec2 = [(gq[0] - g[0]) / DELTA, (gq[1] - g[1]) / DELTA];

  // escala común para las flechas de gradiente y de δ·Hv
  const sigma = 0.9 / Math.max(0.3, Math.hypot(g[0], g[1]), Math.hypot(gq[0], gq[1]), DELTA * nHv);
  const tipG: Vec2 = [p[0] + sigma * g[0], p[1] + sigma * g[1]];

  const powerStep = () => {
    setV((old) => {
      const r = gradHv(k, p, old).Hv;
      return Math.hypot(r[0], r[1]) < 1e-12 ? old : unit(r);
    });
    setIters((i) => i + 1);
  };
  useEffect(() => {
    if (!running) return;
    if (iters >= 15) {
      setRunning(false);
      return;
    }
    const id = window.setTimeout(powerStep, 450);
    return () => window.clearTimeout(id);
  }, [running, iters]); // eslint-disable-line react-hooks/exhaustive-deps

  const setSurface = (key: SurfKey) => {
    setK(key);
    setP(SURFACES[key].p0);
    setV([1, 0]);
    setIters(0);
    setRunning(false);
    setDelta(0.3);
  };

  // corte 1D y modelo cuadrático
  const phi = (t: number) => fval(k, [p[0] + t * v[0], p[1] + t * v[1]]);
  const quad = (t: number) => f + t * slope + 0.5 * t * t * curv;
  const yr = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= 60; i++) {
      const t = -1 + i / 30;
      const a = phi(t);
      lo = Math.min(lo, a);
      hi = Math.max(hi, a);
    }
    const pad = Math.max(0.1, 0.15 * (hi - lo));
    return [lo - pad, hi + pad] as [number, number];
  }, [k, p, v]); // eslint-disable-line react-hooks/exhaustive-deps

  const ph = narrow ? 300 : 360;
  const vTip: Vec2 = [p[0] + 0.55 * v[0], p[1] + 0.55 * v[1]];

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => setSurface('valle')}
      hint={tr("Arrastra $\\vb{p}$ y la punta de $\\vb{v}$. Pulsa «Paso de potencia» o «Iterar» y mira cómo $\\vb{v}$ gira hacia la dirección de mayor curvatura.", "Drag $\\vb{p}$ and the tip of $\\vb{v}$. Press “Power step” or “Iterate” and watch $\\vb{v}$ rotate toward the direction of greatest curvature.")}
      controls={
        <>
          <ControlGroup title={tr("Función", "Function")}>
            <Select label="f" value={k} options={(Object.keys(SURFACES) as SurfKey[]).map((key) => ({ value: key, label: locale === 'en' ? ({ valle: 'Curved valley', elipse: 'Rotated quadratic', silla: 'Saddle', ondas: 'Wavy' })[key] : SURFACES[key].label }))} onChange={setSurface} />
          </ControlGroup>
          <ControlGroup title={tr("Diferencia de gradientes", "Difference of gradients")}>
            <Slider label={tr("paso $\\delta$", "step $\\delta$")} value={DELTA} min={0.02} max={0.6} step={0.01} onChange={setDelta} color={G_COL} />
          </ControlGroup>
          <ControlGroup title={tr("Iteración de potencia con HVPs", "Power iteration with HVPs")}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button onClick={powerStep}>{tr("Paso de potencia", "Power step")}</Button>
              <Button variant="primary" onClick={() => setRunning(true)} disabled={running}>
                {tr("Iterar", "Iterate")}
              </Button>
              <Button
                onClick={() => {
                  setV([1, 0]);
                  setIters(0);
                  setRunning(false);
                }}
              >
                v = e₁
              </Button>
            </div>
            <Toggle label={tr("Mostrar los autovectores de H", "Show the eigenvectors of H")} checked={showEig} onChange={setShowEig} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <LiveTex tex={S.tex} />
          <Readout label={tr("Pendiente $\\nabla f\\cdot\\vb{v}$", "Slope $\\nabla f\\cdot\\vb{v}$")} value={num(slope, 3)} />
          <Readout label={tr("Curvatura $\\vb{v}\\T\\mat{H}\\vb{v}$", "Curvature $\\vb{v}\\T\\mat{H}\\vb{v}$")} value={num(curv, 3)} color={HV_COL} emphasis />
          <Readout label={tr("$\\mat{H}\\vb{v}$ (hiperduales)", "$\\mat{H}\\vb{v}$ (hyperduals)")} value={`(${num(Hv[0], 3)}, ${num(Hv[1], 3)})`} color={HV_COL} />
          <Readout label="$(\nabla f(\vb{p} + \delta\vb{v}) - \nabla f(\vb{p}))/\delta$" value={`(${num(secant[0], 3)}, ${num(secant[1], 3)})`} color={G_COL} />
          <Readout label={tr("Pasos de potencia", "Power steps")} value={String(iters)} />
          <Readout label={tr("Ángulo de $\\vb{v}$ con el autovector de mayor $\\abs{\\lambda}$", "Angle between $\\vb{v}$ and eigenvector with largest $\\abs{\\lambda}$")} value={`${num(angle, 1)}°`} />
          {showEig && <Readout label={tr("Autovalores de $\\mat{H}(\\vb{p})$", "Eigenvalues of $\\mat{H}(\\vb{p})$")} value={`${num(E.l1, 3)},  ${num(E.l2, 3)}`} />}
          {iters >= 3 && angle < 1 && (
            <Callout tone="good">
              <RichText text={locale === 'en' ? `Converged: $\\vb{v}\\T\\mat{H}\\vb{v} = ${num(curv, 3)}$ is the eigenvalue with largest magnitude, without forming $\\mat{H}$. Each step cost one HVP.` : `Convergido: $\\vb{v}\\T\\mat{H}\\vb{v} = ${num(curv, 3)}$ es el autovalor de mayor módulo, sin haber formado $\\mat{H}$. Cada paso costó un HVP.`} />
            </Callout>
          )}
          {curv < 0 && (
            <Callout tone="warn">
              <RichText text={tr("Curvatura negativa a lo largo de $\\vb{v}$: el modelo cuadrático es una parábola hacia abajo y un paso de Newton en esta dirección subiría. Newton-CG lo detecta con este mismo número.", "Negative curvature along $\\vb{v}$: the quadratic model is a downward parabola and a Newton step in this direction would go uphill. Newton-CG detects this using the same number.")} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.6rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <Caption text={tr("Curvas de nivel, $\\nabla f$ en $\\vb{p}$ y en $\\vb{p} + \\delta\\vb{v}$, y $\\delta\\,\\mat{H}\\vb{v}$", "Contours, $\\nabla f$ at $\\vb{p}$ and $\\vb{p} + \\delta\\vb{v}$, and $\\delta\\,\\mat{H}\\vb{v}$")} />
          <Plot x={S.x} y={S.y} height={ph} grid={false} ticks={!narrow} ariaLabel={tr("Curvas de nivel con el punto p, la dirección v, los gradientes y el HVP", "Contours with point p, direction v, gradients and HVP")}>
            <Contours f={(x, y) => fval(k, [x, y])} levels={S.levels} color="var(--ink-3)" width={0.9} />
            {showEig && (
              <>
                <InfiniteLine point={p} direction={E.v1} color="var(--ink-2)" width={1.25} dashed opacity={0.7} />
                <InfiniteLine point={p} direction={E.v2} color="var(--ink-3)" width={1.25} dashed opacity={0.6} />
              </>
            )}
            <Segment from={[p[0] - v[0] * 3, p[1] - v[1] * 3]} to={[p[0] + v[0] * 3, p[1] + v[1] * 3]} color={V_COL} width={1} opacity={0.25} />
            <Arrow from={p} to={tipG} color={G_COL} width={2.5} label="\nabla f(\vb{p})" labelOffset={[6, -12]} />
            <Arrow from={q} to={[q[0] + sigma * gq[0], q[1] + sigma * gq[1]]} color={G_COL} width={1.75} opacity={0.55} />
            <Arrow from={tipG} to={[tipG[0] + sigma * DELTA * Hv[0], tipG[1] + sigma * DELTA * Hv[1]]} color={HV_COL} width={2.5} label="\delta\mat{H}\vb{v}" labelOffset={[10, 4]} />
            <Arrow from={p} to={vTip} color={V_COL} width={2.75} />
            <PointMark at={q} color={G_COL} r={3.5} hollow />
            <Draggable value={p} onChange={(z) => setP([Math.min(S.x[1], Math.max(S.x[0], z[0])), Math.min(S.y[1], Math.max(S.y[0], z[1]))])} color="var(--ink)" r={7} label="\vb{p}" labelOffset={[-24, 10]} name={tr("punto p", "point p")} />
            <Draggable
              value={vTip}
              onChange={(z) => {
                setV(unit([z[0] - p[0], z[1] - p[1]]));
                setIters(0);
              }}
              color={V_COL}
              r={6}
              label="\vb{v}"
              labelOffset={[8, -10]}
              name={tr("punta de la dirección v", "tip of direction v")}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <Caption text={tr("Corte $\\varphi(t) = f(\\vb{p} + t\\vb{v})$ y su parábola local", "Slice $\\varphi(t) = f(\\vb{p} + t\\vb{v})$ and its local parabola")} />
          <Plot x={[-1, 1]} y={yr} equal={false} height={narrow ? 200 : ph} grid ticks ariaLabel={tr("Corte de f a lo largo de v y su aproximación cuadrática", "Slice of f along v and its quadratic approximation")}>
            <FunctionGraph f={phi} color="var(--ink-2)" width={2} />
            <FunctionGraph f={quad} color={HV_COL} width={2} dashed />
            <PointMark at={[0, f]} color="var(--ink)" r={4.5} />
            <PointMark at={[DELTA, phi(DELTA)]} color={G_COL} r={3.5} hollow />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr('dirección $\\vb{v}$ (unitaria)', 'direction $\\vb{v}$ (unit length)'), color: V_COL, kind: 'arrow' },
            { label: tr('$\\nabla f$ en $\\vb{p}$ (fuerte) y en $\\vb{p} + \\delta\\vb{v}$ (tenue)', '$\\nabla f$ at $\\vb{p}$ (strong) and $\\vb{p} + \\delta\\vb{v}$ (faint)'), color: G_COL, kind: 'arrow' },
            { label: tr('$\\delta\\,\\mat{H}\\vb{v}$ desde la punta de $\\nabla f(\\vb{p})$', '$\\delta\\,\\mat{H}\\vb{v}$ from the tip of $\\nabla f(\\vb{p})$'), color: HV_COL, kind: 'arrow' },
            { label: tr('corte $\\varphi(t)$', 'slice $\\varphi(t)$'), color: 'var(--ink-2)', kind: 'line' },
            { label: tr('parábola $\\varphi(0) + t\\,\\nabla f\\cdot\\vb{v} + \\tfrac12 t^2\\,\\vb{v}\\T\\mat{H}\\vb{v}$', 'parabola $\\varphi(0) + t\\,\\nabla f\\cdot\\vb{v} + \\tfrac12 t^2\\,\\vb{v}\\T\\mat{H}\\vb{v}$'), color: HV_COL, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}

function Caption({ text }: { text: string }) {
  return (
    <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
      <RichText text={text} />
    </div>
  );
}
