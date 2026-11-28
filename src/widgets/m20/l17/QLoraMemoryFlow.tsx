import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { fmtBytes, fmtCount, Readout, Segmented, Slider, Toggle, Widget } from '@/widgets/kit';

type Stage = 'storage' | 'forward' | 'backward' | 'update';
const d = 2048, kv = 256, ff = 11008, layers = 36, vocab = 151936;
const base = vocab * d + layers * (2 * d * d + 2 * d * kv + 3 * d * ff + 3 * d + 2 * kv) + d;
const titles: Record<Stage, string> = { storage: 'Almacenar', forward: 'Forward', backward: 'Backward', update: 'Actualizar' };

export default function QLoraMemoryFlow({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [stage, setStage] = useState<Stage>('storage');
  const [rank, setRank] = useState(16);
  const [paged, setPaged] = useState(false);
  const [checkpoint, setCheckpoint] = useState(false);
  const [doubleQuant, setDoubleQuant] = useState(true);
  const blocks = Math.ceil(base / 64);
  const weights = Math.ceil(base / 2);
  const scales = doubleQuant ? blocks + 4 * Math.ceil(blocks / 256) : 4 * blocks;
  const adapted = layers * rank * (2 * (2 * d) + 2 * (d + kv));
  const factors = 4 * adapted, gradients = 4 * adapted, moments = 8 * adapted;
  const subtotal = weights + scales + factors + gradients + moments;
  const parts = [
    { name: tr("Pesos NF4 ideales"), value: weights, color: 'var(--viz-1)' },
    { name: tr("Escalas ideales"), value: scales, color: 'var(--viz-2)' },
    { name: tr("Factores y gradientes"), value: factors + gradients, color: 'var(--viz-3)' },
    { name: tr("Momentos de AdamW"), value: moments, color: 'var(--viz-4)' },
  ];
  const details: Record<Stage, string> = {
    storage: tr("La base se guarda como índices NF4 y constantes de escala. Los factores A y B permanecen entrenables en la precisión elegida por la implementación."),
    forward: tr("Una proyección usa pesos descuantizados para el cálculo y suma la rama LoRA. Algunos kernels fusionan operaciones, por lo que no se presupone que toda la matriz descuantizada exista a la vez."),
    backward: tr("El gradiente atraviesa la operación de la base hacia las activaciones y llega a A y B. Los pesos cuantizados de la base están congelados y no reciben una actualización."),
    update: tr("El optimizador actualiza los factores a partir de sus gradientes y estados. La paginación puede trasladar estados entre GPU y RAM si el sistema y el optimizador lo permiten."),
  };
  const reset = () => { setStage('storage'); setRank(16); setPaged(false); setCheckpoint(false); setDoubleQuant(true); };
  return <Widget locale={locale} layout="bottom" hint={tr("Recorre cada etapa y comprueba qué cambia al activar las técnicas de memoria.")} onReset={reset} controls={<>
    <Segmented label={tr("Etapa")} value={stage} onChange={setStage} options={(['storage', 'forward', 'backward', 'update'] as Stage[]).map(value => ({ value, label: tr(titles[value]) }))} />
    <Slider label={tr("Rango de q, k, v y o")} value={rank} min={1} max={64} step={1} onChange={setRank} format={v => String(v)} />
    <Toggle label={tr("Doble cuantización de escalas")} checked={doubleQuant} onChange={setDoubleQuant} />
    <Toggle label={tr("Optimizador paginado")} checked={paged} onChange={setPaged} />
    <Toggle label={tr("Recomputar activaciones")} checked={checkpoint} onChange={setCheckpoint} />
  </>} readouts={<>
    <Readout label={tr("Base, parámetros aproximados")} value={fmtCount(base)} />
    <Readout label={tr("Factores entrenables")} value={fmtCount(adapted)} />
    <Readout label={tr("Subtotal ideal persistente")} value={fmtBytes(subtotal)} emphasis />
  </>}>
    <p style={{ color: 'var(--ink)', fontWeight: 600 }}>{tr(titles[stage])}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{details[stage]}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem', margin: '.75rem 0' }} aria-label={tr("Recorrido de una capa")}>
      {(['storage', 'forward', 'backward', 'update'] as Stage[]).map(value => <button key={value} type="button" onClick={() => setStage(value)} aria-pressed={stage === value} style={{ border: '1px solid var(--line-strong)', borderRadius: '.35rem', padding: '.4rem .6rem', background: stage === value ? 'var(--viz-1)' : 'var(--surface-2)', color: stage === value ? 'var(--surface)' : 'var(--ink)', font: 'inherit' }}>{tr(titles[value])}</button>)}
    </div>
    <div role="img" aria-label={`${en ? "Ideal persistent subtotal " : "Subtotal persistente ideal "}${fmtBytes(subtotal)}: ${parts.map(p => `${p.name}, ${fmtBytes(p.value)}`).join('; ')}.`} style={{ display: 'flex', width: '100%', height: 30, border: '1px solid var(--line-strong)', background: 'var(--viz-surface)' }}>
      {parts.map(p => <div key={p.name} style={{ width: `${100 * p.value / subtotal}%`, background: p.color }} />)}
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem', marginTop: '.5rem', fontSize: 'var(--text-sm)' }}>{parts.map(p => <span key={p.name}><span aria-hidden="true" style={{ color: p.color }}>● </span>{p.name}: {fmtBytes(p.value)}</span>)}</div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{paged ? tr("Paginación activada: el tamaño total de los estados no cambia; su residencia y el pico de VRAM dependen de las transferencias y de la presión de memoria.") : tr("Paginación desactivada: los estados se contabilizan completos; su ubicación real depende del optimizador y del dispositivo.")} {checkpoint ? tr("La recomputación puede reducir activaciones guardadas a cambio de cálculo adicional; no se ha supuesto un porcentaje fijo.") : tr("Sin recomputación en este escenario, el consumo de activaciones depende de la implementación y de la secuencia.")}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Ejemplo explícito: geometría de Qwen2.5-3B, embeddings ligados, LoRA en q/k/v/o y factores y estados en 32 bits. El subtotal asigna idealmente 4 bits a todos los pesos, una escala por 64 y, con doble cuantización, una escala secundaria por 256 escalas. No incluye capas no cuantizadas, offset, buffers, activaciones, fragmentación ni transferencias; no es una medición ni garantiza que quepa.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Fuentes:")}{" "}<a href="https://arxiv.org/html/2305.14314">{""}{tr("QLoRA, secciones 2 y 3")}{""}</a> {" "}{tr("y")}{" "}<a href="https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/config.json">{""}{tr("configuración Qwen2.5-3B")}{""}</a>.</p>
  </Widget>;
}
