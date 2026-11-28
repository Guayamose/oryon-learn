import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Readout, LineChart, Player, useStepper, num, type Series } from '@/widgets/kit';
import data from './active-data.json';

/** Reproduce mediciones reales de un VAE con decodificador autorregresivo. */
export default function ActiveUnits({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [anneal, setAnneal] = useState(false);
  const [free, setFree] = useState(false);
  const run = data.results.find((r) => r.anneal === anneal && r.free === free)!;
  const stepper = useStepper(run.epochs.length, { interval: 160, startAtEnd: true });
  const epoch = run.epochs[stepper.step];
  const active = epoch.mean_variance.filter((v) => v > data.active_threshold).length;
  const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
  const series: Series[] = colors.map((color, j) => ({
    name: `${en ? "Latent " : "Latente "}${j + 1}`,
    color,
    points: run.epochs.map((item) => [item.epoch, item.kl[j]] as [number, number]),
  }));
  const maxKl = Math.max(0.05, ...data.results.flatMap((result) => result.epochs.flatMap((item) => item.kl)));
  const minKl = Math.min(...data.results.flatMap((result) => result.epochs.flatMap((item) => item.kl)));
  const resetTrace = () => { stepper.setPlaying(false); stepper.setStep(0); };
  return <Widget locale={locale}
    layout="bottom"
    hint={tr("Cambia las dos opciones y recorre las épocas. Compara cada KL con la varianza de la media del codificador.")}
    onReset={() => { setAnneal(false); setFree(false); stepper.setPlaying(false); stepper.setStep(data.epochs - 1); }}
    controls={<>
      <Toggle label={tr("Recocido del peso KL")} checked={anneal} onChange={(v) => { setAnneal(v); resetTrace(); }} />
      <Toggle label="Free bits" checked={free} onChange={(v) => { setFree(v); resetTrace(); }} />
    </>}
    readouts={<>
      <Readout label={tr("Época")} value={`${epoch.epoch} / ${data.epochs}`} />
      <Readout label={tr("Peso actual de KL")} value={num(epoch.beta, 2)} />
      <Readout label={tr("Unidades activas")} value={`${active} / ${data.latent_dim}`} emphasis />
      {epoch.kl.map((v, j) => <Readout key={j} label={`${en ? "KL of dimension " : "KL de la dimensión "}${j + 1}`} value={`${num(v, 5)} nats`} color={colors[j]} />)}
    </>}
  >
    <LineChart series={series} x={{ label: tr("Época"), domain: [1, data.epochs] }}
      y={{ label: tr("KL de test (nats, log)"), domain: [minKl / 2, maxKl * 2], log: true }} marker={epoch.epoch} height={260} hover={false} />
    <div style={{ marginTop: '0.4rem' }}>
      <Player locale={locale} stepper={stepper} label={(n) => `${n + 1}/${data.epochs}`} />
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {"\n      "}{tr("Ejecución corta en")}{" "}{data.train_count} {" "}{tr("dígitos binarizados 8×8 y evaluación en")}{" "}{data.test_count} {" "}{tr("imágenes separadas. Para inducir el fallo se usa un β final de")}{" "}{data.target_beta}{""}{tr(": es una penalización reforzada, no el objetivo VAE estándar de β = 1. Cada curva es la KL por dimensión sobre test, en escala logarítmica común. Una unidad se cuenta activa cuando la varianza de sus medias en test supera")}{" "}{data.active_threshold}{""}{tr("; no se decide usando un umbral de KL. Free bits usa")}{" "}{data.free_nats} {" "}{tr("nats por dimensión en el objetivo de entrenamiento. El recocido sube el peso de KL durante")}{" "}{data.anneal_epochs} {" "}{tr("épocas. Una sola semilla no garantiza que un remedio evite el colapso.")}{"\n    "}</p>
  </Widget>;
}
