import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Callout, Legend, RichText, Player, useStepper, useWidth, r2 } from '@/widgets/kit';
import { makePredicate, binaryOnAnswer, exponentialOnAnswer } from './lib';

/*
  Interactivo 4 de m08-l02: búsqueda sobre la respuesta, binaria frente a exponencial.
  Pregunta: si solo puedes evaluar un predicado P(i) que pasa de falso a cierto, ¿cuántas evaluaciones necesitas y
  qué pasa si P no es monótono?
  Cada fila es una evaluación: la banda es el intervalo en el que aún puede estar la transición y el marcador es
  el punto evaluado. La binaria parte el intervalo por la mitad (log₂ N evaluaciones, sepas o no dónde está la
  respuesta); la exponencial duplica el paso hasta pasarse y después bisecta, y cuesta unas 2 log₂ p, con N ilimitado.
*/

const N = 128;
const VALLEY: [number, number] = [48, 80];
const C_F = 'var(--viz-1)';
const C_T = 'var(--viz-2)';
const C_BAD = 'var(--viz-8)';
const ROWS = 15;
const ROW_H = 17;

type Strategy = 'binary' | 'exp';

export default function AnswerSearch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState(23);
  const [strategy, setStrategy] = useState<Strategy>('exp');
  const [hole, setHole] = useState(false);
  const [boxRef, w] = useWidth<HTMLDivElement>(640, 280);
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState(false);

  const valley = hole ? VALLEY : null;
  const P = useMemo(() => makePredicate(p, N, valley), [p, valley]);
  const run = useMemo(() => (strategy === 'binary' ? binaryOnAnswer(P, N) : exponentialOnAnswer(P, N)), [strategy, P]);
  const first = useMemo(() => {
    for (let i = 0; i < N; i++) if (P(i)) return i;
    return N;
  }, [P]);

  const stepper = useStepper(run.probes.length + 1, { interval: 520, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  const key = `${p}|${strategy}|${hole}`;
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setStep(0);
    setPlaying(true);
  }, [key, setStep, setPlaying]);

  const shown = Math.min(stepper.step, run.probes.length);
  const finished = shown >= run.probes.length;
  const correct = run.result === first;
  const k = run.probes.length;

  const pad = 6;
  const cw = (w - 2 * pad) / N;
  const xOf = (i: number) => r2(pad + i * cw);
  const xc = (i: number) => r2(pad + (i + 0.5) * cw);
  const top = 20;
  const stripH = 16;
  const rowsTop = top + stripH + 12;
  const H = rowsTop + ROWS * ROW_H + 8;

  const setFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * w;
    const i = Math.round((px - pad) / cw - 0.5);
    setP(Math.max(1, Math.min(N - 1, i)));
  };

  const log2 = Math.log2;
  const gallopBound = (q: number) => (q <= 0 ? 1 : 2 * Math.floor(log2(q)) + 3);
  const BIG = 2 ** 30;

  const reset = () => {
    setP(23);
    setStrategy('exp');
    setHole(false);
  };

  return (
    <Widget
      layout="bottom"
      ariaLabel={en ? "Binary and exponential search on a predicate" : "Búsqueda binaria y exponencial sobre un predicado"}
      hint={en ? "Drag along the strip to move the transition, or use the slider. Change strategy and enable the gap to break monotonicity." : "Arrastra sobre la tira para mover la transición, o usa el deslizador. Cambia de estrategia y activa el hueco para romper la monotonía."}
      onReset={reset}
      controls={
        <>
          <Slider label={en ? "First index where $P$ is true" : "Primer índice donde $P$ es cierto"} value={p} min={1} max={N - 1} step={1} onChange={setP} format={(q) => String(q)} />
          <Segmented
            label={en ? "Strategy" : "Estrategia"}
            value={strategy}
            onChange={(q) => setStrategy(q as Strategy)}
            options={[
              { value: 'binary', label: en ? 'Binary on [0, N)' : 'Binaria en [0, N)' },
              { value: 'exp', label: en ? 'Exponential (galloping)' : 'Exponencial (galope)' },
            ]}
          />
          <Toggle label={en ? `Non-monotone predicate (gap in [${VALLEY[0]}, ${VALLEY[1]}))` : `Predicado no monótono (hueco en [${VALLEY[0]}, ${VALLEY[1]}))`} checked={hole} onChange={setHole} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Evaluations" : "Evaluaciones"} value={`${shown} ${en ? 'of' : 'de'} ${k}`} emphasis />
          <Readout label={en ? "Returns" : "Devuelve"} value={finished ? String(run.result) : '…'} color={finished ? (correct ? 'var(--viz-3)' : C_BAD) : undefined} />
          <Readout label={en ? "First true" : "Primer cierto"} value={String(first)} />
          <Readout label={en ? "Binary bound $\\lfloor \\log_2 N \\rfloor + 1$" : "Cota binaria $\\lfloor \\log_2 N \\rfloor + 1$"} value={String(Math.floor(log2(N)) + 1)} />
          <Readout label={en ? "With $N = 2^{30}$ and $p=23$: binary" : "Con $N = 2^{30}$ y $p=23$: binaria"} value={`${30} ${en ? 'evaluations' : 'evaluaciones'}`} />
          <Readout label={en ? "With $N = 2^{30}$: galloping" : "Con $N = 2^{30}$: galope"} value={`${gallopBound(first)} (2⌊log₂ ${Math.max(first, 1)}⌋ + 3)`} />
        </>
      }
    >
      <div ref={boxRef} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${H}`}
          width="100%"
          height={H}
          style={{ display: 'block', touchAction: drag ? 'none' : 'pan-y', userSelect: 'none', cursor: 'ew-resize' }}
          onPointerDown={(e) => {
            svgRef.current?.setPointerCapture(e.pointerId);
            setDrag(true);
            setFromPointer(e);
          }}
          onPointerMove={(e) => drag && setFromPointer(e)}
          onPointerUp={() => setDrag(false)}
          onPointerCancel={() => setDrag(false)}
          role="img"
          aria-label={en ? `Predicate over ${N} candidates with first true at ${first}` : `Predicado sobre ${N} candidatos con el primer cierto en ${first}`}
        >
          <text x={pad} y={12} fontSize={10.5} fill="var(--ink-3)">
            {en ? 'candidates 0 to' : 'candidatos 0 a'} {N - 1}: {en ? 'blue = false, orange = true' : 'azul = falso, naranja = cierto'}
          </text>
          {Array.from({ length: N }, (_, i) => (
            <rect key={i} x={xOf(i)} y={top} width={r2(cw + 0.3)} height={stripH} fill={P(i) ? C_T : C_F} opacity={P(i) ? 0.85 : 0.5} />
          ))}
          {hole && <rect x={xOf(VALLEY[0])} y={top - 2} width={r2((VALLEY[1] - VALLEY[0]) * cw)} height={stripH + 4} fill="none" stroke={C_BAD} strokeWidth={1.6} strokeDasharray="4 2" rx={2} />}
          <polygon points={`${xc(first) - 5},${top + stripH + 9} ${xc(first) + 5},${top + stripH + 9} ${xc(first)},${top + stripH + 1}`} fill="var(--ink)" />

          {/* línea de la transición verdadera */}
          <line x1={xc(first)} x2={xc(first)} y1={rowsTop - 2} y2={rowsTop + ROWS * ROW_H} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />

          {run.probes.map((pr, r) => {
            const y = rowsTop + r * ROW_H + ROW_H / 2;
            const vis = r < shown;
            const bandL = xOf(pr.lo);
            const bandR = xOf(Math.min(N, pr.hi + 1));
            const right = xc(pr.at) > w * 0.8;
            return (
              <g key={r} opacity={vis ? 1 : 0} style={{ transition: 'opacity 150ms' }}>
                <rect x={bandL} y={y - 6} width={Math.max(2, r2(bandR - bandL))} height={12} rx={3} fill="var(--accent-softer)" stroke="var(--line)" strokeWidth={0.8} />
                {pr.phase === 'gallop' ? (
                  <rect x={xc(pr.at) - 5} y={y - 5} width={10} height={10} rx={2} fill={pr.value ? C_T : C_F} stroke="var(--surface)" strokeWidth={1.2} />
                ) : (
                  <circle cx={xc(pr.at)} cy={y} r={5.3} fill={pr.value ? C_T : C_F} stroke="var(--surface)" strokeWidth={1.2} />
                )}
                <text x={right ? xc(pr.at) - 9 : xc(pr.at) + 9} y={y + 3.4} textAnchor={right ? 'end' : 'start'} fontSize={10} fontFamily="var(--font-mono)" fill="var(--ink-2)">
                  {r + 1}: P({pr.at}) = {pr.value ? (en ? 'T' : 'V') : 'F'}
                </text>
              </g>
            );
          })}
          {finished && run.result < N && (
            <g>
              <line x1={xc(run.result)} x2={xc(run.result)} y1={rowsTop - 2} y2={rowsTop + Math.max(1, k) * ROW_H + 2} stroke={correct ? 'var(--viz-3)' : C_BAD} strokeWidth={1.6} opacity={0.6} />
              <text x={xc(run.result)} y={rowsTop + Math.max(1, k) * ROW_H + 14} textAnchor={xc(run.result) > w * 0.85 ? 'end' : 'middle'} fontSize={10.5} fontWeight={700} fill={correct ? 'var(--success-ink)' : 'var(--danger-ink)'}>
                {en ? 'returns' : 'devuelve'} {run.result}
              </text>
            </g>
          )}
        </svg>
        <Player stepper={stepper} label={(q) => `${q} / ${run.probes.length}`} />
        <div style={{ marginTop: '0.5rem' }}>
          <Callout tone={finished && !correct ? 'warn' : 'info'}>
            <RichText
              text={
                finished && !correct
                  ? (en ? `With a non-monotone predicate, the search returns **a** transition: ${run.result}, not the first (${first}). There is no guarantee which one. Try the other strategy or move the transition.` : `Con un predicado no monótono, la búsqueda devuelve **una** transición: ${run.result}, no la primera (${first}). Ninguna garantía sobre cuál. Prueba la otra estrategia o mueve la transición.`)
                  : strategy === 'binary'
                    ? (en ? `Each evaluation halves the interval (the band): ${k} evaluations here, and with ${N} candidates always 7 or 8 regardless of the answer. It requires knowing the limit $N$.` : `Cada evaluación parte el intervalo (la banda) por la mitad: ${k} evaluaciones aquí, y con ${N} candidatos siempre 7 u 8, sea cual sea la respuesta. Necesita conocer el tope $N$.`)
                    : (en ? `Galloping doubles the step (squares) until $P$ is true, then bisects the last interval (circles): ${k} evaluations for an answer at ${first}, without knowing $N$.` : `El galope duplica el paso (cuadrados) hasta que $P$ es cierta y después bisecta en el último tramo (círculos): ${k} evaluaciones para una respuesta en ${first}, sin conocer $N$.`)
              }
            />
          </Callout>
        </div>
        <Legend
          items={[
            { label: en ? '$P$ false' : '$P$ falsa', color: C_F, kind: 'dot' },
            { label: en ? '$P$ true' : '$P$ cierta', color: C_T, kind: 'dot' },
            { label: en ? 'interval still containing the transition' : 'intervalo que aún contiene la transición', color: 'var(--accent-softer)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
