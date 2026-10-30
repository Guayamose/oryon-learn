import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Segment,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { COL, FNS, moreau, moreauGrad, sample, f, panelTitle, PlotText, type FnId } from './lib';

/*
  Interactivo 2 de m06-l11: la envolvente de Moreau.
  Pregunta: ¿qué hace λ con una función con esquinas y por qué no se mueve su mínimo?
  Izquierda: g y M_{λg}; en el punto elegido x aparece la parábola de curvatura 1/λ con vértice sobre el gráfico de g
  que toca a la envolvente desde arriba (la demostración de la cota de suavidad). El conjunto de minimizadores
  (violeta) es el mismo para las dos. Derecha: el gradiente de la envolvente (x - prox(x))/λ frente a una derivada
  numérica, y la recta de pendiente 1/λ que ninguna parte de la curva supera (suavidad).
*/

const A = -3.4;
const B = 3.4;
const OPTS: FnId[] = ['abs', 'box', 'hinge', 'vee'];

export default function MoreauEnvelope() {
  const [id, setId] = useState<FnId>('abs');
  const [lam, setLam] = useState(0.8);
  const [x, setX] = useState(1.6);
  const [showPar, setShowPar] = useState(true);
  const narrow = useNarrow();
  const fn = FNS[id];

  const p = fn.prox(x, lam);
  const gp = fn.g(p);
  const Mx = moreau(fn, x, lam);
  const grad = moreauGrad(fn, x, lam);
  const h = 1e-4;
  const num = (moreau(fn, x + h, lam) - moreau(fn, x - h, lam)) / (2 * h);

  const gPieces: Vec2[][] = useMemo(() => (id === 'box' ? [sample(() => 0, -1, 1, 2)] : [sample(fn.g, A, B, 500)]), [id, fn]);
  const env = useMemo(() => sample((t) => moreau(fn, t, lam), A, B, 700), [fn, lam]);
  const grd = useMemo(() => sample((t) => moreauGrad(fn, t, lam), A, B, 700), [fn, lam]);
  const par = (w: number) => gp + ((w - p) * (w - p)) / (2 * lam);

  // error máximo de la fórmula frente a la derivada numérica y pendiente máxima observada
  const stats = useMemo(() => {
    let err = 0;
    let slope = 0;
    const n = 340;
    let prev = moreauGrad(fn, A, lam);
    for (let i = 0; i <= n; i++) {
      const t = A + ((B - A) * i) / n;
      const d = (moreau(fn, t + h, lam) - moreau(fn, t - h, lam)) / (2 * h);
      err = Math.max(err, Math.abs(d - moreauGrad(fn, t, lam)));
      if (i > 0) {
        const cur = moreauGrad(fn, t, lam);
        slope = Math.max(slope, Math.abs(cur - prev) / ((B - A) / n));
        prev = cur;
      }
    }
    return { err, slope };
  }, [fn, lam]);

  const dots: Vec2[] = useMemo(() => Array.from({ length: 29 }, (_, i) => A + 0.1 + (i * (B - A - 0.2)) / 28).map((t) => [t, (moreau(fn, t + h, lam) - moreau(fn, t - h, lam)) / (2 * h)] as Vec2), [fn, lam]);

  // el gradiente de la envolvente de la caja, (x - clip(x))/λ, llega a 2.4/λ en el borde: se amplía el eje (con tope)
  const gMax = id === 'vee' ? 2.4 : id === 'box' ? Math.max(1.4, Math.min(4, 2.4 / lam)) : 1.4;
  const yMax = 4.3;
  const height = narrow ? 240 : 300;
  const arg = fn.argmin;

  const note =
    id === 'box'
      ? 'La envolvente de una indicatriz es $\\tfrac{1}{2\\lambda}\\operatorname{dist}(x, C)^2$: cero dentro de la caja y parábola fuera. El conjunto de minimizadores de $g$ y de $M_{\\lambda g}$ es la caja entera.'
      : id === 'abs'
        ? `La envolvente de $|x|$ es la **función de Huber**: parábola $x^2/(2\\lambda)$ para $|x| \\le \\lambda$ y recta $|x| - \\lambda/2$ fuera. Con $\\lambda = ${f(lam)}$ el valle se redondea en $[-${f(lam)}, ${f(lam)}]$ y sigue estando en $0$.`
        : id === 'hinge'
          ? 'La envolvente de la bisagra es la **bisagra suavizada** (cuadrática en $[1-\\lambda, 1]$). Los minimizadores siguen siendo $[1, \\infty)$ y el mínimo, $0$.'
          : 'La V asimétrica se redondea con pendientes $-2$ y $1$ en los flancos y una parábola en el vértice; el mínimo sigue en $0$.';

  return (
    <Widget
      onReset={() => {
        setId('abs');
        setLam(0.8);
        setX(1.6);
        setShowPar(true);
      }}
      hint="Sube $\lambda$ y mira cómo se redondean las esquinas sin que el mínimo se mueva. Con la parábola de contacto activada, arrastra $x$: siempre queda por encima de la envolvente y la toca en $x$."
      controls={
        <>
          <Segmented<FnId> label="Función $g$" value={id} onChange={setId} options={OPTS.map((k) => ({ value: k, label: FNS[k].label }))} />
          <Slider label="Suavizado $\lambda$" value={lam} min={0.05} max={2} step={0.05} onChange={setLam} format={(v) => f(v)} color={COL.res} />
          <Slider label="Punto $x$" value={x} min={A} max={B} step={0.05} onChange={setX} format={(v) => f(v)} color={COL.cursor} />
          <Toggle label="Parábola de contacto" checked={showPar} onChange={setShowPar} color={COL.quad} />
        </>
      }
      readouts={
        <>
          <Readout label="$M_{\lambda g}(x)$" value={f(Mx, 3)} color={COL.res} emphasis />
          <Readout label="$\nabla M_{\lambda g}(x) = (x - \operatorname{prox}(x))/\lambda$" value={f(grad, 3)} />
          <Readout label="Derivada numérica de $M$" value={f(num, 3)} />
          <Readout label="Error máximo de la fórmula (rejilla)" value={stats.err < 1e-6 ? '< 1e-6' : stats.err.toExponential(1)} />
          <Readout label="Pendiente máxima de $\nabla M$" value={f(stats.slope, 2)} />
          <Readout label="Cota $1/\lambda$" value={f(1 / lam, 2)} />
          <Callout tone="info">
            <RichText text={note} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text="$g$ y su envolvente $M_{\lambda g}$" /></div>
          <Plot x={[A, B]} y={[-0.55, yMax]} equal={false} height={height} grid="major" ariaLabel="Función g y su envolvente de Moreau">
            {id === 'box' && (
              <>
                <Segment from={[-1, -0.55]} to={[-1, yMax]} color={COL.g} width={1.5} dashed opacity={0.6} />
                <Segment from={[1, -0.55]} to={[1, yMax]} color={COL.g} width={1.5} dashed opacity={0.6} />
              </>
            )}
            {arg[0] === arg[1] ? (
              <PointMark at={[arg[0], 0]} color={COL.cursor} r={5} />
            ) : (
              <Segment from={[Math.max(A, arg[0]), 0]} to={[Math.min(B, arg[1]), 0]} color={COL.cursor} width={6} opacity={0.55} />
            )}
            {showPar && <Curve points={sample(par, A, B, 300)} color={COL.quad} width={1.75} dashed />}
            {gPieces.map((pts, i) => (
              <Curve key={i} points={pts} color={COL.g} width={id === 'box' ? 4 : 2.25} />
            ))}
            <Curve points={env} color={COL.res} width={3.25} />
            {showPar && <PointMark at={[p, gp]} color={COL.quad} r={5} />}
            <Segment from={[x, -0.55]} to={[x, Math.min(Mx, yMax)]} color={COL.cursor} width={1.25} dashed opacity={0.8} />
            <PointMark at={[x, Math.min(Mx, yMax)]} color={COL.res} r={6.5} />
            <PlotText at={[(arg[0] + arg[1]) / 2, -0.4]} color={COL.cursor}>minimizadores</PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text="Su gradiente, $1/\lambda$-Lipschitz" /></div>
          <Plot x={[A, B]} y={[-gMax - 0.25, gMax + 0.25]} equal={false} height={height} grid="major" ariaLabel="Gradiente de la envolvente de Moreau">
            <Segment from={[A, grad - (x - A) / lam]} to={[B, grad + (B - x) / lam]} color={COL.quad} width={1.5} dashed opacity={0.85} />
            <Curve points={grd} color={COL.res} width={3} />
            {dots.map((d, i) => (
              <PointMark key={i} at={d} color="var(--ink)" r={2.6} hollow />
            ))}
            <PointMark at={[x, grad]} color={COL.cursor} r={6} />
          </Plot>
        </div>
      </div>
      <Legend
        items={[
          { label: '$g$', color: COL.g },
          { label: '$M_{\\lambda g}$', color: COL.res },
          { label: 'parábola de contacto (curvatura $1/\\lambda$) y recta de pendiente $1/\\lambda$', color: COL.quad, kind: 'dash' },
          { label: 'minimizadores de $g$ y de $M_{\\lambda g}$', color: COL.cursor, kind: 'area' },
          { label: 'derivada numérica', color: 'var(--ink)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
