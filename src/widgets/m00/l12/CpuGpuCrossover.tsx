import { useMemo, useState } from 'react';
import { Widget, ControlGroup, Segmented, Slider, Toggle, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { type Hardware, type OpKind, type Pattern, LAB_HW, costs, crossover, fmtTime, fmtBytes, r2, useWidth } from './lib';

/**
 * Interactivo 2 de m00-l12: modelo de coste de k operaciones sobre matrices n × n float32 en CPU y en GPU,
 * con las transferencias por PCIe. Los parámetros por defecto se midieron en el equipo del laboratorio
 * (i9-14900HX, RTX 4060 Laptop, PyTorch 2.11); el laboratorio de la lección imprime los de tu máquina.
 */

const C_CPU = 'var(--viz-1)';
const C_GPU = 'var(--viz-2)';
const C_PCIE = 'var(--viz-7)';
const C_LAUNCH = 'var(--viz-4)';
const C_WIN = 'var(--viz-3)';

const LOG_LO = 4; // n = 16
const LOG_HI = 13; // n = 8192

const PATTERN_TXT: Record<Pattern, string> = {
  once: 'sube X (y W) al principio, k pasos en la GPU, baja X al final',
  each: 'X sube y baja en cada paso (como un `.cpu()` dentro del bucle)',
  resident: 'los datos ya están en la GPU: no hay copias',
};
const PATTERN_EN: Record<Pattern, string> = { once: 'upload X (and W) initially, k GPU steps, download X at the end', each: 'X goes up and down each step (like `.cpu()` inside the loop)', resident: 'data already reside on GPU: no copies' };

export default function CpuGpuCrossover({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [op, setOp] = useState<OpKind>('matmul');
  const [logN, setLogN] = useState(8);
  const [logK, setLogK] = useState(0);
  const [pattern, setPattern] = useState<Pattern>('once');
  const [edit, setEdit] = useState(false);
  const [hw, setHw] = useState<Hardware>(LAB_HW);
  const [ref, W] = useWidth<HTMLDivElement>(640);

  const n = Math.round(2 ** logN);
  const k = Math.max(1, Math.round(10 ** logK));
  const c = costs(n, k, op, pattern, hw);
  const nStar = useMemo(() => crossover(k, op, pattern, hw, LOG_LO, LOG_HI), [k, op, pattern, hw]);

  /* ------------------------------ curvas ------------------------------ */
  const samples = useMemo(() => {
    const out: { e: number; cpu: number; gpu: number; gpuNoCopy: number }[] = [];
    for (let e = LOG_LO; e <= LOG_HI + 1e-9; e += 0.05) {
      const cc = costs(2 ** e, k, op, pattern, hw);
      out.push({ e, cpu: cc.cpu, gpu: cc.gpu, gpuNoCopy: cc.launch + cc.compute });
    }
    return out;
  }, [k, op, pattern, hw]);

  const narrow = W < 520;
  const PL = narrow ? 44 : 54;
  const PR = 14;
  const PT = 16;
  const PB = 38;
  const H = narrow ? 250 : 290;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const allT = samples.flatMap((s) => [s.cpu, s.gpu, s.gpuNoCopy]);
  const yLo = Math.floor(Math.log10(Math.min(...allT)));
  const yHi = Math.ceil(Math.log10(Math.max(...allT)));
  const X = (e: number) => PL + ((e - LOG_LO) / (LOG_HI - LOG_LO)) * iw;
  const Y = (t: number) => PT + (1 - (Math.log10(t) - yLo) / Math.max(1, yHi - yLo)) * ih;
  const path = (f: (s: (typeof samples)[number]) => number) => samples.map((s, i) => `${i ? 'L' : 'M'}${r2(X(s.e))},${r2(Y(f(s)))}`).join(' ');

  const yTicks: number[] = [];
  const step = yHi - yLo > 6 ? 2 : 1;
  for (let d = yLo; d <= yHi; d += step) yTicks.push(d);
  const tickLabel = (d: number) => {
    const t = 10 ** d;
    if (t < 1e-3) return `${Math.round(t * 1e6)} µs`;
    if (t < 1) return `${Math.round(t * 1e3)} ms`;
    return `${Math.round(t)} s`;
  };
  const xTicks = narrow ? [4, 6, 8, 10, 12] : [4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

  const eStar = nStar !== null ? Math.log2(nStar) : null;
  const gpuWins = c.gpu < c.cpu;
  const speed = c.cpu / c.gpu;
  const pcieFrac = (c.h2d + c.d2h) / c.gpu;
  const launchFrac = c.launch / c.gpu;

  /* ------------------------------ barras ------------------------------ */
  const BH = 22;
  const BL = narrow ? 44 : 54;
  const barW = W - BL - PR - 66; // hueco a la derecha para la cifra, siempre fuera de la barra
  const tMax = Math.max(c.cpu, c.gpu);
  const bx = (t: number) => (t / tMax) * barW;
  const segs = [
    { t: c.h2d, color: C_PCIE, label: 'CPU → GPU' },
    { t: c.launch, color: C_LAUNCH, label: 'lanzamientos' },
    { t: c.compute, color: C_GPU, label: 'cómputo' },
    { t: c.d2h, color: C_PCIE, label: 'GPU → CPU' },
  ];
  let acc = 0;

  const opLabel = op === 'matmul' ? 'X = X @ W' : 'X = torch.tanh(X)';
  const message = (() => {
    if (en) {
      if (pattern === 'each' && op === 'elementwise' && nStar === null) return 'An elementwise operation performs one operation per eight bytes moved: if data also cross PCIe every step, the GPU cannot win because PCIe is slower than CPU memory.';
      if (nStar === null) return 'With these parameters GPU never wins in the displayed range.';
      if (nStar <= 2 ** LOG_LO + 1e-9) return 'GPU wins throughout the range: data are already there and there is plenty of work.';
      if (!gpuWins && n < nStar) return `At $n = ${n}$ GPU loses: ${pcieFrac > 0.5 ? 'over half its time is spent on PCIe copies' : launchFrac > 0.5 ? 'kernel launches dominate rather than computation' : 'computation is too small to offset fixed costs'}. Increase $n$ or chain more operations.`;
      return `At $n = ${n}$ GPU is ${speed.toFixed(speed >= 10 ? 0 : 1)} times faster. ${pcieFrac > 0.3 ? `Still, ${Math.round(pcieFrac * 100)}% of its time is copying: it would gain more if data were already there.` : ''}`;
    }
    if (pattern === 'each' && op === 'elementwise' && nStar === null)
      return 'Una operación elemento a elemento hace una operación por cada ocho bytes que mueve: si además los datos cruzan PCIe en cada paso, la GPU no puede ganar nunca, porque PCIe es más lento que la propia memoria de la CPU.';
    if (nStar === null) return 'Con estos parámetros la GPU no gana en ningún tamaño del rango.';
    if (nStar <= 2 ** LOG_LO + 1e-9) return 'La GPU gana en todo el rango: los datos ya están allí y hay trabajo de sobra.';
    if (!gpuWins && n < nStar) return `En $n = ${n}$ la GPU pierde: ${pcieFrac > 0.5 ? 'más de la mitad de su tiempo se va en copias por PCIe' : launchFrac > 0.5 ? 'el tiempo lo dominan los lanzamientos de kernels, no el cálculo' : 'el cálculo es demasiado pequeño para compensar sus costes fijos'}. Sube $n$ o encadena más operaciones.`;
    return `En $n = ${n}$ la GPU es ${speed.toFixed(speed >= 10 ? 0 : 1)} veces más rápida. ${pcieFrac > 0.3 ? `Aun así, el ${Math.round(pcieFrac * 100)} % de su tiempo son copias: si los datos ya estuvieran allí, ganaría más.` : ''}`;
  })();

  const reset = () => {
    setOp('matmul');
    setLogN(8);
    setLogK(0);
    setPattern('once');
    setHw(LAB_HW);
    setEdit(false);
  };

  const hwSlider = (key: keyof Hardware, label: string, min: number, max: number, stepV: number, unit: string) => (
    <Slider key={key} label={label} value={hw[key]} min={min} max={max} step={stepV} onChange={(v) => setHw((h) => ({ ...h, [key]: v }))} format={(v) => `${v} ${unit}`} />
  );

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Adjust $n$ and $k$ and change the copy pattern. The green band marks sizes where GPU wins; bars break down time at the current $n$.' : 'Mueve $n$ y $k$ y cambia el patrón de copias. La banda verde marca los tamaños en los que la GPU gana; las barras desglosan el tiempo en el $n$ actual.'}
      onReset={reset}
      controls={
        <>
          <ControlGroup title={en ? 'Work' : 'Trabajo'}>
            <Segmented
              label={en ? 'Operation' : 'Operación'}
              value={op}
              onChange={setOp}
              options={[
                { value: 'matmul', label: 'matmul' },
                { value: 'elementwise', label: en ? 'tanh (elementwise)' : 'tanh (elemento a elemento)' },
              ]}
            />
            <Slider label={en ? String.raw`Size $n$ ($n \times n$ matrices)` : String.raw`Tamaño $n$ (matrices $n \times n$)`} value={logN} min={LOG_LO} max={LOG_HI} step={0.25} onChange={setLogN} format={() => `${n} (${fmtBytes(4 * n * n)})`} />
            <Slider label={en ? 'Chained operations $k$' : 'Operaciones encadenadas $k$'} value={logK} min={0} max={3} step={0.05} onChange={setLogK} format={() => `${k}`} />
          </ControlGroup>
          <ControlGroup title={en ? 'Data' : 'Datos'}>
            <Segmented
              label={en ? 'PCIe copies' : 'Copias por PCIe'}
              value={pattern}
              onChange={setPattern}
              options={[
                { value: 'once', label: en ? 'at start and end' : 'al principio y al final' },
                { value: 'each', label: en ? 'every step' : 'en cada paso' },
                { value: 'resident', label: en ? 'already on GPU' : 'ya en la GPU' },
              ]}
            />
            <Toggle label={en ? 'Adjust hardware (your measurements)' : 'Ajustar el hardware (tus medidas)'} checked={edit} onChange={setEdit} />
            {edit && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '0.2rem 1rem', minWidth: 0 }}>
                {hwSlider('pCpu', 'CPU, matmul', 50, 3000, 10, 'GFLOP/s')}
                {hwSlider('pGpu', 'GPU, matmul', 1, 80, 0.5, 'TFLOP/s')}
                {hwSlider('bwCpu', en ? 'CPU, memory' : 'CPU, memoria', 5, 200, 1, 'GB/s')}
                {hwSlider('bwGpu', en ? 'GPU, memory' : 'GPU, memoria', 50, 3000, 10, 'GB/s')}
                {hwSlider('pcie', 'PCIe', 1, 64, 0.5, 'GB/s')}
                {hwSlider('launch', en ? 'Kernel launch' : 'Lanzamiento de kernel', 1, 40, 0.5, 'µs')}
              </div>
            )}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'CPU time' : 'tiempo en CPU'} value={fmtTime(c.cpu)} color={C_CPU} />
          <Readout label={en ? 'GPU time' : 'tiempo en GPU'} value={fmtTime(c.gpu)} color={C_GPU} />
          <Readout label={en ? 'GPU speedup' : 'aceleración de la GPU'} value={speed >= 1 ? `×${speed.toFixed(speed >= 10 ? 0 : 1)}` : `×${speed.toFixed(2)} (${en ? 'slower' : 'más lenta'})`} emphasis />
          <Readout label={en ? 'GPU time spent on PCIe' : 'parte del tiempo GPU en PCIe'} value={`${Math.round(pcieFrac * 100)} %`} color={C_PCIE} />
          <Readout label={en ? 'crossover $n^*$' : 'cruce $n^*$'} value={nStar === null ? (en ? 'none' : 'no hay') : nStar <= 2 ** LOG_LO + 1e-9 ? `≤ ${2 ** LOG_LO}` : `≈ ${Math.round(nStar)}`} />
          <Callout tone={gpuWins ? 'good' : 'warn'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ padding: '0 0.2rem 0.3rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', overflowWrap: 'anywhere' }}>
          <code>{opLabel}</code> {k > 1 ? `${k} ${en ? 'times' : 'veces'}` : (en ? 'once' : 'una vez')} · <RichText text={en ? PATTERN_EN[pattern] : PATTERN_TXT[pattern]} />
        </div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Total CPU and GPU time versus matrix size' : 'Tiempo total en CPU y GPU frente al tamaño de la matriz'}>
          {/* zona en la que gana la GPU */}
          {eStar !== null && <rect x={r2(X(eStar))} y={PT} width={r2(PL + iw - X(eStar))} height={ih} fill={C_WIN} fillOpacity={0.1} />}
          {/* rejilla */}
          {yTicks.map((d) => (
            <g key={d}>
              <line x1={PL} x2={PL + iw} y1={r2(Y(10 ** d))} y2={r2(Y(10 ** d))} stroke="var(--line)" strokeWidth={1} />
              <text x={PL - 6} y={r2(Y(10 ** d) + 3.5)} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
                {tickLabel(d)}
              </text>
            </g>
          ))}
          {xTicks.map((e) => (
            <g key={e}>
              <line x1={r2(X(e))} x2={r2(X(e))} y1={PT + ih} y2={PT + ih + 4} stroke="var(--ink-3)" />
              <text x={r2(X(e))} y={PT + ih + 16} textAnchor="middle" fontSize={10.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
                {2 ** e}
              </text>
            </g>
          ))}
          <line x1={PL} x2={PL + iw} y1={PT + ih} y2={PT + ih} stroke="var(--ink-3)" />
          <text x={PL + iw} y={H - 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            {en ? 'n (log scale)' : 'n (escala log)'}
          </text>
          {/* curvas */}
          {pattern !== 'resident' && <path d={path((s) => s.gpuNoCopy)} fill="none" stroke={C_GPU} strokeWidth={1.6} strokeDasharray="5 4" opacity={0.75} />}
          <path d={path((s) => s.cpu)} fill="none" stroke={C_CPU} strokeWidth={2.4} />
          <path d={path((s) => s.gpu)} fill="none" stroke={C_GPU} strokeWidth={2.4} />
          {/* cruce */}
          {eStar !== null && eStar > LOG_LO + 1e-6 && (
            <g>
              <circle cx={r2(X(eStar))} cy={r2(Y(costs(nStar as number, k, op, pattern, hw).cpu))} r={5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.8} />
              <text
                x={r2(X(eStar) + (X(eStar) > PL + iw * 0.3 ? -9 : 9))}
                y={r2(Math.max(PT + 12, Y(costs(nStar as number, k, op, pattern, hw).cpu) - 12))}
                textAnchor={X(eStar) > PL + iw * 0.3 ? 'end' : 'start'}
                fontSize={11.5}
                fontWeight={600}
                fill="var(--ink)"
                style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4, strokeLinejoin: 'round' }}
              >
                {`${en ? 'crossover' : 'cruce'} n* ≈ ${Math.round(nStar as number)}`}
              </text>
            </g>
          )}
          {/* n actual */}
          <line x1={r2(X(logN))} x2={r2(X(logN))} y1={PT} y2={PT + ih} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="2 3" />
          <circle cx={r2(X(logN))} cy={r2(Y(c.cpu))} r={4.5} fill={C_CPU} />
          <circle cx={r2(X(logN))} cy={r2(Y(c.gpu))} r={4.5} fill={C_GPU} />
          {eStar !== null && (
            <text x={PL + iw - 6} y={PT + 13} textAnchor="end" fontSize={11} fill={C_WIN} fontWeight={600} style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4, strokeLinejoin: 'round' }}>
              {en ? 'GPU wins' : 'la GPU gana'}
            </text>
          )}
        </svg>
        <div style={{ padding: '0.1rem 0.2rem 0.4rem', minWidth: 0 }}>
          <Legend
            items={[
              { label: 'CPU', color: C_CPU, kind: 'line' },
              { label: 'GPU, total', color: C_GPU, kind: 'line' },
              ...(pattern !== 'resident' ? [{ label: en ? 'GPU without copies' : 'GPU sin copias', color: C_GPU, kind: 'dash' as const }] : []),
            ]}
          />
        </div>

        {/* desglose en el n actual */}
        <svg width={W} height={2 * BH + 46} viewBox={`0 0 ${W} ${2 * BH + 46}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? `Time breakdown at n = ${n}` : `Desglose del tiempo en n = ${n}`}>
          <text x={0} y={12} fontSize={11.5} fontWeight={600} fill="var(--ink-2)">
            {en ? `Breakdown at n = ${n} (linear scale)` : `Desglose en n = ${n} (escala lineal)`}
          </text>
          <text x={BL - 6} y={20 + BH / 2 + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            CPU
          </text>
          <rect x={BL} y={20} width={r2(Math.max(1, bx(c.cpu)))} height={BH} rx={3} fill={C_CPU} fillOpacity={0.85} />
          <text x={r2(BL + bx(c.cpu) + 6)} y={20 + BH / 2 + 4} fontSize={11} fontFamily="var(--font-mono)" fill="var(--ink)">
            {fmtTime(c.cpu)}
          </text>
          <text x={BL - 6} y={28 + BH + BH / 2 + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            GPU
          </text>
          {segs.map((sg, i) => {
            const x0 = BL + bx(acc);
            acc += sg.t;
            const w = bx(sg.t);
            return w > 0.2 ? <rect key={i} x={r2(x0)} y={28 + BH} width={r2(Math.max(0.8, w))} height={BH} fill={sg.color} fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={0.8} /> : null;
          })}
          <text x={r2(BL + bx(c.gpu) + 6)} y={28 + BH + BH / 2 + 4} fontSize={11} fontFamily="var(--font-mono)" fill="var(--ink)">
            {fmtTime(c.gpu)}
          </text>
        </svg>
        <div style={{ padding: '0 0.2rem', minWidth: 0 }}>
          <Legend
            items={[
              { label: `${en ? 'PCIe copies' : 'copias PCIe'} (${fmtTime(c.h2d + c.d2h)})`, color: C_PCIE, kind: 'area' },
              { label: `${en ? 'launches' : 'lanzamientos'} (${fmtTime(c.launch)})`, color: C_LAUNCH, kind: 'area' },
              { label: `${en ? 'GPU compute' : 'cómputo GPU'} (${fmtTime(c.compute)})`, color: C_GPU, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
