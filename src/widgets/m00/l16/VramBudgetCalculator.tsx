import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Select, Readout, Callout, RichText, Legend, Button, ControlGroup } from '@/widgets/kit';
import { budgetTransformer, budgetParams, gptParams, fmtGiB, fmtCount, GiB, MiB, r2, useWidth, num, type Precision, type OptKind, type Budget, type TransformerCfg } from './lib';

/**
 * Interactivo 2 de m00-l16: ¿cabe en 8 GB?
 * Pregunta: ¿cuánta memoria necesita un paso de entrenamiento y qué palanca la reduce más?
 * El lector elige un transformer (capas, dimensión, contexto) o fija el número de parámetros, el lote, la precisión
 * y el optimizador. Una barra apilada suma pesos, gradientes, estado del optimizador, copias de 16 bits, activaciones
 * guardadas y espacio de trabajo del backward frente a los 8 GiB de la RTX 4060, y una lista ordena las palancas por
 * memoria liberada. Los coeficientes de activaciones son los medidos con hooks en el laboratorio de la lección.
 */

type Mode = 'gpt' | 'params';
type PresetKey = 'nano' | 'gpt2' | 'gpt2m' | 'gpt2l' | 'custom';
const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; cfg: TransformerCfg; b: number }> = {
  nano: { label: 'nanoGPT Shakespeare (10.7 M)', cfg: { L: 6, h: 384, a: 6, s: 256, V: 65 }, b: 64 },
  gpt2: { label: 'GPT-2 small (124 M)', cfg: { L: 12, h: 768, a: 12, s: 1024, V: 50257 }, b: 8 },
  gpt2m: { label: 'GPT-2 medium (355 M)', cfg: { L: 24, h: 1024, a: 16, s: 1024, V: 50257 }, b: 4 },
  gpt2l: { label: 'GPT-2 large (774 M)', cfg: { L: 36, h: 1280, a: 20, s: 1024, V: 50257 }, b: 1 },
};

const SEG = [
  { key: 'weights', label: 'pesos', englishLabel: 'weights', color: 'var(--viz-1)' },
  { key: 'grads', label: 'gradientes', englishLabel: 'gradients', color: 'var(--viz-3)' },
  { key: 'optim', label: 'estado del optimizador', englishLabel: 'optimizer state', color: 'var(--viz-7)' },
  { key: 'copies', label: 'copias de 16 bits de los pesos', englishLabel: '16-bit copies of weights', color: 'var(--viz-4)' },
  { key: 'acts', label: 'activaciones guardadas', englishLabel: 'saved activations', color: 'var(--viz-2)' },
  { key: 'work', label: 'trabajo del backward (logits)', englishLabel: 'backward workspace (logits)', color: 'var(--viz-5)' },
] as const;

const PREC: { value: Precision; label: string }[] = [
  { value: 'fp32', label: 'fp32' },
  { value: 'fp16', label: 'AMP fp16' },
  { value: 'bf16', label: 'AMP bf16' },
];
const OPTS: { value: OptKind; label: string }[] = [
  { value: 'sgd', label: 'SGD' },
  { value: 'momentum', label: 'Momentum' },
  { value: 'adam', label: 'Adam' },
];
const CTX = [128, 256, 512, 1024, 2048, 4096];

interface Cfg {
  mode: Mode;
  preset: PresetKey;
  t: TransformerCfg;
  logP: number;
  actMiB: number;
  b: number;
  prec: Precision;
  opt: OptKind;
  sdpa: boolean;
  ckpt: boolean;
}

const DEF: Cfg = { mode: 'gpt', preset: 'gpt2', t: PRESETS.gpt2.cfg, logP: 8.5, actMiB: 40, b: 8, prec: 'fp32', opt: 'adam', sdpa: false, ckpt: false };

function compute(c: Cfg): Budget {
  if (c.mode === 'params') return budgetParams(10 ** c.logP, c.actMiB * MiB, c.b, c.prec, c.opt);
  const B = budgetTransformer(c.t, c.b, c.prec, c.opt, c.sdpa);
  if (!c.ckpt) return B;
  // checkpointing: se guarda solo la entrada de cada bloque (flujo residual, fp32) y se recalcula un bloque a la vez
  const full = budgetTransformer({ ...c.t, L: 1 }, c.b, c.prec, c.opt, c.sdpa);
  const head = (c.prec === 'fp32' ? 4 : 6) * c.b * c.t.s * c.t.V;
  const oneLayer = full.acts - head;
  const acts = c.t.L * 4 * c.b * c.t.s * c.t.h + oneLayer + head;
  return { ...B, acts, total: B.total - B.acts + acts };
}

export default function VramBudgetCalculator({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [c, setC] = useState<Cfg>(DEF);
  const [others, setOthers] = useState(1.0);
  const [ref, W] = useWidth<HTMLDivElement>(640);
  const set = (p: Partial<Cfg>) => setC((o) => ({ ...o, ...p }));
  const setT = (p: Partial<TransformerCfg>) => setC((o) => ({ ...o, preset: 'custom', t: { ...o.t, ...p, a: Math.max(1, Math.round((p.h ?? o.t.h) / 64)) } }));

  const B = useMemo(() => compute(c), [c]);
  const P = c.mode === 'params' ? 10 ** c.logP : gptParams(c.t).P;
  const cap = 8 * GiB;
  const avail = cap - others * GiB;
  const fits = B.total <= avail;
  const fixed = compute({ ...c, b: 0 }).total;
  const perSample = compute({ ...c, b: 1 }).total - fixed;
  const bMax = perSample > 0 ? Math.floor((avail - fixed) / perSample) : Infinity;

  // palancas
  const levers = useMemo(() => {
    const out: { label: string; next: Partial<Cfg>; saved: number }[] = [];
    const tryL = (label: string, next: Partial<Cfg>) => out.push({ label, next, saved: B.total - compute({ ...c, ...next }).total });
    if (c.b > 1) tryL((en ? "Halve the batch and use gradient accumulation to keep the effective batch size" : 'Lote a la mitad (con acumulación de gradientes, mismo lote efectivo)'), { b: Math.max(1, Math.floor(c.b / 2)) });
    if (c.prec === 'fp32') tryL((en ? "Mixed precision with bf16 autocast" : 'Precisión mixta con autocast en bf16'), { prec: 'bf16' });
    if (c.mode === 'gpt' && !c.sdpa) tryL((en ? "Memory-efficient attention (SDPA)" : 'Atención eficiente (SDPA)'), { sdpa: true });
    if (c.opt === 'adam') tryL((en ? "Momentum SGD instead of Adam" : 'SGD con momentum en lugar de Adam'), { opt: 'momentum' });
    if (c.mode === 'gpt' && !c.ckpt) tryL((en ? "Activation checkpointing (m21)" : 'Checkpointing de activaciones (m21)'), { ckpt: true });
    if (c.mode === 'gpt' && c.t.s > 128) tryL((en ? "Halve the context length" : 'Contexto a la mitad'), { t: { ...c.t, s: c.t.s / 2 }, preset: 'custom' });
    return out.sort((a, b) => b.saved - a.saved);
  }, [B.total, c, en]);

  // geometría de la barra
  const PL = 8;
  const PR = 8;
  const iw = Math.max(200, W - PL - PR);
  const maxB = Math.max(cap, B.total + others * GiB) * 1.04;
  const X = (b: number) => r2(PL + (b / maxB) * iw);
  const BY = 30;
  const BH = 46;
  let acc = others * GiB;
  const parts = SEG.map((s) => {
    const v = B[s.key];
    const p = { ...s, x0: acc, v };
    acc += v;
    return p;
  });

  const ampNote = c.prec !== 'fp32';
  const status = fits
    ? { tone: 'good' as const, text: en ? `Fits with ${fmtGiB(avail - B.total)} to spare. ${Number.isFinite(bMax) ? `The largest batch with these settings is ${bMax}.` : ""}` : `Cabe, con un margen de ${fmtGiB(avail - B.total)}. ${Number.isFinite(bMax) ? `El lote máximo con esta configuración es ${bMax}.` : ''}` }
    : {
        tone: 'warn' as const,
        text: (en ? `Exceeds the budget by ${fmtGiB(B.total - avail)}. On Linux this can raise an \`OutOfMemoryError\`. On Windows, the default driver policy can spill into system RAM over PCIe, allowing training to continue with accesses to that memory around 20 times slower.` : `No cabe: faltan ${fmtGiB(B.total - avail)}. En Linux verías un \`OutOfMemoryError\`; en Windows, con la política del driver por defecto, lo que sobra se desborda a la RAM por PCIe y el entrenamiento sigue, pero unas 20 veces más despacio en los accesos a esa memoria.`),
      };

  return (
    <Widget locale={locale}
      onReset={() => {
        setC(DEF);
        setOthers(1.0);
      }}
      hint={en ? "Change precision and see which bars move. Select Apply to try an option." : "Cambia de precisión y mira qué barras se mueven. Pulsa una palanca para aplicarla."}
      controls={
        <>
          <Segmented
            label={en ? "Model" : "Modelo"}
            value={c.mode}
            options={[
              { value: 'gpt', label: 'Transformer' },
              { value: 'params', label: (en ? "Parameter count only" : 'Solo parámetros') },
            ]}
            onChange={(m) => set({ mode: m })}
          />
          {c.mode === 'gpt' ? (
            <ControlGroup title={en ? "Transformer (tied weights)" : "Transformer (pesos atados)"}>
              <Select
                label={en ? "Configuration" : "Configuración"}
                value={c.preset}
                options={[...(Object.keys(PRESETS) as Exclude<PresetKey, 'custom'>[]).map((k) => ({ value: k as PresetKey, label: PRESETS[k].label })), { value: 'custom', label: (en ? "Custom" : 'Personalizada') }]}
                onChange={(k) => {
                  if (k === 'custom') return set({ preset: 'custom' });
                  set({ preset: k, t: PRESETS[k].cfg, b: PRESETS[k].b });
                }}
              />
              <Slider label={en ? "Layers $L$" : "Capas $L$"} value={c.t.L} min={1} max={48} step={1} onChange={(v) => setT({ L: v })} format={(v) => String(v)} />
              <Slider label={en ? "Width $h$" : "Dimensión $h$"} value={c.t.h} min={128} max={2048} step={64} onChange={(v) => setT({ h: v })} format={(v) => `${v} (${Math.max(1, Math.round(v / 64))} ${en ? "heads" : "cabezas"})`} />
              <Slider label={en ? "Context $s$" : "Contexto $s$"} value={CTX.indexOf(c.t.s) < 0 ? 3 : CTX.indexOf(c.t.s)} min={0} max={CTX.length - 1} step={1} onChange={(i) => setT({ s: CTX[i] })} format={(i) => String(CTX[i])} />
            </ControlGroup>
          ) : (
            <ControlGroup title={en ? "Generic model" : "Modelo genérico"}>
              <Slider label={en ? "Parameters" : "Parámetros"} value={c.logP} min={6} max={9.5} step={0.05} onChange={(v) => set({ logP: v })} format={(v) => fmtCount(10 ** v)} />
              <Slider label={en ? "Activations per example (fp32)" : "Activaciones por ejemplo (fp32)"} value={c.actMiB} min={0} max={400} step={5} onChange={(v) => set({ actMiB: v })} format={(v) => `${v} MiB`} color="var(--viz-2)" />
            </ControlGroup>
          )}
          <Slider label={en ? "Batch $b$" : "Lote $b$"} value={c.b} min={1} max={128} step={1} onChange={(v) => set({ b: v })} format={(v) => String(v)} />
          <Segmented label={en ? "Precision" : "Precisión"} value={c.prec} options={PREC} onChange={(p) => set({ prec: p })} />
          <Segmented label={en ? "Optimizer" : "Optimizador"} value={c.opt} options={OPTS} onChange={(o) => set({ opt: o })} />
          {c.mode === 'gpt' && (
            <>
              <Toggle label={en ? "Memory-efficient attention (SDPA)" : "Atención eficiente (SDPA)"} checked={c.sdpa} onChange={(v) => set({ sdpa: v })} />
              <Toggle label={en ? "Activation checkpointing" : "Checkpointing de activaciones"} checked={c.ckpt} onChange={(v) => set({ ckpt: v })} />
            </>
          )}
          <Slider label={en ? "Used by other processes (desktop, CUDA context)" : "Ocupado por otros (escritorio, contexto CUDA)"} value={others} min={0} max={2} step={0.1} onChange={setOthers} format={(v) => `${num(v, 1)} GiB`} color="var(--ink-3)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Parameters $P$" : "Parámetros $P$"} value={fmtCount(P)} />
          <Readout label={en ? "State per parameter" : "Estado por parámetro"} value={`${4 * (2 + ({ sgd: 0, momentum: 1, adam: 2 } as const)[c.opt])} bytes`} />
          <Readout label={en ? "Activations and workspace" : "Activaciones + trabajo"} value={fmtGiB(B.acts + B.work)} color="var(--viz-2)" />
          <Readout label={en ? "Step total" : "Total del paso"} value={fmtGiB(B.total)} emphasis />
          <Readout label={en ? "Available" : "Disponible"} value={fmtGiB(avail)} />
          <Readout label={en ? "Largest batch that fits" : "Lote máximo que cabe"} value={Number.isFinite(bMax) ? (bMax >= 1 ? String(bMax) : (en ? "none" : 'ninguno')) : (en ? "unlimited" : 'sin límite')} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={BY + BH + 34} viewBox={`0 0 ${W} ${BY + BH + 34}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={(en ? `Memory for one training step: ${fmtGiB(B.total)} versus 8 GiB` : `Memoria de un paso de entrenamiento: ${fmtGiB(B.total)} frente a 8 GiB`)}>
          <text x={PL} y={14} fontSize={12} fontWeight={600} fill="var(--ink-2)">
            {`Memoria de un paso: ${fmtGiB(B.total)} + ${num(others, 1)} GiB ocupados`}
          </text>
          <rect x={PL} y={BY} width={r2(iw)} height={BH} rx={4} fill="var(--surface-2)" />
          {others > 0 && <rect x={X(0)} y={BY} width={r2(X(others * GiB) - X(0))} height={BH} fill="var(--ink-3)" fillOpacity={0.28} />}
          {parts.map((p) =>
            p.v > 0 ? <rect key={p.key} x={X(p.x0)} y={BY} width={r2(Math.max(0.8, X(p.x0 + p.v) - X(p.x0)))} height={BH} fill={p.color} fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={1} /> : null,
          )}
          {/* exceso sobre la capacidad */}
          {B.total + others * GiB > cap && (
            <rect x={X(cap)} y={BY - 3} width={r2(X(B.total + others * GiB) - X(cap))} height={BH + 6} fill="url(#l16-over)" stroke="var(--viz-8)" strokeWidth={1.25} />
          )}
          <defs>
            <pattern id="l16-over" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="7" stroke="var(--viz-8)" strokeWidth={1.6} strokeOpacity={0.45} />
            </pattern>
          </defs>
          <line x1={X(cap)} x2={X(cap)} y1={BY - 10} y2={BY + BH + 10} stroke="var(--ink)" strokeWidth={2} />
          {parts.map((p) =>
            p.v > 0 && X(p.x0 + p.v) - X(p.x0) > 46 ? (
              <text key={`t${p.key}`} x={r2((X(p.x0) + X(p.x0 + p.v)) / 2)} y={BY + BH / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--ink-inverse)" stroke={p.color} strokeWidth={3.5} style={{ paintOrder: 'stroke', pointerEvents: 'none' }}>
                {fmtGiB(p.v, 1)}
              </text>
            ) : null,
          )}
          <text x={X(cap)} y={BY + BH + 24} textAnchor={X(cap) > W - 60 ? 'end' : 'middle'} fontSize={11} fontWeight={600} fill="var(--ink)">
            8 GiB
          </text>
          {[2, 4, 6].map((g) => (
            <g key={g}>
              <line x1={X(g * GiB)} x2={X(g * GiB)} y1={BY + BH} y2={BY + BH + 5} stroke="var(--viz-axis)" />
              <text x={X(g * GiB)} y={BY + BH + 16} textAnchor="middle" fontSize={10} fill="var(--viz-text)">{`${g}`}</text>
            </g>
          ))}
        </svg>
        <Legend
          items={[
            { label: (en ? "other processes and context" : 'otros procesos y contexto'), color: 'var(--ink-3)', kind: 'area' },
            ...SEG.filter((s) => B[s.key] > 0).map((s) => ({ label: `${en ? s.englishLabel : s.label} (${fmtGiB(B[s.key])})`, color: s.color, kind: 'area' as const })),
          ]}
        />
        <div style={{ marginTop: '0.5rem' }}>
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </div>
        {ampNote && (
          <div style={{ marginTop: '0.4rem' }}>
            <Callout tone="info">
              <RichText text={en ? "With autocast, parameters, gradients and Adam state remain float32, so the first three bars stay the same. It adds 16-bit weight copies and changes activation storage. Without SDPA the attention matrix grows because softmax is saved in float32 and also in 16 bits for the next multiplication." : "Con autocast los parámetros, sus gradientes y el estado de Adam siguen en float32: las tres primeras barras no cambian. Aparecen copias de 16 bits de los pesos y cambian las activaciones. Sin SDPA, la matriz de atención crece: softmax se guarda en float32 y además en 16 bits para el producto siguiente."} />
            </Callout>
          </div>
        )}
        <div style={{ marginTop: '0.75rem', font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'Options ranked by memory saved' : 'Palancas, de más a menos memoria liberada'}</div>
        <div style={{ display: 'grid', gap: '0.3rem', marginTop: '0.35rem' }}>
          {levers.map((l) => {
            const frac = Math.max(0, Math.min(1, l.saved / Math.max(1, B.total)));
            return (
              <div key={l.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '0.5rem', alignItems: 'center', minWidth: 0 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ink)', lineHeight: 1.3 }}>
                    <RichText text={l.label} />
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: 'var(--surface-2)', marginTop: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${(frac * 100).toFixed(1)}%`, height: '100%', background: l.saved >= 0 ? 'var(--viz-3)' : 'var(--viz-8)' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: l.saved >= 0 ? 'var(--ink-2)' : 'var(--viz-8)', minWidth: '5.6rem', textAlign: 'right' }}>
                    {l.saved >= 0 ? `−${fmtGiB(l.saved)}` : `+${fmtGiB(-l.saved)}`}
                  </span>
                  <Button onClick={() => set(l.next)}>{en ? 'Apply' : 'Aplicar'}</Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Widget>
  );
}
