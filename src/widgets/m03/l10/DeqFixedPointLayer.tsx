import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Draggable, PointMark, Readout, Slider, Callout, Legend, RichText, LineChart, Player, useStepper, usePlot, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { W0, CVEC, scaleM, iterate, fixedPointNewton, jacZ, rho2, implicitGrad, unrolledGrad, layer, px, sci } from './lib';

/*
  Interactivo 4 de m03-l10: una capa que es un punto fijo.
  Pregunta: ¿cuándo se puede resolver z* = tanh(Wz* + x) iterando, y qué se gana derivando implícitamente en lugar
  de retropropagar a través de las iteraciones?
  W = s·W₀ con ‖W₀‖₂ = 1 (s es la norma espectral). Los iterados zₖ₊₁ = tanh(Wzₖ + x) desde z₀ = 0 se dibujan en el
  plano; x es arrastrable. La gráfica compara, en escala logarítmica, el error del forward ‖zₖ − z*‖ con el error
  relativo del gradiente dL/dx (L = cᵀz*) obtenido desenrollando K iteraciones, frente al gradiente implícito
  (I − Jᵀ)u = c. Con s < 1 todo converge a velocidad ρ(J); pasado el umbral en que ρ(J) = 1 la iteración deja de
  converger aunque el punto fijo siga existiendo (Newton lo encuentra) y el gradiente implícito siga definido.
*/

const KMAX = 40;
const FLOOR = 1e-13;

function Dots({ pts, upto }: { pts: Vec2[]; upto: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.slice(0, upto + 1).map((p, k) => (
        <circle key={k} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={k === upto ? 5.5 : 3.2} fill={ROLE.w} stroke="var(--viz-surface)" strokeWidth={1.3} opacity={k === upto ? 1 : Math.max(0.25, 1 - (upto - k) * 0.06)} />
      ))}
    </g>
  );
}

export default function DeqFixedPointLayer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [s, setS] = useState(0.9);
  const [x, setX] = useState<Vec2>([0.4, 0.25]);
  const [K, setK] = useState(10);
  const stepper = useStepper(KMAX + 1, { interval: 260, startAtEnd: true });
  const narrow = useNarrow();
  const k = stepper.step;

  const W = useMemo(() => scaleM(W0, s), [s]);
  const zs = useMemo(() => iterate(W, x, KMAX), [W, x]);
  const fp = useMemo(() => {
    const a = fixedPointNewton(W, x, zs[KMAX]);
    return a.ok ? a : fixedPointNewton(W, x, [0, 0]);
  }, [W, x, zs]);
  const zStar = fp.z;
  const J = jacZ(W, zStar, x);
  const rho = rho2(J);
  const gImp = implicitGrad(W, zStar, CVEC);

  const fwdErr: [number, number][] = [];
  for (let i = 0; i <= KMAX; i++) {
    const e = Math.hypot(zs[i][0] - zStar[0], zs[i][1] - zStar[1]);
    if (e < FLOOR) break;
    fwdErr.push([i, Number(e.toPrecision(4))]); // redondeo: servidor y navegador difieren en la última cifra
  }
  const bwd = useMemo(() => {
    const out: { K: number; g: Vec2 }[] = [];
    for (let kk = 1; kk <= KMAX; kk++) out.push({ K: kk, g: unrolledGrad(W, x, CVEC, kk) });
    return out;
  }, [W, x]);
  const gn = gImp ? Math.hypot(gImp[0], gImp[1]) : 1;
  const bwdErr: [number, number][] = [];
  if (gImp)
    for (const b of bwd) {
      const e = Math.hypot(b.g[0] - gImp[0], b.g[1] - gImp[1]) / gn;
      if (e < FLOOR) break;
      bwdErr.push([b.K, Number(Math.min(e, 1e3).toPrecision(4))]);
    }
  const gK = bwd[K - 1].g;
  const relK = gImp ? Math.hypot(gK[0] - gImp[0], gK[1] - gImp[1]) / gn : NaN;
  const fK = layer(W, zs[K], x);
  const resK = Math.hypot(zs[K][0] - fK[0], zs[K][1] - fK[1]);
  const stable = rho < 1;

  const d = 2;
  const status = !fp.ok
    ? { tone: 'warn' as const, text: (en ? 'Newton cannot find the fixed point from here.' : 'Newton no encuentra el punto fijo desde aquí.') }
    : !stable
      ? { tone: 'warn' as const, text: `$\\rho(\\mat{J}) = ${num(rho, 2)} > 1$: ${en ? 'the fixed point exists (Newton finds it) but is unstable and iteration does not converge to it. The implicit gradient remains defined because' : 'el punto fijo existe (Newton lo encuentra) pero es inestable y la iteración no converge a él. El gradiente implícito sigue definido porque'} $\\mat{I} - \\mat{J}$ ${en ? 'is invertible; unrolling has nothing to converge to.' : 'es invertible; desenrollar no tiene a qué converger.'}` }
      : s <= 1
        ? { tone: 'good' as const, text: `$\\|\\mat{W}\\|_2 \\le 1$ ${en ? 'and $\\tanh$ is 1-Lipschitz: the layer is a contraction and the fixed point is unique. Errors' : 'y $\\tanh$ es 1-Lipschitz: la capa es una contracción y el punto fijo es único. Errores'} $\\approx \\rho(\\mat{J})^k$ ${en ? 'with' : 'con'} $\\rho = ${num(rho, 2)}$.` }
        : { tone: 'info' as const, text: `$\\|\\mat{W}\\|_2 > 1$: ${en ? 'global contraction is no longer guaranteed, but' : 'ya no hay garantía de contracción global, pero'} $\\rho(\\mat{J}) = ${num(rho, 2)} < 1$ ${en ? 'at the fixed point and iteration converges locally, increasingly slowly.' : 'en el punto fijo y la iteración converge localmente, cada vez más despacio.'}` };

  const R = 1.08;
  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setS(0.9);
        setX([0.4, 0.25]);
        setK(10);
        stepper.setPlaying(false);
        stepper.setStep(KMAX);
      }}
      hint={en ? "Play the iteration, increase the norm of $\\mat{W}$ above 1.25 and move $K$: the unrolled gradient error decreases with $K$ while memory use grows." : "Reproduce la iteración, sube la norma de $\\mat{W}$ por encima de 1.25 y mueve $K$: el error del gradiente desenrollado baja con $K$ mientras su memoria crece."}
      controls={
        <>
          <Slider label={en ? "Spectral norm $s = \\|\\mat{W}\\|_2$" : "Norma espectral $s = \\|\\mat{W}\\|_2$"} value={s} min={0.1} max={2} step={0.01} onChange={setS} format={(v) => num(v, 2)} color={ROLE.e1} />
          <Slider label={en ? "Unrolled iterations $K$" : "Iteraciones desenrolladas $K$"} value={K} min={1} max={KMAX} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} color={ROLE.e2} />
          <Player locale={locale} stepper={stepper} label={(st) => `k = ${st}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\rho(\\mat{J})$ at $\\vb{z}^*$, with $\\mat{J} = \\operatorname{diag}(1 - \\vb{z}^{*2})\\mat{W}$" : "$\\rho(\\mat{J})$ en $\\vb{z}^*$, con $\\mat{J} = \\operatorname{diag}(1 - \\vb{z}^{*2})\\mat{W}$"} value={num(rho, 3)} emphasis />
          <Readout label={en ? "Residual $\\|\\vb{z}_K - f(\\vb{z}_K)\\|$" : "Residuo $\\|\\vb{z}_K - f(\\vb{z}_K)\\|$"} value={sci(resK, 1)} />
          <Readout label={en ? "Implicit $dL/d\\vb{x}$" : "$dL/d\\vb{x}$ implícito"} value={gImp ? `(${num(gImp[0], 4)}, ${num(gImp[1], 4)})` : (en ? 'undefined' : 'no definido')} />
          <Readout label={en ? `$dL/d\\vb{x}$ unrolling $K = ${K}$` : `$dL/d\\vb{x}$ desenrollando $K = ${K}$`} value={`(${num(gK[0], 4)}, ${num(gK[1], 4)})`} />
          <Readout label={en ? "Relative unrolling error" : "Error relativo del desenrollado"} value={sci(relK, 1)} emphasis />
          <Readout label={en ? "Numbers stored for backward: unrolled ($K d$) versus implicit ($d$)" : "Números guardados para el backward: desenrollado ($K d$) frente a implícito ($d$)"} value={`${K * d} ${en ? 'versus' : 'frente a'} ${d}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.85fr) minmax(0, 1.15fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Iterates $\\vb{z}_{k+1} = \\tanh(\\mat{W}\\vb{z}_k + \\vb{x})$" : "Iterados $\\vb{z}_{k+1} = \\tanh(\\mat{W}\\vb{z}_k + \\vb{x})$"} />
          </div>
          <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 300 : 330} grid="major" xStep={0.5} yStep={0.5} ticks={!narrow} ariaLabel={en ? "Fixed-point layer iterates" : "Iterados de la capa de punto fijo"}>
            <Curve points={zs.slice(0, k + 1)} color={ROLE.w} width={1.25} opacity={0.5} />
            <Dots pts={zs} upto={k} />
            {fp.ok && <PointMark at={zStar} color={stable ? 'var(--ink-2)' : ROLE.v} r={6} hollow label="\vb{z}^*" labelOffset={[9, -20]} />}
            <Draggable value={x} onChange={(p) => setX([Math.max(-1, Math.min(1, p[0])), Math.max(-1, Math.min(1, p[1]))])} snap={0.01} color={ROLE.u} r={6.5} label="\vb{x}" labelOffset={[10, 4]} name={en ? "input x" : "entrada x"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Errors on a logarithmic scale" : "Errores en escala logarítmica"} />
          </div>
          <LineChart
            height={narrow ? 230 : 320}
            marker={K}
            series={[
              { name: '‖z_k − z*‖ (forward)', points: fwdErr, color: ROLE.w },
              { name: en ? 'relative error of dL/dx unrolling K' : 'error relativo de dL/dx desenrollando K', points: bwdErr, color: ROLE.e2 },
            ]}
            x={{ label: en ? 'k or K' : 'k  o  K', domain: [0, KMAX] }}
            y={{ label: 'error', log: true, domain: [1e-12, 10] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'input $\\vb{x}$ (draggable)' : 'entrada $\\vb{x}$ (arrastrable)', color: ROLE.u, kind: 'dot' },
            { label: en ? 'iterates $\\vb{z}_k$' : 'iterados $\\vb{z}_k$', color: ROLE.w, kind: 'dot' },
            { label: en ? 'fixed point $\\vb{z}^*$ (red if unstable)' : 'punto fijo $\\vb{z}^*$ (rojo si es inestable)', color: 'var(--ink-2)', kind: 'dot' },
            { label: en ? 'unrolled gradient error' : 'error del gradiente desenrollado', color: ROLE.e2, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
