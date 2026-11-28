import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  FunctionGraph,
  PointMark,
  Segment,
  Arrow,
  Slider,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { COL, FNS, FN_ORDER, proxPieces, sample, f, panelTitle, PlotText, type FnId } from './lib';

/*
  Interactivo 1 de m06-l11: el proximal como paso implícito.
  Pregunta: ¿qué punto elige prox_{λg}(v) y por qué el umbral suave y la proyección son casos particulares?
  Izquierda: g, la parábola (x - v)²/(2λ) y su suma; el proximal es el mínimo de la suma. Derecha: la curva
  v ↦ prox(v), que se va trazando al mover v (o con el botón de barrido) y que revela el umbral suave (|x|),
  la proyección (caja), la contracción (x²), etc. Las lecturas verifican la condición (v - x)/λ ∈ ∂g(x).
*/

const A = -3.4;
const B = 3.4;
const STEPS = 137; // v = A + 0.05 k

export default function ProxImplicitStep({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [id, setId] = useState<FnId>('abs');
  const [v, setV] = useState(1.4);
  const [lam, setLam] = useState(0.6);
  const stepper = useStepper(STEPS, { interval: 55 });
  const narrow = useNarrow();
  const fn = FNS[id];

  useEffect(() => {
    if (stepper.playing) setV(Math.round((A + 0.05 * stepper.step) * 100) / 100);
  }, [stepper.step, stepper.playing]);

  const p = fn.prox(v, lam);
  const gp = fn.g(p);
  const hp = gp + ((p - v) * (p - v)) / (2 * lam);
  const sg = (v - p) / lam;
  const sub = fn.sub(p);
  const inSub = sub ? sg >= sub[0] - 1e-9 && sg <= sub[1] + 1e-9 : null;
  const fmtSub = (s: [number, number]) => {
    const a = Number.isFinite(s[0]) ? f(s[0]) : '−∞';
    const b = Number.isFinite(s[1]) ? f(s[1]) : '∞';
    return s[0] === s[1] ? `{${a}}` : `[${a}, ${b}]`;
  };

  const q = (x: number) => ((x - v) * (x - v)) / (2 * lam);
  const h = (x: number) => fn.g(x) + q(x);

  const pieces = useMemo(() => proxPieces(fn, lam, A, B, 700), [fn, lam]);
  const traced = useMemo(() => proxPieces(fn, lam, A, v, Math.max(2, Math.round(((v - A) / (B - A)) * 700))), [fn, lam, v]);

  const gPieces: Vec2[][] = useMemo(() => {
    if (id === 'l0') return [sample(fn.g, A, -1e-6, 2), sample(fn.g, 1e-6, B, 2)];
    if (id === 'box') return [sample(() => 0, -1, 1, 2)];
    return [sample(fn.g, A, B, 500)];
  }, [id, fn]);
  const hPieces: Vec2[][] = useMemo(() => {
    if (id === 'l0') return [sample(h, A, -1e-6, 400), sample(h, 1e-6, B, 400)];
    if (id === 'box') return [sample(h, -1, 1, 300)];
    return [sample(h, A, B, 600)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, fn, v, lam]);

  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (id === 'abs') {
    note = Math.abs(v) <= lam
      ? { tone: 'good', text: `Dead zone: $|v| \\le \\lambda$, so the vertex of $|x|$ wins over the parabola and the proximal is **exactly 0**. No slope of the parabola at $x=0$ exceeds the slope $\\pm 1$ offered by the subdifferential.` }
      : { tone: 'info', text: `Outside the dead zone the minimum lies on the linear branch: $x = v - \\lambda\\,\\mathrm{sgn}(v)$. The proximal moves $v$ toward the origin by $\\lambda$.` };
  } else if (id === 'box') {
    note = Math.abs(v) <= 1
      ? { tone: 'info', text: 'With $v$ inside the box the parabola minimum is already feasible: $\\operatorname{prox}(v) = v$.' }
      : { tone: 'good', text: 'The indicator equals $+\\infty$ outside $[-1, 1]$, so only the parabola inside the box matters: the minimum falls on the nearest wall. The proximal is the **projection**, independent of $\\lambda$.' };
  } else if (id === 'square') {
    note = { tone: 'info', text: 'With smooth $g$ the implicit step can be solved directly: $x = v - 2\\lambda x$, that is, $x = v/(1 + 2\\lambda)$. It never zeros $v$ unless $v = 0$: smoothness does not create zeros.' };
  } else if (id === 'hinge') {
    note = v < 1 - lam
      ? { tone: 'info', text: 'To the left of $1 - \\lambda$ the slope of the hinge ($-1$) pushes the point right: $x = v + \\lambda$.' }
      : v <= 1
        ? { tone: 'good', text: 'On $[1 - \\lambda, 1]$ the proximal is **fixed at the corner** $x = 1$: the subdifferential $[-1, 0]$ absorbs the parabola slope.' }
        : { tone: 'info', text: 'To the right of $1$ the hinge is flat and exerts no pull: $\\operatorname{prox}(v) = v$.' };
  } else if (id === 'vee') {
    note = v < -2 * lam
      ? { tone: 'info', text: 'Left branch (slope $-2$): the point moves $2\\lambda$ toward the vertex.' }
      : v > lam
        ? { tone: 'info', text: 'Right branch (slope $1$): the point moves back $\\lambda$.' }
        : { tone: 'good', text: 'Asymmetric dead zone $[-2\\lambda, \\lambda]$: the proximal falls at the vertex. It is soft thresholding with a different threshold on each side.' };
  } else {
    note = { tone: 'warn', text: `$\\ind[x\\neq 0]$ is not convex: the proximal still exists but is **discontinuous** (hard threshold at $|v| = \\sqrt{2\\lambda} \\approx ${f(Math.sqrt(2 * lam))}$, where there are two minimizers) and there is no longer a subdifferential to verify. This is why the ISTA guarantees are lost.` };
  }
  } else {
  if (id === 'abs') {
    note = Math.abs(v) <= lam
      ? { tone: 'good', text: `Zona muerta: $|v| \\le \\lambda$, así que el vértice de $|x|$ gana a la parábola y el proximal es **exactamente 0**. Ninguna pendiente de la parábola en $x=0$ supera a la pendiente $\\pm 1$ que ofrece el subdiferencial.` }
      : { tone: 'info', text: `Fuera de la zona muerta el mínimo está en la rama lineal: $x = v - \\lambda\\,\\mathrm{sgn}(v)$. El proximal acerca $v$ al origen una distancia $\\lambda$.` };
  } else if (id === 'box') {
    note = Math.abs(v) <= 1
      ? { tone: 'info', text: 'Con $v$ dentro de la caja el mínimo de la parábola ya es factible: $\\operatorname{prox}(v) = v$.' }
      : { tone: 'good', text: 'La indicatriz vale $+\\infty$ fuera de $[-1, 1]$, así que solo cuenta la parábola dentro de la caja: el mínimo cae en la pared más cercana. El proximal es la **proyección**, y no depende de $\\lambda$.' };
  } else if (id === 'square') {
    note = { tone: 'info', text: 'Con $g$ suave el paso implícito se resuelve a mano: $x = v - 2\\lambda x$, es decir, $x = v/(1 + 2\\lambda)$. Nunca anula $v$ salvo que $v = 0$: la suavidad no crea ceros.' };
  } else if (id === 'hinge') {
    note = v < 1 - lam
      ? { tone: 'info', text: 'A la izquierda de $1 - \\lambda$ la pendiente de la bisagra ($-1$) empuja el punto hacia la derecha: $x = v + \\lambda$.' }
      : v <= 1
        ? { tone: 'good', text: 'En $[1 - \\lambda, 1]$ el proximal se queda **clavado en la esquina** $x = 1$: el subdiferencial $[-1, 0]$ absorbe la pendiente de la parábola.' }
        : { tone: 'info', text: 'A la derecha de $1$ la bisagra es plana y no tira de nadie: $\\operatorname{prox}(v) = v$.' };
  } else if (id === 'vee') {
    note = v < -2 * lam
      ? { tone: 'info', text: 'Rama izquierda (pendiente $-2$): el punto avanza $2\\lambda$ hacia el vértice.' }
      : v > lam
        ? { tone: 'info', text: 'Rama derecha (pendiente $1$): el punto retrocede $\\lambda$.' }
        : { tone: 'good', text: 'Zona muerta asimétrica $[-2\\lambda, \\lambda]$: el proximal cae en el vértice. Es un umbral suave con umbrales distintos a cada lado.' };
  } else {
    note = { tone: 'warn', text: `$\\ind[x\\neq 0]$ no es convexa: el proximal sigue existiendo pero es **discontinuo** (umbral duro en $|v| = \\sqrt{2\\lambda} \\approx ${f(Math.sqrt(2 * lam))}$, donde hay dos minimizadores) y ya no hay subdiferencial que verificar. Es el motivo por el que las garantías de ISTA se pierden.` };
  }
  }

  const hpShow = Math.min(hp, 4.3);
  const height = narrow ? 240 : 300;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setId('abs');
        setV(1.4);
        setLam(0.6);
        stepper.reset();
      }}
      hint={en ? "Move $v$ and $\\lambda$. The magenta point minimizes the sum of $g$ and the parabola. Change the function and press play to sweep $v$." : "Mueve $v$ y $\\lambda$. El punto magenta es el mínimo de la suma de $g$ y la parábola. Cambia de función y pulsa el botón de reproducir para barrer $v$."}
      controls={
        <>
          <Segmented<FnId> label={en ? "Function $g$" : "Función $g$"} value={id} onChange={setId} options={FN_ORDER.map((k) => ({ value: k, label: en && k === 'hinge' ? 'hinge' : en && k === 'vee' ? 'asymmetric V' : FNS[k].label }))} />
          <Slider label={en ? "Starting point $v$" : "Punto de partida $v$"} value={v} min={A} max={B} step={0.05} onChange={(x) => { stepper.setPlaying(false); setV(x); }} format={(x) => f(x)} color={COL.cursor} />
          <Slider label={en ? "Parameter $\\lambda$" : "Parámetro $\\lambda$"} value={lam} min={0.05} max={2} step={0.05} onChange={setLam} format={(x) => f(x)} color={COL.quad} />
          <Player locale={locale} stepper={stepper} label={() => `v = ${f(v)}`} />
        </>
      }
      readouts={
        <>
          <Readout label="$x = \operatorname{prox}_{\lambda g}(v)$" value={f(p, 3)} color={COL.res} emphasis />
          <Readout label={en ? "Amount removed: $v - x$" : "Lo que quita: $v - x$"} value={f(v - p, 3)} color={COL.shrink} />
          <Readout label="$(v - x)/\lambda$" value={f(sg, 3)} />
          <Readout label="$\partial g(x)$" value={sub ? fmtSub(sub) : (en ? 'undefined' : 'no definido')} />
          <Readout label="$(v - x)/\lambda \in \partial g(x)$" value={inSub === null ? (en ? 'n/a' : 'n/d') : inSub ? (en ? 'yes' : 'sí') : 'no'} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "The implicit step: $\\min_x\\; g(x) + \\frac{1}{2\\lambda}(x - v)^2$" : "El paso implícito: $\\min_x\\; g(x) + \\frac{1}{2\\lambda}(x - v)^2$"} /></div>
          <Plot x={[A, B]} y={[-0.55, 4.4]} equal={false} height={height} grid="major" ariaLabel={en ? "Function g, penalty parabola and their sum" : "Función g, parábola de penalización y su suma"}>
            {id === 'box' && (
              <>
                <Segment from={[-1, -0.55]} to={[-1, 4.4]} color={COL.g} width={2} dashed />
                <Segment from={[1, -0.55]} to={[1, 4.4]} color={COL.g} width={2} dashed />
              </>
            )}
            <FunctionGraph f={q} color={COL.quad} width={1.75} dashed samples={500} />
            {hPieces.map((pts, i) => (
              <Curve key={`h${i}`} points={pts} color={COL.res} width={3} />
            ))}
            {gPieces.map((pts, i) => (
              <Curve key={`g${i}`} points={pts} color={COL.g} width={id === 'box' ? 4 : 2.5} />
            ))}
            {id === 'l0' && (
              <>
                <PointMark at={[0, 0]} color={COL.g} r={4.5} />
                <PointMark at={[0, 1]} color={COL.g} r={4.5} hollow />
              </>
            )}
            <Segment from={[p, -0.55]} to={[p, hpShow]} color={COL.res} width={1.25} dashed opacity={0.8} />
            <PointMark at={[v, 0]} color={COL.cursor} r={5} />
            <PlotText at={[v, 0]} offset={[0, -14]} color={COL.cursor}>v</PlotText>
            {Math.abs(v - p) > 0.04 && <Arrow from={[v, -0.3]} to={[p, -0.3]} color={COL.shrink} width={2.5} headSize={8} />}
            <PointMark at={[p, hpShow]} color={COL.res} r={6.5} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "The curve $v \\mapsto \\operatorname{prox}_{\\lambda g}(v)$" : "La curva $v \\mapsto \\operatorname{prox}_{\\lambda g}(v)$"} /></div>
          <Plot x={[A, B]} y={[A, B]} height={height} grid="major" ariaLabel={en ? "Proximal curve as a function of v" : "Curva del proximal en función de v"}>
            <Segment from={[A, A]} to={[B, B]} color="var(--ink-3)" width={1.25} dashed opacity={0.7} />
            {pieces.map((pts, i) => (
              <Curve key={`f${i}`} points={pts} color={COL.res} width={1.5} opacity={0.3} dashed />
            ))}
            {traced.map((pts, i) => (
              <Curve key={`t${i}`} points={pts} color={COL.res} width={3} />
            ))}
            <Segment from={[v, v]} to={[v, p]} color={COL.shrink} width={2.5} />
            <PointMark at={[v, v]} color={COL.cursor} r={4.5} />
            <PointMark at={[v, p]} color={COL.res} r={6} />
          </Plot>
        </div>
      </div>
      <Legend
        items={[
          { label: '$g$', color: COL.g },
          { label: '$\\frac{1}{2\\lambda}(x - v)^2$', color: COL.quad, kind: 'dash' },
          { label: en ? 'sum and its minimum' : 'suma y su mínimo', color: COL.res },
          { label: en ? 'amount removed by the proximal' : 'lo que quita el proximal', color: COL.shrink },
        ]}
      />
    </Widget>
  );
}
