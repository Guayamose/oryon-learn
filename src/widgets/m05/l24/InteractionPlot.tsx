import { useRef, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, invScaleOf, linearTicks, fPower, f2, pctf, COL, type Tick } from './lib';

/*
  Interactivo 2 de m05-l24: gráfico de interacción en un diseño 2 × 2.
  Pregunta: ¿cuándo describe un efecto principal lo que ocurre de verdad, y cuándo es un promedio engañoso?
  Factor A: planificador (viejo, nuevo). Factor B: tipo de carga (CPU, E/S). Respuesta: latencia p95 en ms (menos es mejor).
  Se arrastran las cuatro medias de celda. Con codificación ±1 (A2 y B2 = +1):
    A = ½[(m21 − m11) + (m22 − m12)],  B = ½[(m12 − m11) + (m22 − m21)],  AB = ½[(m22 − m12) − (m21 − m11)].
  En el diseño equilibrado con n por celda, SS_efecto = n·efecto², así que F = n·efecto²/σ² en esperanza (no centralidad
  λ = n·efecto²/σ²) y la potencia del test F(1, 4(n−1)) al 5 % se calcula con la F no central.
*/

type Cells = [number, number, number, number]; // m11, m21, m12, m22 (primer índice: A; segundo: B)
const PRESETS: Record<string, { label: string; m: Cells }> = {
  cruce: { label: 'Cruce: A se anula', m: [120, 100, 80, 100] },
  aditivo: { label: 'Aditivo', m: [100, 90, 80, 70] },
  cuant: { label: 'Mismo signo, distinta magnitud', m: [110, 90, 100, 70] },
  celda: { label: 'Una sola celda', m: [100, 100, 100, 70] },
  nulo: { label: 'Sin efectos', m: [100, 100, 100, 100] },
};
const YR: [number, number] = [50, 150];
const DEFAULTS = { m: PRESETS.cruce.m, sigma: 10, n: 10 };
const NAMES = ['viejo', 'nuevo'];
const BN = ['CPU', 'E/S'];

export default function InteractionPlot({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names = en ? ['old', 'new'] : NAMES;
  const loads = en ? ['CPU', 'I/O'] : BN;
  const narrow = useNarrow();
  const [m, setM] = useState<Cells>(DEFAULTS.m);
  const [sigma, setSigma] = useState(DEFAULTS.sigma);
  const [n, setN] = useState(DEFAULTS.n);
  const [read, setRead] = useState<'A' | 'B'>('A');
  const drag = useRef<number | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(560, 260);

  const [m11, m21, m12, m22] = m;
  const A = 0.5 * (m21 - m11 + (m22 - m12));
  const B = 0.5 * (m12 - m11 + (m22 - m21));
  const AB = 0.5 * (m22 - m12 - (m21 - m11));
  const df2 = 4 * (n - 1);
  const lam = (e: number) => (n * e * e) / (sigma * sigma);
  const pw = (e: number) => fPower(lam(e), 1, df2);

  /* efectos simples de la factor que se lee */
  const simple = read === 'A' ? [m21 - m11, m22 - m12] : [m12 - m11, m22 - m21];
  const marginal = read === 'A' ? A : B;
  const inter = AB;
  const sgn = (v: number) => (Math.abs(v) < 1.5 ? 0 : Math.sign(v));
  const opposite = sgn(simple[0]) * sgn(simple[1]) < 0;
  const onlyOne = sgn(simple[0]) * sgn(simple[1]) === 0 && sgn(simple[0]) + sgn(simple[1]) !== 0;
  const biggest = Math.max(Math.abs(simple[0]), Math.abs(simple[1]), 1e-9);
  const verdict = en
    ? Math.abs(inter) < 0.12 * Math.max(biggest, Math.abs(marginal)) + 1
      ? { tone: 'good' as const, text: `**Additive.** Simple effects of ${read} are nearly equal (${f2(simple[0], 1)} and ${f2(simple[1], 1)}), and the main effect (${f2(marginal, 1)}) summarizes them: lines are parallel.` }
      : opposite
        ? { tone: 'warn' as const, text: `**Qualitative interaction.** The effect of ${read} changes sign across levels (${f2(simple[0], 1)} and ${f2(simple[1], 1)}). Its main effect, ${f2(marginal, 1)}, averages effects that cancel; do not interpret it alone.` }
        : onlyOne
          ? { tone: 'warn' as const, text: `**Effect at one level.** ${read} has little effect at one level and much more at the other (${f2(simple[0], 1)} and ${f2(simple[1], 1)}). The main effect (${f2(marginal, 1)}) is half the effect where it exists, and interaction has the same magnitude.` }
          : { tone: 'warn' as const, text: `**Quantitative interaction.** The effect of ${read} has the same sign but different magnitude (${f2(simple[0], 1)} and ${f2(simple[1], 1)}). The main effect (${f2(marginal, 1)}) is true *on average* but not at either level.` }
    :
    Math.abs(inter) < 0.12 * Math.max(biggest, Math.abs(marginal)) + 1
      ? { tone: 'good' as const, text: `**Aditivo.** Los efectos simples de ${read} son casi iguales (${f2(simple[0], 1)} y ${f2(simple[1], 1)}) y el efecto principal (${f2(marginal, 1)}) los resume bien: las líneas son paralelas.` }
      : opposite
        ? { tone: 'warn' as const, text: `**Interacción cualitativa.** El efecto de ${read} cambia de signo según el nivel del otro factor (${f2(simple[0], 1)} y ${f2(simple[1], 1)}). El efecto principal, ${f2(marginal, 1)}, es un promedio que no describe a nadie: no lo interpretes solo.` }
        : onlyOne
          ? { tone: 'warn' as const, text: `**El efecto vive en un solo nivel.** ${read} apenas hace nada en un nivel del otro factor y mucho en el otro (${f2(simple[0], 1)} y ${f2(simple[1], 1)}). El efecto principal (${f2(marginal, 1)}) es la mitad del efecto real donde lo hay, y la interacción tiene el mismo tamaño que el efecto principal.` }
          : { tone: 'warn' as const, text: `**Interacción cuantitativa.** El efecto de ${read} tiene el mismo signo pero distinta magnitud (${f2(simple[0], 1)} y ${f2(simple[1], 1)}). El efecto principal (${f2(marginal, 1)}) es cierto *en promedio* y falso en cada nivel.` };

  /* panel de líneas */
  const mA = { l: 42, r: 14, t: 14, b: 40 };
  const hA = narrow ? 290 : 330;
  const sxA = scaleOf(-0.4, 1.4, mA.l, wA - mA.r);
  const syA = scaleOf(YR[0], YR[1], hA - mA.b, mA.t);
  const iyA = invScaleOf(YR[0], YR[1], hA - mA.b, mA.t);
  const xTicks: Tick[] = [
    { v: 0, label: names[0] },
    { v: 1, label: names[1] },
  ];
  const clampY = (v: number) => Math.min(YR[1] - 2, Math.max(YR[0] + 2, Math.round(v)));
  const setCell = (i: number, y: number) => setM((q) => q.map((v, k) => (k === i ? clampY(y) : v)) as Cells);
  const cellPos = (i: number): [number, number] => [i % 2, i < 2 ? 0 : 1]; // [nivel de A, nivel de B]
  const onMove = (e: React.PointerEvent<SVGElement>) => {
    if (drag.current === null) return;
    const svg = (e.currentTarget as SVGElement).ownerSVGElement!;
    const rect = svg.getBoundingClientRect();
    setCell(drag.current, iyA(((e.clientY - rect.top) * hA) / rect.height));
  };
  const onKey = (i: number) => (e: React.KeyboardEvent) => {
    const st = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowUp') setCell(i, m[i] + st);
    else if (e.key === 'ArrowDown') setCell(i, m[i] - st);
    else return;
    e.preventDefault();
  };
  const marg: [number, number] = [(m11 + m12) / 2, (m21 + m22) / 2];
  const margB: [number, number] = [(m11 + m21) / 2, (m12 + m22) / 2];

  /* panel de barras */
  const mB = { l: 42, r: 14, t: 14, b: 40 };
  const hB = narrow ? 230 : 330;
  /* con A, los efectos simples se leen en cada carga (azul CPU, naranja E/S, como las líneas); con B, en cada planificador */
  const bars = [
    { lab: `${read} ${en ? 'with' : 'con'} ${read === 'A' ? loads[0] : names[0]}`, v: simple[0], c: read === 'A' ? COL.ctrl : 'var(--viz-7)' },
    { lab: `${read} ${en ? 'with' : 'con'} ${read === 'A' ? loads[1] : names[1]}`, v: simple[1], c: read === 'A' ? COL.trt : 'var(--viz-3)' },
    { lab: en ? 'main effect' : 'efecto principal', v: marginal, c: 'var(--ink)' },
  ];
  const vmax = Math.max(30, ...bars.map((q) => Math.abs(q.v))) * 1.1;
  const sxB = scaleOf(0, 3, mB.l, wA - mB.r);
  const syB = scaleOf(-vmax, vmax, hB - mB.b, mB.t);

  const label = (i: number) => (i === 0 ? 'm₁₁' : i === 1 ? 'm₂₁' : i === 2 ? 'm₁₂' : 'm₂₂');

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setM(DEFAULTS.m);
        setSigma(DEFAULTS.sigma);
        setN(DEFAULTS.n);
        setRead('A');
      }}
      hint={en ? 'Drag the four points vertically (or focus them and use arrow keys). Parallel lines mean no interaction; crossing lines mean one factor’s effect depends on the other. The black line shows the main effects.' : 'Arrastra verticalmente los cuatro puntos (o enfócalos y usa las flechas). Líneas paralelas: sin interacción. Líneas que se cruzan: el efecto de un factor depende del otro. Mira la línea negra: es lo que miden los efectos principales.'}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', gridColumn: '1 / -1', minWidth: 0 }}>
            {Object.entries(PRESETS).map(([k, v]) => (
              <Button key={k} onClick={() => setM(v.m)}>
                {en ? ({ cruce: 'Crossing: A cancels', aditivo: 'Additive', cuant: 'Same sign, different magnitude', celda: 'One cell', nulo: 'No effects' } as Record<string, string>)[k] : v.label}
              </Button>
            ))}
          </div>
          <Segmented<'A' | 'B'> label={en ? 'Effect shown in right panel' : 'Efecto que se lee en el panel derecho'} value={read} onChange={setRead} options={[{ value: 'A', label: en ? 'Scheduler (A)' : 'Del planificador (A)' }, { value: 'B', label: en ? 'Load (B)' : 'De la carga (B)' }]} />
          <Slider label={en ? 'Noise per observation $\\sigma$ (ms)' : 'Ruido por observación $\\sigma$ (ms)'} value={sigma} min={2} max={30} step={1} onChange={setSigma} format={(v) => v.toFixed(0)} />
          <Slider label={en ? 'Replicates per cell $n$' : 'Repeticiones por celda $n$'} value={n} min={2} max={60} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Main effect A | B | interaction AB' : 'Efecto principal de A | de B | interacción AB'} value={`${f2(A, 1)} | ${f2(B, 1)} | ${f2(AB, 1)}`} />
          <Readout label={en ? 'Noncentrality $\\lambda = n\\,\\text{effect}^2/\\sigma^2$ of A | B | AB' : 'No centralidad $\\lambda = n\\,\\text{efecto}^2/\\sigma^2$ de A | B | AB'} value={`${f2(lam(A), 1)} | ${f2(lam(B), 1)} | ${f2(lam(AB), 1)}`} />
          <Readout label={en ? `F-test power (5 %, df 1 and ${df2}) for A | B | AB` : `Potencia del test F (5 %, gl 1 y ${df2}) de A | B | AB`} value={`${pctf(pw(A), 0)} | ${pctf(pw(B), 0)} | ${pctf(pw(AB), 0)}`} emphasis={pw(AB) > 0.8 && Math.abs(A) < 1} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Mean p95 latency (ms) for each combination: drag the points' : 'Latencia p95 media (ms) en cada combinación: arrastra los puntos'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame
              width={wA}
              height={hA}
              m={mA}
              sx={sxA}
              sy={syA}
              xTicks={xTicks}
              yTicks={linearTicks(YR[0], YR[1], 5)}
              xLabel={en ? 'scheduler (factor A)' : 'planificador (factor A)'}
              ariaLabel={en ? 'Interaction plot with four draggable means' : 'Gráfico de interacción con cuatro medias arrastrables'}
              overlay={
                <>
                  {[0, 1, 2, 3].map((i) => {
                    const [a, bb] = cellPos(i);
                    return (
                      <circle
                        key={i}
                        cx={sxA(a)}
                        cy={syA(m[i])}
                        r={narrow ? 9 : 8}
                        fill={bb === 0 ? COL.ctrl : COL.trt}
                        stroke="var(--viz-surface)"
                        strokeWidth={2}
                        tabIndex={0}
                        role="slider"
                        aria-label={en ? `Cell mean ${label(i)}: up and down arrows` : `Media de la celda ${label(i)}: flechas arriba y abajo`}
                        aria-valuemin={YR[0]}
                        aria-valuemax={YR[1]}
                        aria-valuenow={m[i]}
                        style={{ cursor: 'ns-resize', touchAction: 'none', outlineOffset: 3 }}
                        onPointerDown={(e) => {
                          drag.current = i;
                          (e.currentTarget as Element).setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={onMove}
                        onPointerUp={() => {
                          drag.current = null;
                        }}
                        onPointerCancel={() => {
                          drag.current = null;
                        }}
                        onKeyDown={onKey(i)}
                      />
                    );
                  })}
                </>
              }
            >
              <line x1={sxA(0)} x2={sxA(1)} y1={syA(marg[0])} y2={syA(marg[1])} stroke="var(--ink)" strokeWidth={2.4} strokeDasharray="7 4" />
              <line x1={sxA(0)} x2={sxA(1)} y1={syA(m11)} y2={syA(m21)} stroke={COL.ctrl} strokeWidth={2.6} />
              <line x1={sxA(0)} x2={sxA(1)} y1={syA(m12)} y2={syA(m22)} stroke={COL.trt} strokeWidth={2.6} />
              <SvgText x={sxA(1) + 12} y={syA(m21) + (m21 >= m22 ? -10 : 16)} color={COL.ctrl} size={11}>
                CPU
              </SvgText>
              <SvgText x={sxA(1) + 12} y={syA(m22) + (m22 > m21 ? -10 : 16)} color={COL.trt} size={11}>
                {en ? 'I/O' : 'E/S'}
              </SvgText>
              <SvgText x={sxA(0.5)} y={syA((marg[0] + marg[1]) / 2) - 8} anchor="middle" color="var(--ink)" size={10.5}>
                {en ? 'marginal mean of A' : 'media marginal de A'}
              </SvgText>
              {read === 'B' && (
                <>
                  {/* medias marginales de cada carga (promedio sobre los dos planificadores): su diferencia es el efecto principal de B */}
                  <line x1={sxA(-0.3)} x2={sxA(1.3)} y1={syA(margB[0])} y2={syA(margB[0])} stroke={COL.ctrl} strokeWidth={1.4} strokeDasharray="2 4" />
                  <line x1={sxA(-0.3)} x2={sxA(1.3)} y1={syA(margB[1])} y2={syA(margB[1])} stroke={COL.trt} strokeWidth={1.4} strokeDasharray="2 4" />
                  <SvgText x={sxA(-0.32)} y={syA(margB[0]) + (margB[0] >= margB[1] ? -5 : 13)} color={COL.ctrl} size={10}>
                    {en ? 'CPU mean' : 'media CPU'}
                  </SvgText>
                  <SvgText x={sxA(-0.32)} y={syA(margB[1]) + (margB[1] > margB[0] ? -5 : 13)} color={COL.trt} size={10}>
                    {en ? 'I/O mean' : 'media E/S'}
                  </SvgText>
                </>
              )}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Effect of ${read === 'A' ? 'changing scheduler' : 'changing CPU to I/O'} at each level of the other factor, and its average` : `Efecto de ${read === 'A' ? 'cambiar de planificador' : 'pasar de CPU a E/S'} en cada nivel del otro factor, y su promedio`} />
          </div>
          <Frame
            width={wA}
            height={hB}
            m={mB}
            sx={sxB}
            sy={syB}
            xTicks={[]}
            yTicks={linearTicks(-vmax, vmax, 6)}
            ariaLabel={en ? 'Simple effects and main effect' : 'Efectos simples y efecto principal'}
            overlay={
              <>
                {bars.map((q, k) => (
                  <text key={k} x={sxB(k + 0.5)} y={hB - mB.b + 15} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: narrow ? 9.5 : 10.5, fill: 'var(--viz-text)' }}>
                    {q.lab}
                  </text>
                ))}
              </>
            }
          >
            <line x1={mB.l} x2={wA - mB.r} y1={syB(0)} y2={syB(0)} stroke="var(--ink-2)" strokeWidth={1.4} />
            {bars.map((q, k) => (
              <g key={k}>
                <rect x={sxB(k + 0.18)} width={sxB(k + 0.82) - sxB(k + 0.18)} y={Math.min(syB(0), syB(q.v))} height={Math.abs(syB(q.v) - syB(0))} fill={q.c} fillOpacity={k === 2 ? 0.85 : 0.7} />
                <SvgText x={sxB(k + 0.5)} y={q.v >= 0 ? syB(q.v) - 5 : syB(q.v) + 13} anchor="middle" color="var(--ink)" size={11}>
                  {f2(q.v, 1)}
                </SvgText>
              </g>
            ))}
          </Frame>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'CPU load' : 'carga CPU', color: COL.ctrl, kind: 'line' },
            { label: en ? 'I/O load' : 'carga E/S', color: COL.trt, kind: 'line' },
            { label: en ? 'marginal mean (main effect)' : 'media marginal (lo que ve el efecto principal)', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
