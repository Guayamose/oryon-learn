import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, ControlGroup, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend, rng } from '@/widgets/kit';
import { ewmMean, ewmWeights, rollingMean, std, num, r2, pathOf, niceTicks, useElementWidth, useNarrow } from './lib';

/*
  Interactivo 3 de m00-l10: ventana fija frente a memoria exponencial.
  Serie: ruido blanco (σ = 0.25) sobre un nivel con un salto en t = 60 y una rampa desde t = 110.
  El lector ajusta la ventana n de rolling y el span, el halflife o α de ewm, y compara retardo, suavidad y respuesta
  al salto. Debajo, sobre el mismo eje temporal, los pesos implícitos de cada estimador en el instante inspeccionado.
  Con span = n los dos tienen el mismo centro de masas y la misma varianza estacionaria: solo cambia la forma.
*/

type Param = 'span' | 'halflife' | 'alpha';
const N = 170;
const STEP_AT = 60;
const RAMP_AT = 110;
const SIGMA = 0.25;
const C_ROLL = 'var(--viz-2)';
const C_EWM = 'var(--viz-3)';
const C_DATA = 'var(--viz-1)';

const truth = (t: number) => (t < STEP_AT ? 0 : t < RAMP_AT ? 1 : 1 + (t - RAMP_AT) / 60);

function alphaOf(p: Param, v: number): number {
  if (p === 'span') return 2 / (v + 1);
  if (p === 'halflife') return 1 - Math.pow(0.5, 1 / v);
  return v;
}

export default function EwmVsRolling({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState(10);
  const [param, setParam] = useState<Param>('span');
  const [span, setSpan] = useState(10);
  const [half, setHalf] = useState(5);
  const [alpha, setAlpha] = useState(0.2);
  const [lock, setLock] = useState(true);
  const [t0, setT0] = useState(68);
  const [ref, W] = useElementWidth<HTMLDivElement>();
  const narrow = useNarrow();

  const x = useMemo(() => {
    const g = rng(11);
    return Array.from({ length: N }, (_, t) => truth(t) + g.normal(0, SIGMA));
  }, []);
  const a = lock ? 2 / (n + 1) : param === 'span' ? alphaOf('span', span) : param === 'halflife' ? alphaOf('halflife', half) : alpha;
  const roll = useMemo(() => rollingMean(x, n), [x, n]);
  const ew = useMemo(() => ewmMean(x, a), [x, a]);

  // medidas
  const comRoll = (n - 1) / 2;
  const comEwm = (1 - a) / a;
  const sdRoll = SIGMA / Math.sqrt(n);
  const sdEwm = SIGMA * Math.sqrt(a / (2 - a));
  // ruido puro largo (misma σ) para medir la desviación de cada estimador sin el sesgo de una muestra corta
  const noise = useMemo(() => {
    const g = rng(29);
    return Array.from({ length: 6000 }, () => g.normal(0, SIGMA));
  }, []);
  const sdMeasured = (y: number[]) => std(y.slice(200).filter(Number.isFinite));
  const sdRollMeas = useMemo(() => sdMeasured(rollingMean(noise, n)), [noise, n]);
  const sdEwmMeas = useMemo(() => sdMeasured(ewmMean(noise, a)), [noise, a]);
  const reach = (y: number[]) => {
    for (let t = STEP_AT; t < RAMP_AT; t++) if (Number.isFinite(y[t]) && y[t] >= 0.9) return t - STEP_AT + 1;
    return NaN;
  };
  const reachRollTh = Math.ceil(0.9 * n);
  const reachEwmTh = Math.ceil(Math.log(0.1) / Math.log(1 - a));

  /* ------------------------------ geometría ------------------------------ */
  const ML = narrow ? 30 : 38;
  const MR = 10;
  const pw = Math.max(220, W - ML - MR);
  const X = (t: number) => ML + (t / (N - 1)) * pw;
  const fs = narrow ? 10 : 11;
  const yT0 = 20;
  const hT = narrow ? 170 : 220;
  const yLo = -0.75;
  const yHi = 2.75;
  const Y = (v: number) => yT0 + hT - ((v - yLo) / (yHi - yLo)) * hT;
  const yW0 = yT0 + hT + 34;
  const hW = narrow ? 80 : 96;
  const wR = 1 / n;
  const wE = ewmWeights(a, t0 + 1);
  // centro de masas de los pesos dibujados (adjust=True, truncados en t = 0); lejos del arranque es (1 − α)/α
  const comEwmAt = wE.reduce((s, w, k) => s + k * w, 0);
  const wMax = Math.max(wR, wE[0]) * 1.1;
  const YW = (w: number) => yW0 + hW - (w / wMax) * hW;
  const H = yW0 + hW + 24;
  const bw = Math.max(1, (pw / N) * 0.42);

  const onPointer = (e: PointerEvent<SVGRectElement>) => {
    if (e.type === 'pointerdown') (e.target as Element).setPointerCapture?.(e.pointerId);
    else if (!(e.buttons & 1)) return;
    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const t = Math.round(((e.clientX - rect.left - ML) / pw) * (N - 1));
    setT0(Math.max(2, Math.min(N - 1, t)));
  };

  const ewmLabel = lock ? `span = ${n}` : param === 'span' ? `span = ${span}` : param === 'halflife' ? `halflife = ${half}` : `alpha = ${num(alpha, 2)}`;

  return (
    <Widget
      onReset={() => {
        setN(10);
        setParam('span');
        setSpan(10);
        setHalf(5);
        setAlpha(0.2);
        setLock(true);
        setT0(68);
      }}
      hint={en ? 'Adjust the window and EWMA memory. Click or drag on the chart to change the instant whose weights are shown below.' : 'Mueve la ventana y la memoria de la EWMA. Pulsa o arrastra sobre la gráfica para cambiar el instante cuyos pesos se dibujan debajo.'}
      controls={
        <>
          <ControlGroup title="rolling">
            <Slider label={en ? 'Window $n$' : 'Ventana $n$'} value={n} min={2} max={40} step={1} onChange={setN} color={C_ROLL} />
          </ControlGroup>
          <ControlGroup title="ewm">
            <Toggle label={en ? 'Same center of mass: span $= n$' : 'Mismo centro de masas: span $= n$'} checked={lock} onChange={setLock} color={C_EWM} />
            {!lock && (
              <>
                <Segmented
                  value={param}
                  onChange={setParam}
                  options={[
                    { value: 'span', label: 'span' },
                    { value: 'halflife', label: 'halflife' },
                    { value: 'alpha', label: '$\\alpha$' },
                  ]}
                />
                {param === 'span' && <Slider label="span" value={span} min={1} max={60} step={1} onChange={setSpan} color={C_EWM} />}
                {param === 'halflife' && <Slider label="halflife" value={half} min={0.5} max={30} step={0.5} onChange={setHalf} color={C_EWM} format={(v) => v.toFixed(1)} />}
                {param === 'alpha' && <Slider label="$\alpha$" value={alpha} min={0.02} max={1} step={0.01} onChange={setAlpha} color={C_EWM} />}
              </>
            )}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`EWMA $\alpha$` : String.raw`$\alpha$ de la EWMA`} value={num(a, 3)} color={C_EWM} />
          <Readout label={en ? 'Mean lag (center of mass), rolling · ewm' : 'Retardo medio (centro de masas), rolling · ewm'} value={`${num(comRoll, 1)} · ${num(comEwm, 1)}`} emphasis />
          <Readout label={en ? 'Theoretical noise standard deviation' : 'Desv. típica del ruido, teórica'} value={`${num(sdRoll, 3)} · ${num(sdEwm, 3)}`} />
          <Readout label={en ? 'Measured on 6000 pure-noise points' : 'Medida en 6000 datos de ruido puro'} value={`${num(sdRollMeas, 3)} · ${num(sdEwmMeas, 3)}`} />
          <Readout label={en ? 'Steps to 90% of jump, no noise' : 'Pasos hasta el 90 % del salto, sin ruido'} value={`${reachRollTh} · ${reachEwmTh}`} />
          <Readout label={en ? 'Steps to cross 0.9, with noise' : 'Pasos hasta cruzar 0.9, con ruido'} value={`${num(reach(roll), 0)} · ${num(reach(ew), 0)}`} />
          <Callout tone="info">
            <RichText
              text={
                Math.abs(comRoll - comEwm) < 0.05
                  ? (en ? 'Same mean lag and variance: the difference is the shape of the weights. The window forgets abruptly after $n$ steps; EWMA reacts sooner to the jump but retains a tail that never quite vanishes.' : 'Mismo retardo medio y misma varianza: la diferencia está en la forma de los pesos. La ventana olvida de golpe a los $n$ pasos; la EWMA reacciona antes al salto pero arrastra una cola que nunca se anula del todo.')
                  : comEwm > comRoll
                    ? (en ? 'EWMA remembers more than the window: smoother, but slower on the ramp.' : 'La EWMA recuerda más que la ventana: más suave, pero más lenta en la rampa.')
                    : (en ? 'EWMA remembers less than the window: it follows changes sooner but admits more noise.' : 'La EWMA recuerda menos que la ventana: sigue antes los cambios, pero deja pasar más ruido.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${r2(W)} ${r2(H)}`} width="100%" style={{ display: 'block', touchAction: 'pan-y' }} role="img" aria-label={en ? 'Noisy series, rolling and exponential means, and their weights' : 'Serie con ruido, media móvil y media exponencial, y sus pesos'}>
          <text x={ML} y={yT0 - 7} fontSize={fs + 0.5} fontWeight={600} fill="var(--ink-2)">
            {`rolling(${n}).mean() ${en ? 'versus' : 'frente a'} ewm(${ewmLabel}).mean()`}
          </text>
          {niceTicks(yLo, yHi, 4).map((v) => (
            <g key={v}>
              <line x1={ML} x2={ML + pw} y1={r2(Y(v))} y2={r2(Y(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={1} />
              <text x={ML - 5} y={r2(Y(v) + 3.5)} textAnchor="end" fontSize={fs - 0.5} fill="var(--viz-text)">
                {num(v, v % 1 === 0 ? 0 : 1)}
              </text>
            </g>
          ))}
          {x.map((v, t) => (
            <circle key={t} cx={r2(X(t))} cy={r2(Y(v))} r={narrow ? 1.6 : 2} fill={C_DATA} opacity={0.45} />
          ))}
          <path d={pathOf(x.map((_, t) => [X(t), Y(truth(t))]))} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="4 3" />
          <path d={pathOf(roll.map((v, t) => [X(t), Y(v)]))} fill="none" stroke={C_ROLL} strokeWidth={2.2} />
          <path d={pathOf(ew.map((v, t) => [X(t), Y(v)]))} fill="none" stroke={C_EWM} strokeWidth={2.2} />
          <line x1={r2(X(t0))} x2={r2(X(t0))} y1={yT0} y2={yW0 + hW} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="2 2" />
          {Number.isFinite(roll[t0]) && <circle cx={r2(X(t0))} cy={r2(Y(roll[t0]))} r={4} fill={C_ROLL} stroke="var(--viz-surface)" strokeWidth={1.2} />}
          <circle cx={r2(X(t0))} cy={r2(Y(ew[t0]))} r={4} fill={C_EWM} stroke="var(--viz-surface)" strokeWidth={1.2} />
          <text x={r2(X(STEP_AT) + 4)} y={r2(Y(2.5))} fontSize={fs - 0.5} fill="var(--ink-3)">
            {en ? 'jump' : 'salto'}
          </text>
          <text x={r2(X(RAMP_AT) + 4)} y={r2(Y(2.5))} fontSize={fs - 0.5} fill="var(--ink-3)">
            {en ? 'ramp' : 'rampa'}
          </text>

          {/* pesos en t0 */}
          <text x={ML} y={yW0 - 8} fontSize={fs + 0.5} fontWeight={600} fill="var(--ink-2)">
            {en ? `Weight of each observation at t = ${t0}` : `Pesos que recibe cada observación en t = ${t0}`}
          </text>
          <line x1={ML} x2={ML + pw} y1={yW0 + hW} y2={yW0 + hW} stroke="var(--viz-axis)" strokeWidth={1} />
          {wE.map((w, k) => {
            const t = t0 - k;
            if (w < wMax * 0.004) return null;
            return <rect key={`e${k}`} x={r2(X(t) + 0.5)} y={r2(YW(w))} width={r2(bw)} height={r2(yW0 + hW - YW(w))} fill={C_EWM} opacity={0.9} />;
          })}
          {Array.from({ length: n }, (_, k) => t0 - k)
            .filter((t) => t >= 0)
            .map((t) => (
              <rect key={`r${t}`} x={r2(X(t) - bw - 0.5)} y={r2(YW(wR))} width={r2(bw)} height={r2(yW0 + hW - YW(wR))} fill={C_ROLL} opacity={0.9} />
            ))}
          {/* centros de masas */}
          {/* el de la EWMA, relleno; el de la ventana, hueco y encima, para que se vean los dos cuando coinciden */}
          <path d={`M${r2(X(t0 - comEwmAt))} ${r2(yW0 + hW + 2)} l-4.5 8 h9 z`} fill={C_EWM} />
          <path d={`M${r2(X(t0 - comRoll))} ${r2(yW0 + hW + 0.5)} l-6.5 11 h13 z`} fill="none" stroke={C_ROLL} strokeWidth={1.8} strokeLinejoin="round" />
          <rect x={ML} y={yT0} width={pw} height={yW0 + hW - yT0} fill="transparent" style={{ cursor: 'ew-resize' }} onPointerDown={onPointer} onPointerMove={onPointer} />
        </svg>
        <div style={{ padding: '0.35rem 0.25rem 0' }}>
          <Legend
            items={[
              { label: en ? 'data' : 'datos', color: C_DATA, kind: 'dot' },
              { label: en ? 'true level' : 'nivel verdadero', color: 'var(--ink-2)', kind: 'dash' },
              { label: `rolling(${n})`, color: C_ROLL, kind: 'line' },
              { label: 'ewm', color: C_EWM, kind: 'line' },
              { label: en ? 'center of mass of weights' : 'centro de masas de los pesos', color: 'var(--ink-3)', kind: 'arrow' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
