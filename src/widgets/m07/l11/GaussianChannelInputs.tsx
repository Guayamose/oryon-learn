import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, FunctionGraph, Segment, PointMark, Label, Slider, Segmented, Readout, Legend, Callout, RichText, useNarrow } from '@/widgets/kit';
import { capGauss, dbToLin, log2, miInput, num, pamComps, pdfC, pdfY, phi, type Comp, type InputKind } from './lib';

/*
  Interactivo 4 de m07-l11: el canal gaussiano Y = X + Z, con Z ~ N(0, 1) y potencia de entrada E[X²] = SNR.
  Pregunta: con la misma potencia, ¿qué distribución de entrada transmite más información, y cuánto se pierde con otra?
  Izquierda: la entrada (densidad o puntos), la salida Y y la gaussiana de la misma varianza (la mayor entropía posible).
  Derecha: I(X;Y) frente a la SNR en decibelios para cada entrada, frente a la capacidad ½ log2(1 + SNR).
*/

const KINDS: { value: InputKind; label: string; color: string }[] = [
  { value: 'gauss', label: 'Gaussiana', color: 'var(--viz-1)' },
  { value: 'unif', label: 'Uniforme', color: 'var(--viz-3)' },
  { value: 'pam8', label: '8 puntos', color: 'var(--viz-7)' },
  { value: 'pam4', label: '4 puntos', color: 'var(--viz-5)' },
  { value: 'pam2', label: '2 puntos', color: 'var(--viz-6)' },
];

const colorOf = (k: InputKind) => KINDS.find((x) => x.value === k)!.color;

function inputComps(kind: InputKind, snr: number): Comp[] {
  if (kind === 'gauss') return [{ w: 1, kind: 'n', m: 0, s: Math.sqrt(snr) }];
  if (kind === 'unif') return [{ w: 1, kind: 'u', m: 0, s: Math.sqrt(3 * snr) }];
  return pamComps(kind === 'pam2' ? 2 : kind === 'pam4' ? 4 : 8, snr);
}

const DB0 = -5;
const DB1 = 30;

export default function GaussianChannelInputs({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const label = (k: InputKind) => en ? ({ gauss: 'Gaussian', unif: 'Uniform', pam8: '8 points', pam4: '4 points', pam2: '2 points' } as Record<InputKind, string>)[k] : KINDS.find((x) => x.value === k)!.label;
  const narrow = useNarrow();
  const [kind, setKind] = useState<InputKind>('pam4');
  const [db, setDb] = useState(12);

  const snr = dbToLin(db);
  const comps = useMemo(() => inputComps(kind, snr), [kind, snr]);
  const color = colorOf(kind);

  // curvas I(SNR) de todas las entradas (se calculan una vez)
  const curves = useMemo(() => {
    const out: Record<string, [number, number][]> = {};
    for (const k of KINDS) {
      const pts: [number, number][] = [];
      for (let d = DB0; d <= DB1 + 0.001; d += 1) pts.push([d, miInput(k.value, dbToLin(d))]);
      out[k.value] = pts;
    }
    return out;
  }, []);

  const I = miInput(kind, snr);
  const C = capGauss(snr, 1);
  const needed = 2 ** (2 * I) - 1; // SNR con la que una entrada gaussiana lograría la misma información
  const saving = 10 * Math.log10(snr / Math.max(needed, 1e-12));
  const sy = Math.sqrt(1 + snr);
  const xr = Math.max(4, 3.3 * sy);
  const sat = kind === 'pam2' ? 1 : kind === 'pam4' ? 2 : kind === 'pam8' ? 3 : null;

  // altura de la vista de las densidades
  const peakY = useMemo(() => {
    let m = phi(0) / sy;
    for (let i = 0; i <= 300; i++) m = Math.max(m, pdfY(comps, 1, -xr + (2 * xr * i) / 300));
    return m;
  }, [comps, sy, xr]);
  const ymax = 1.3 * peakY;

  const note =
    kind === 'gauss'
      ? { tone: 'good' as const, text: en ? 'Gaussian input reaches capacity at every SNR: $Y \\sim \\mathcal{N}(0, P + N)$ is the maximum-entropy output for that power.' : 'La entrada gaussiana alcanza la capacidad en todas las SNR: $Y \\sim \\mathcal{N}(0, P + N)$ es la salida de mayor entropía posible para esa potencia.' }
      : sat !== null && I > sat - 0.03
        ? { tone: 'warn' as const, text: en ? `With ${2 ** sat} points information cannot exceed $\\log_2 ${2 ** sat} = ${sat}$ bits: the curve flattens as SNR rises. Capacity continues rising ${num(0.5 * log2(10), 2)} bits per 10 dB.` : `Con ${2 ** sat} puntos la información no puede superar $\\log_2 ${2 ** sat} = ${sat}$ bits: la curva se aplana aunque la SNR siga creciendo. La capacidad, en cambio, sigue subiendo ${num(0.5 * log2(10), 2)} bits por cada 10 dB.` }
        : kind === 'unif' && db > 15
          ? { tone: 'info' as const, text: en ? `At high SNR the continuous-uniform gap tends to ${num(0.5 * log2((Math.PI * Math.E) / 6), 3)} bits, equivalent to ${num(10 * Math.log10((Math.PI * Math.E) / 6), 2)} dB of power: the “shaping gain” only a Gaussian provides.` : `La brecha de una uniforme continua tiende, al subir la SNR, a ${num(0.5 * log2((Math.PI * Math.E) / 6), 3)} bits, que equivalen a ${num(10 * Math.log10((Math.PI * Math.E) / 6), 2)} dB de potencia: la «ganancia de forma» que solo una distribución gaussiana da.` }
          : { tone: 'info' as const, text: en ? 'The output $Y$ has the same variance as the Gaussian (dashed) but lower entropy, causing the loss: $I = h(Y) - h(Z)$ and $h(Z)$ does not change.' : 'La salida $Y$ de esta entrada tiene la misma varianza que la gaussiana (línea discontinua) pero menos entropía, y de ahí viene la pérdida: $I = h(Y) - h(Z)$ y $h(Z)$ no cambia.' };

  const reset = () => {
    setKind('pam4');
    setDb(12);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Change input and SNR. All inputs have the same power; only their shape changes." : "Cambia la entrada y la SNR. Todas tienen la misma potencia; solo cambia su forma."}
      controls={
        <>
          <Segmented label={en ? "Input X distribution" : "Distribución de la entrada X"} value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.value, label: label(k.value) }))} />
          <Slider label={en ? "SNR, in dB" : "SNR, en dB"} value={db} min={DB0} max={DB1} step={0.5} onChange={setDb} format={(v) => `${num(v, 1)} dB`} color={color} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Power ratio $P/N$" : "Razón de potencias $P/N$"} value={num(snr, 2)} />
          <Readout label={en ? "$I(X;Y)$ for this input" : "$I(X;Y)$ con esta entrada"} value={`${num(I, 3)} bits`} color={color} emphasis />
          <Readout label={en ? "Capacity $\\frac12\\log_2(1 + P/N)$" : "Capacidad $\\frac12\\log_2(1 + P/N)$"} value={`${num(C, 3)} bits`} emphasis />
          <Readout label={en ? "Gap $C - I$" : "Brecha $C - I$"} value={`${num(Math.max(0, C - I), 3)} bits`} />
          <Readout label={en ? "Power a Gaussian would save" : "Potencia que ahorraría una gaussiana"} value={kind === 'gauss' ? '0 dB' : `${num(Math.max(0, saving), 2)} dB`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-xr, xr]} y={[0, ymax]} equal={false} height={narrow ? 250 : 330} grid="major" ticks={false} margin={{ left: 14, bottom: 32, top: 10, right: 12 }} xLabel={en ? "value" : "valor"} yLabel={en ? "density" : "densidad"} ariaLabel={en ? "Input, channel output and Gaussian of equal variance" : "Entrada, salida del canal y gaussiana de la misma varianza"}>
            <FunctionGraph f={(y) => phi(y / sy) / sy} color="var(--ink-2)" width={1.75} dashed samples={300} />
            <FunctionGraph f={(y) => pdfY(comps, 1, y)} color="var(--viz-2)" width={3} samples={400} />
            {kind === 'gauss' || kind === 'unif' ? (
              <FunctionGraph f={(x) => pdfC(comps, x)} color={color} width={2.25} samples={400} />
            ) : (
              comps.map((c, i) => (
                <g key={i}>
                  <Segment from={[c.m, 0]} to={[c.m, ymax * 0.62]} color={color} width={2.5} />
                  <PointMark at={[c.m, ymax * 0.62]} color={color} r={5} />
                </g>
              ))
            )}
            <Label at={[Math.sqrt(snr), 0]} text="+√P" offset={[0, 14]} color="var(--ink-2)" size={12} />
            <Label at={[-Math.sqrt(snr), 0]} text="−√P" offset={[0, 14]} color="var(--ink-2)" size={12} />
            <Segment from={[Math.sqrt(snr), 0]} to={[Math.sqrt(snr), ymax * 0.05]} color="var(--ink-2)" width={1.5} />
            <Segment from={[-Math.sqrt(snr), 0]} to={[-Math.sqrt(snr), ymax * 0.05]} color="var(--ink-2)" width={1.5} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[DB0, DB1]} y={[0, 5.4]} equal={false} height={narrow ? 250 : 330} grid="major" xStep={5} yStep={1} margin={{ left: 40, bottom: 32, top: 10, right: 12 }} xLabel="SNR (dB)" yLabel={en ? "bits per use" : "bits por uso"} ariaLabel={en ? "Mutual information versus signal-to-noise ratio for each input distribution" : "Información mutua frente a la relación señal-ruido para cada distribución de entrada"}>
            {KINDS.filter((k) => k.value !== 'gauss').map((k) => (
              <Curve key={k.value} points={curves[k.value]} color={k.color} width={k.value === kind ? 3 : 1.75} opacity={k.value === kind ? 1 : 0.55} />
            ))}
            <Curve points={curves.gauss} color="var(--ink)" width={k_w(kind)} />
            <Segment from={[db, 0]} to={[db, 5.4]} color="var(--ink-3)" width={1} dashed />
            <PointMark at={[db, I]} color={color} r={6} />
            <PointMark at={[db, C]} color="var(--ink)" r={4.5} hollow />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'capacity (Gaussian input)' : 'capacidad (entrada gaussiana)', color: 'var(--ink)', kind: 'line' },
            ...KINDS.filter((k) => k.value !== 'gauss').map((k) => ({ label: label(k.value).toLowerCase(), color: k.color, kind: 'line' as const })),
            { label: en ? 'output $Y$' : 'salida $Y$', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'Gaussian of equal variance' : 'gaussiana de igual varianza', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}

const k_w = (k: InputKind) => (k === 'gauss' ? 3.5 : 2.5);
