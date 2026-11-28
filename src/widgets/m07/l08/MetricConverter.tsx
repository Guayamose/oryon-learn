import { useState } from 'react';
import { Widget, Slider, Segmented, Select, Readout, Callout, RichText, Legend, ControlGroup, useWidth, useNarrow } from '@/widgets/kit';
import { num, r2, bytesLabel } from './lib';

/*
  Interactivo 3 de m07-l08: conversor de métricas de compresión.
  Pregunta: ¿qué dice realmente la pérdida de un LM sobre cuánto comprime, y qué cambia el tokenizador?
  Entradas: pérdida en nats por token, bytes por token, tamaño del modelo, bits por parámetro y tamaño del texto.
  Salidas: perplejidad, bits por byte, tamaño comprimido, tasa bruta y tasa ajustada (con el modelo incluido).
  Arriba, barras de tamaño frente a gzip y xz; abajo, la perplejidad frente a los bytes por token con los bits
  por byte fijos: el mismo compresor puede tener perplejidades muy distintas según cómo trocee el texto.
*/

const LN2 = Math.LN2;
// referencias medidas en el texto de prueba de WikiText-2 (1 287 656 bytes): gzip -9 y xz -9e
const GZIP_BPB = 2.762;
const XZ_BPB = 2.285;

type PresetKey = 'libre' | 'es' | 'en' | 'chars';
const PRESETS: Record<Exclude<PresetKey, 'libre'>, { label: string; L: number; b: number; logN: number }> = {
  es: { label: 'Qwen2.5-0.5B, texto en español', L: 3.0044, b: 3.7188, logN: Math.log10(4.94e8) },
  en: { label: 'Qwen2.5-0.5B, el mismo texto en inglés', L: 3.3137, b: 4.2208, logN: Math.log10(4.94e8) },
  chars: { label: 'Mismos bits por byte, un token por byte', L: 0.8081, b: 1, logN: Math.log10(4.94e8) },
};

function paramsLabel(N: number, en: boolean): string {
  if (N >= 1e12) return `${num(N / 1e12, 1)} ${en ? 'trillion' : 'billones'}`;
  if (N >= 1e9) return `${num(N / 1e9, N >= 1e10 ? 0 : 1)} ${en ? 'billion' : 'mil millones'}`;
  return `${num(N / 1e6, 0)} ${en ? 'million' : 'millones'}`;
}

export default function MetricConverter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState<PresetKey>('es');
  const [L, setL] = useState(PRESETS.es.L);
  const [b, setB] = useState(PRESETS.es.b);
  const [logN, setLogN] = useState(PRESETS.es.logN);
  const [wbits, setWbits] = useState<'32' | '16' | '8' | '4'>('16');
  const [logD, setLogD] = useState(9);
  const [ref, width] = useWidth<HTMLDivElement>(560);

  const apply = (k: PresetKey) => {
    setPreset(k);
    if (k === 'libre') return;
    setL(PRESETS[k].L);
    setB(PRESETS[k].b);
    setLogN(PRESETS[k].logN);
  };
  const reset = () => {
    apply('es');
    setWbits('16');
    setLogD(9);
  };

  const bitsTok = L / LN2;
  const ppl = Math.exp(L);
  const bpb = L / (LN2 * b);
  const N = 10 ** logN;
  const D = 10 ** logD;
  const payload = (D * bpb) / 8; // bytes
  const modelBytes = (N * Number(wbits)) / 8;
  const rawRate = bpb / 8;
  const adjRate = (payload + modelBytes) / D;
  const gz = (D * GZIP_BPB) / 8;
  const xz = (D * XZ_BPB) / 8;
  const breakEven = bpb < XZ_BPB ? modelBytes / ((XZ_BPB - bpb) / 8) : Infinity;
  const pplBytes = 2 ** bpb; // perplejidad por byte (un token por byte)

  /* ---------------- barras de tamaño ---------------- */
  const W = Math.max(280, width);
  const labelW = narrow ? 92 : 132;
  const valueW = narrow ? 64 : 78;
  const barX = labelW + 6;
  const barW = W - barX - valueW;
  const rows: { label: string; parts: { v: number; color: string }[]; total: number }[] = [
    { label: en ? 'Uncompressed' : 'Sin comprimir', parts: [{ v: D, color: 'var(--ink-3)' }], total: D },
    { label: 'gzip -9', parts: [{ v: gz, color: 'var(--viz-4)' }], total: gz },
    { label: 'xz -9e', parts: [{ v: xz, color: 'var(--viz-6)' }], total: xz },
    { label: en ? 'LM: message' : 'LM: mensaje', parts: [{ v: payload, color: 'var(--viz-1)' }], total: payload },
    {
      label: en ? 'LM + model' : 'LM + modelo',
      parts: [
        { v: payload, color: 'var(--viz-1)' },
        { v: modelBytes, color: 'var(--viz-8)' },
      ],
      total: payload + modelBytes,
    },
  ];
  const vmax = Math.max(...rows.map((r) => r.total));
  const rowH = 30;
  const barsH = rows.length * rowH + 8;

  /* ---------------- perplejidad frente a bytes por token ---------------- */
  const cH = narrow ? 190 : 210;
  const m = { l: 44, r: 14, t: 14, b: 34 };
  const pw = W - m.l - m.r;
  const ph = cH - m.t - m.b;
  const bMin = 1;
  const bMax = 6;
  const yTop = Math.max(2, Math.ceil(Math.log10(2 ** (bpb * bMax)) + 0.01));
  const sx = (x: number) => r2(m.l + ((x - bMin) / (bMax - bMin)) * pw);
  const sy = (lg: number) => r2(m.t + ph - (lg / yTop) * ph);
  const curve: string[] = [];
  for (let i = 0; i <= 100; i++) {
    const x = bMin + ((bMax - bMin) * i) / 100;
    curve.push(`${i ? 'L' : 'M'}${sx(x)},${sy(Math.min(yTop, bpb * x * Math.log10(2)))}`);
  }
  const yTicks = Array.from({ length: yTop + 1 }, (_, i) => i).filter((i) => yTop <= 6 || i % 2 === 0);
  const px = sx(b);
  const py = sy(Math.min(yTop, Math.log10(ppl)));

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Choose a measured model or change loss and bytes per token. Notice which readings change when only the tokenizer changes.' : 'Elige un modelo medido o mueve la pérdida y los bytes por token. Fíjate en qué lecturas cambian al cambiar solo el tokenizador.'}
      controls={
        <>
          <Select
            label={en ? 'Starting point' : 'Punto de partida'}
            value={preset}
            options={[
              { value: 'es', label: en ? 'Qwen2.5-0.5B, Spanish text' : PRESETS.es.label },
              { value: 'en', label: en ? 'Qwen2.5-0.5B, the same text in English' : PRESETS.en.label },
              { value: 'chars', label: en ? 'Same bits per byte, one token per byte' : PRESETS.chars.label },
              { value: 'libre', label: en ? 'Custom settings' : 'Ajuste libre' },
            ]}
            onChange={apply}
          />
          <ControlGroup title={en ? 'Model' : 'El modelo'}>
            <Slider
              label={en ? 'Loss (nats per token)' : 'Pérdida (nats por token)'}
              value={L}
              min={0.2}
              max={6}
              step={0.01}
              onChange={(v) => {
                setL(v);
                setPreset('libre');
              }}
              format={(v) => num(v, 3)}
            />
            <Slider
              label={en ? 'Bytes per token' : 'Bytes por token'}
              value={b}
              min={1}
              max={6}
              step={0.01}
              onChange={(v) => {
                setB(v);
                setPreset('libre');
              }}
              format={(v) => num(v, 2)}
            />
            <Slider label={en ? 'Parameters' : 'Parámetros'} value={logN} min={6} max={12} step={0.01} onChange={setLogN} format={(v) => paramsLabel(10 ** v, en)} />
            <Segmented
              label={en ? 'Bits per parameter' : 'Bits por parámetro'}
              value={wbits}
              options={[
                { value: '32', label: '32' },
                { value: '16', label: '16' },
                { value: '8', label: '8' },
                { value: '4', label: '4' },
              ]}
              onChange={setWbits}
            />
          </ControlGroup>
          <ControlGroup title={en ? 'Text' : 'El texto'}>
            <Slider label={en ? 'Size to compress' : 'Tamaño a comprimir'} value={logD} min={6} max={13} step={0.05} onChange={setLogD} format={(v) => bytesLabel(10 ** v)} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Bits per token' : 'Bits por token'} value={num(bitsTok, 3)} />
          <Readout label={en ? 'Perplexity per token' : 'Perplejidad por token'} value={num(ppl, ppl < 100 ? 2 : 0)} />
          <Readout label={en ? 'Bits per byte' : 'Bits por byte'} value={num(bpb, 3)} emphasis />
          <Readout label={en ? 'Raw rate' : 'Tasa bruta'} value={`${num(100 * rawRate, 1)} %`} />
          <Readout label={en ? 'Adjusted rate (including model)' : 'Tasa ajustada (con el modelo)'} value={`${num(100 * adjRate, adjRate < 10 ? 1 : 0)} %`} emphasis />
          <Readout label={en ? 'Beats xz above' : 'Supera a xz a partir de'} value={Number.isFinite(breakEven) ? bytesLabel(breakEven) : (en ? 'never' : 'nunca')} />
          {adjRate > 1 ? (
            <Callout tone="warn">
              <RichText text={en ? 'Including the model, the compressed file is larger than the original: the LM pays off only when the text is much larger than its parameters.' : 'Con el modelo incluido, el «archivo comprimido» ocupa más que el original: el LM solo compensa cuando el texto es mucho mayor que sus parámetros.'} />
            </Callout>
          ) : adjRate > XZ_BPB / 8 ? (
            <Callout tone="info">
              <RichText text={en ? 'The message is small, but including the model still loses to xz.' : 'El mensaje es pequeño, pero sumando el modelo todavía pierde frente a xz.'} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? 'Even including the model, it beats gzip and xz for this amount of text.' : 'Aun contando el modelo, gana a gzip y a xz con este volumen de texto.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.1rem' }}>
          <RichText text={en ? `Compressed size of ${bytesLabel(D)} of text (gzip and xz: rates measured on WikiText-2)` : `Tamaño de ${bytesLabel(D)} de texto tras comprimirlo (gzip y xz: tasas medidas en WikiText-2)`} />
        </div>
        <svg width={W} height={barsH} viewBox={`0 0 ${W} ${barsH}`} role="img" aria-label={en ? 'Compressed sizes by method' : 'Tamaños comprimidos con cada método'} style={{ display: 'block', maxWidth: '100%' }}>
          {rows.map((row, i) => {
            const y = 4 + i * rowH;
            let x = barX;
            return (
              <g key={row.label}>
                <text x={labelW} y={r2(y + 13)} textAnchor="end" dominantBaseline="middle" style={{ font: '500 12px var(--font-sans)', fill: 'var(--ink-2)' }}>
                  {row.label}
                </text>
                <rect x={barX} y={y + 3} width={r2(barW)} height={20} rx={3} fill="var(--surface-sunken)" />
                {row.parts.map((p, k) => {
                  const w = Math.max(p.v > 0 ? 1 : 0, (p.v / vmax) * barW);
                  const el = <rect key={k} x={r2(x)} y={y + 3} width={r2(w)} height={20} rx={k === 0 ? 3 : 0} fill={p.color} opacity={0.9} />;
                  x += w;
                  return el;
                })}
                <text x={W - 2} y={r2(y + 13)} textAnchor="end" dominantBaseline="middle" style={{ font: '600 12px var(--font-mono)', fill: 'var(--ink)' }}>
                  {bytesLabel(row.total)}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'LM-encoded message' : 'mensaje codificado por el LM', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? `parameters (${wbits} bits each)` : `parámetros (${wbits} bits cada uno)`, color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.75rem 0 0.25rem 0.1rem' }}>
          <RichText text={en ? `Perplexity for a model with ${num(bpb, 3)} bits per byte versus bytes per token` : `Perplejidad que tendría un modelo con ${num(bpb, 3)} bits por byte según los bytes por token`} />
        </div>
        <svg width={W} height={cH} viewBox={`0 0 ${W} ${cH}`} role="img" aria-label={en ? 'Perplexity versus bytes per token at fixed bits per byte' : 'Perplejidad frente a bytes por token con bits por byte fijos'} style={{ display: 'block', maxWidth: '100%' }}>
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 6} y={sy(t)} textAnchor="end" dominantBaseline="middle" style={{ font: '400 11px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {t <= 3 ? String(10 ** t) : `1e${t}`}
              </text>
            </g>
          ))}
          {[1, 2, 3, 4, 5, 6].map((t) => (
            <text key={t} x={sx(t)} y={cH - m.b + 16} textAnchor="middle" style={{ font: '400 11px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {t}
            </text>
          ))}
          <text x={r2(m.l + pw / 2)} y={cH - 4} textAnchor="middle" style={{ font: '500 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'bytes per token' : 'bytes por token'}
          </text>
          <line x1={m.l} x2={W - m.r} y1={sy(0)} y2={sy(0)} stroke="var(--viz-axis)" strokeWidth={1.25} />
          <path d={curve.join('')} fill="none" stroke="var(--viz-1)" strokeWidth={2.25} />
          <circle cx={sx(1)} cy={sy(Math.log10(pplBytes))} r={4.5} fill="var(--surface)" stroke="var(--viz-1)" strokeWidth={2} />
          <text x={sx(1) + 8} y={sy(Math.log10(pplBytes)) + 16} style={{ font: '500 11px var(--font-sans)', fill: 'var(--ink-2)', stroke: 'var(--surface)', strokeWidth: 3, paintOrder: 'stroke' }}>
            {en ? `one token per byte: ${num(pplBytes, 2)}` : `un token por byte: ${num(pplBytes, 2)}`}
          </text>
          <line x1={px} x2={px} y1={sy(0)} y2={py} stroke="var(--viz-1)" strokeDasharray="3 3" strokeWidth={1} opacity={0.6} />
          <circle cx={px} cy={py} r={6} fill="var(--viz-1)" stroke="var(--surface)" strokeWidth={2} />
          <text x={px > W - 150 ? px - 10 : px + 10} y={py + (py < m.t + 30 ? 18 : -12)} textAnchor={px > W - 150 ? 'end' : 'start'} style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)', stroke: 'var(--surface)', strokeWidth: 3, paintOrder: 'stroke' }}>
            {en ? `your model: ${num(ppl, ppl < 100 ? 1 : 0)}` : `tu modelo: ${num(ppl, ppl < 100 ? 1 : 0)}`}
          </text>
        </svg>
      </div>
    </Widget>
  );
}
