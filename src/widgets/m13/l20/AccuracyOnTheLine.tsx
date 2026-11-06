import { useState } from 'react';
import { Widget, Segmented, Select, Toggle, Readout, Callout, RichText, Plot, Segment, Curve, Label, Legend, usePlot, num, r2, useNarrow, type Vec2 } from '@/widgets/kit';
import { probit, Phi } from './lib';
import DATA from './aotl-short.json';

/*
  Interactivo 3 de m13-l20: ¿está tu modelo sobre la línea?
  Datos: salida real de la ejecución corta (ORYON_VERIFY_SHORT=1) del laboratorio local «Accuracy on the line en la
  GPU»: 15 modelos de base (lineal, MLP y CNN de anchura 8 a 64) y 9 con intervenciones, evaluados en el test de
  CIFAR-10, en CIFAR-10.1 v6 y en tres corrupciones generadas en la celda. Las rectas probit (a, b, R²) son las que
  ajustó la celda con los modelos de base: todos, o solo las CNN.
*/

type OodKey = 'cifar10.1' | 'ruido' | 'desenfoque' | 'contraste';
type Pop = 'todos' | 'cnn';
type Iv = 'aumento' | 'ruido' | 'groupdro' | 'preentrenada';
interface Run { arch: string; n: number; ep: number; iv: string; acc: Record<string, number> }
const RUNS = (DATA as { runs: Run[] }).runs;
const FITS = (DATA as { fits: Record<Pop, Record<OodKey, { a: number; b: number; r2: number }>> }).fits;

const IV_INFO: Record<Iv, { label: string; color: string }> = {
  aumento: { label: 'aumento (recorte y volteo)', color: 'var(--viz-3)' },
  ruido: { label: 'aumento con ruido gaussiano', color: 'var(--viz-5)' },
  groupdro: { label: 'group DRO sobre las clases', color: 'var(--viz-7)' },
  preentrenada: { label: 'ResNet18 preentrenada en ImageNet', color: 'var(--viz-2)' },
};
const OOD_LABEL: Record<OodKey, string> = {
  'cifar10.1': 'CIFAR-10.1 (cambio natural)',
  ruido: 'ruido gaussiano (sintético)',
  desenfoque: 'desenfoque (sintético)',
  contraste: 'contraste reducido (sintético)',
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const TICKS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const LO = 0.1;
const HI = 0.92;

function Dots({ pts }: { pts: { p: Vec2; color: string; r: number; square?: boolean; ring?: boolean }[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((d, i) =>
        d.square ? (
          <rect key={i} x={r2(sx(d.p[0]) - d.r)} y={r2(sy(d.p[1]) - d.r)} width={r2(2 * d.r)} height={r2(2 * d.r)} fill={d.color} opacity={0.85} />
        ) : (
          <circle key={i} cx={r2(sx(d.p[0]))} cy={r2(sy(d.p[1]))} r={d.r} fill={d.ring ? 'var(--viz-surface)' : d.color} stroke={d.color} strokeWidth={d.ring ? 2.2 : 0} opacity={d.ring ? 1 : 0.75} />
        ),
      )}
    </g>
  );
}

export default function AccuracyOnTheLine() {
  const narrow = useNarrow();
  const [ood, setOod] = useState<OodKey>('cifar10.1');
  const [pop, setPop] = useState<Pop>('cnn');
  const [iv, setIv] = useState<Iv>('ruido');
  const [useProbit, setUseProbit] = useState(true);

  const fit = FITS[pop][ood];
  const T = (p: number) => (useProbit ? probit(p) : p);
  const lo = T(LO);
  const hi = T(HI);
  const pred = (idAcc: number) => Phi(fit.a + fit.b * probit(idAcc));
  const eff = (r: Run) => r.acc[ood] - pred(r.acc.id);

  const base = RUNS.filter((r) => r.iv === 'ninguna');
  const inPop = (r: Run) => pop === 'todos' || r.arch.startsWith('cnn');
  const sel = RUNS.filter((r) => r.iv === iv);
  const others = RUNS.filter((r) => r.iv !== 'ninguna' && r.iv !== iv);
  const meanEff = sel.reduce((s, r) => s + eff(r), 0) / Math.max(1, sel.length);

  const xs = Array.from({ length: 81 }, (_, i) => LO + ((HI - LO) * i) / 80);
  const line: Vec2[] = xs.map((x) => [T(x), T(Math.min(0.999, Math.max(0.001, pred(x))))]);
  const pts = [
    ...base.map((r) => ({ p: [T(r.acc.id), T(r.acc[ood])] as Vec2, color: inPop(r) ? 'var(--ink-2)' : 'var(--ink-3)', r: inPop(r) ? 4 : 3.4, square: !r.arch.startsWith('cnn') })),
    ...others.map((r) => ({ p: [T(r.acc.id), T(r.acc[ood])] as Vec2, color: IV_INFO[r.iv as Iv].color, r: 3, ring: false })),
    ...sel.map((r) => ({ p: [T(r.acc.id), T(r.acc[ood])] as Vec2, color: IV_INFO[iv].color, r: 6, ring: true })),
  ];

  let status: { tone: 'info' | 'warn' | 'good'; text: string };
  if (fit.r2 < 0.6) status = { tone: 'warn', text: `Aquí no hay línea: $R^2 = ${num(fit.r2, 2)}$. Con ${pop === 'todos' ? 'todos los modelos' : 'solo las CNN'}, la exactitud en distribución apenas predice la exactitud con ${OOD_LABEL[ood].split(' (')[0]}: la «robustez efectiva» respecto a esta recta no significa gran cosa.` };
  else if (Math.abs(meanEff) < 0.02) status = { tone: 'info', text: `${cap(IV_INFO[iv].label)} queda sobre la línea (robustez efectiva media ${num(100 * meanEff, 1)} puntos): lo que gana fuera de distribución lo explica lo que gana dentro.` };
  else if (meanEff > 0) status = { tone: 'good', text: `${cap(IV_INFO[iv].label)} queda por encima de la línea: ${num(100 * meanEff, 1)} puntos de robustez efectiva media. Es robustez que no se explica por la exactitud en distribución.` };
  else status = { tone: 'warn', text: `${cap(IV_INFO[iv].label)} queda por debajo de la línea (${num(100 * meanEff, 1)} puntos): pierde fuera de distribución más de lo que su exactitud en distribución predice.` };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setOod('cifar10.1');
        setPop('cnn');
        setIv('ruido');
        setUseProbit(true);
      }}
      hint="Elige una intervención y mira si sus modelos (anillos) quedan por encima de la recta. Cambia el conjunto fuera de distribución: la línea de CIFAR-10.1 es casi perfecta; la del ruido, no."
      controls={
        <>
          <Select label="Conjunto fuera de distribución" value={ood} onChange={setOod} options={(Object.keys(OOD_LABEL) as OodKey[]).map((k) => ({ value: k, label: OOD_LABEL[k] }))} />
          <Select label="Intervención resaltada" value={iv} onChange={setIv} options={(Object.keys(IV_INFO) as Iv[]).map((k) => ({ value: k, label: IV_INFO[k].label }))} />
          <Segmented label="Recta ajustada con" value={pop} onChange={setPop} options={[{ value: 'cnn', label: 'las 12 CNN' }, { value: 'todos', label: 'los 15 modelos' }]} />
          <Toggle label="Ejes en escala probit" checked={useProbit} onChange={setUseProbit} />
        </>
      }
      readouts={
        <>
          <Readout label="Recta probit: $\Phi^{-1}(\text{OOD}) = a + b\,\Phi^{-1}(\text{ID})$" value={`a = ${num(fit.a, 3)}, b = ${num(fit.b, 3)}`} />
          <Readout label="$R^2$ del ajuste (escala probit)" value={num(fit.r2, 3)} emphasis />
          <Readout label="Robustez efectiva de cada modelo resaltado (puntos)" value={sel.map((r) => num(100 * eff(r), 1)).join('  ·  ')} color={IV_INFO[iv].color} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[lo, hi]} y={[lo, hi]} equal={false} height={narrow ? 300 : 380} grid={false} axes={false} margin={{ left: 44, bottom: 36, top: 8, right: 10 }} ariaLabel="Exactitud en distribución frente a fuera de distribución">
          {TICKS.map((t) => (
            <g key={t}>
              <Segment from={[T(t), lo]} to={[T(t), hi]} color="var(--viz-grid)" width={1} />
              <Segment from={[lo, T(t)]} to={[hi, T(t)]} color="var(--viz-grid)" width={1} />
              <Label at={[T(t), lo]} text={`${Math.round(100 * t)}`} offset={[-8, 6]} size={11} color="var(--ink-3)" />
              <Label at={[lo, T(t)]} text={`${Math.round(100 * t)}`} offset={[-26, -8]} size={11} color="var(--ink-3)" />
            </g>
          ))}
          <Segment from={[lo, lo]} to={[hi, hi]} color="var(--ink-3)" width={1.2} dashed />
          <Curve points={line} color="var(--ink)" width={2} />
          <Dots pts={pts} />
        </Plot>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: 2, gap: 8, flexWrap: 'wrap' }}>
          <span>Horizontal: exactitud en el test de CIFAR-10 (%)</span>
          <span>Vertical: exactitud en {OOD_LABEL[ood]} (%)</span>
        </div>
        <Legend
          items={[
            { label: 'CNN de base', color: 'var(--ink-2)', kind: 'dot' },
            { label: 'lineal y MLP (cuadrados)', color: 'var(--ink-3)', kind: 'area' },
            { label: 'recta ajustada', color: 'var(--ink)', kind: 'line' },
            { label: 'diagonal (sin pérdida)', color: 'var(--ink-3)', kind: 'dash' },
            { label: IV_INFO[iv].label, color: IV_INFO[iv].color, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
