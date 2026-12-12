import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, LineChart, Slider, Toggle, Segmented, Readout, Callout, RichText } from '@/widgets/kit';
import { runSiamese, diagnose, effRank, num, panelTitle, DIR_COLORS, SIAM_X, type SiamCfg } from './lib';

/*
  Interactivo «Laboratorio de colapso» de m12-l23.
  Pregunta: ¿qué combinación de predictor, stop-gradient, media móvil y weight decay evita el colapso sin negativos?
  Modelo siamés lineal de Tian, Chen y Ganguli (2021) con gradientes esperados exactos (ver runSiamese en lib.ts):
  datos con varianzas 2, 1.5, 1, 0.7, 0.45 y 0.3 en seis direcciones, aumento = ruido isótropo de varianza σ².
  Se dibujan las seis desviaciones típicas de la representación (raíz de los autovalores de W X Wᵀ) y la pérdida.
  Es el mismo modelo y la misma inicialización que la celda de Python de la lección.
*/

type Preset = 'byol' | 'simsiam' | 'nopred' | 'nosg' | 'custom';
const PRESETS: Record<Exclude<Preset, 'custom'>, SiamCfg> = {
  byol: { pred: true, sg: true, ema: true, eta: 0.01, ap: 1, s2: 0.5 },
  simsiam: { pred: true, sg: true, ema: false, eta: 0.01, ap: 1, s2: 0.5 },
  nopred: { pred: false, sg: true, ema: true, eta: 0.01, ap: 1, s2: 0.5 },
  nosg: { pred: true, sg: false, ema: false, eta: 0.01, ap: 1, s2: 0.5 },
};
const INIT: Preset = 'nopred';
const FLOOR = 1e-4;

export default function CollapseLab({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>(INIT);
  const [cfg, setCfg] = useState<SiamCfg>(PRESETS[INIT as Exclude<Preset, 'custom'>]);
  const runs = useMemo(() => runSiamese(cfg), [cfg]);
  const last = runs[runs.length - 1];
  const diag = diagnose(last.sv);
  const er = effRank(last.sv);

  const set = (patch: Partial<SiamCfg>) => {
    setCfg((c) => ({ ...c, ...patch }));
    setPreset('custom');
  };
  const choose = (p: Preset) => {
    setPreset(p);
    if (p !== 'custom') setCfg(PRESETS[p]);
  };
  const reset = () => choose(INIT);

  const series = SIAM_X.map((xv, j) => ({
    name: `dir. ${j + 1} (var. ${num(xv, xv < 1 ? 2 : 1)})`,
    color: DIR_COLORS[j],
    points: runs.map((r) => [r.t, Math.max(FLOOR, Number(r.sv[j].toFixed(8)))] as [number, number]),
  }));
  const lossSeries = [{ name: (en ? "loss" : 'pérdida'), color: 'var(--ink-2)', points: runs.map((r) => [r.t, Number(r.loss.toFixed(8))] as [number, number]) }];
  const lossMax = Math.max(...runs.map((r) => r.loss), 1e-3);
  const lossDomainMax = Math.max(0.05, Math.ceil(lossMax * 1080) / 1000);

  const verdict =
    diag.kind === 'completo'
      ? (en ? "Complete collapse: every direction vanishes and the representation is constant." : 'Colapso completo: todas las direcciones se apagan y la representación es constante.')
      : diag.kind === 'dimensional'
        ? (en ? `Dimensional collapse: ${diag.alive} of 6 directions survive.` : `Colapso dimensional: sobreviven ${diag.alive} de 6 direcciones.`)
        : (en ? "No collapse: all six directions survive." : 'Sin colapso: las 6 direcciones siguen vivas.');
  const tone = diag.kind === 'sano' ? 'good' : diag.kind === 'completo' ? 'warn' : 'info';
  const dropped = runs[0].loss > 0 ? 1 - last.loss / Math.max(...runs.map((r) => r.loss)) : 0;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Choose a recipe or toggle its parts. The upper curves show the representation's standard deviations along its six principal directions on a log scale. The lower chart shows the loss." : "Elige una receta o activa y desactiva las piezas. Las curvas de arriba son las desviaciones típicas de la representación en sus seis direcciones principales (escala logarítmica); abajo, la pérdida."}
      controls={
        <>
          <Segmented
            label={en ? "Recipe" : "Receta"}
            value={preset}
            onChange={choose}
            options={[
              { value: 'nopred', label: (en ? "No predictor" : 'Sin predictor') },
              { value: 'nosg', label: (en ? "No stop gradient" : 'Sin stop-grad') },
              { value: 'simsiam', label: 'SimSiam' },
              { value: 'byol', label: 'BYOL' },
              { value: 'custom', label: (en ? "Custom" : 'Libre') },
            ]}
          />
          <Toggle label={en ? "Learned predictor $W_p$" : "Predictor $W_p$ aprendido"} checked={cfg.pred} onChange={(v) => set({ pred: v })} />
          <Toggle label={en ? "Moving average (target $W_a$)" : "Media móvil (objetivo $W_a$)"} checked={cfg.ema} onChange={(v) => set({ ema: v })} />
          <Toggle label={en ? "Stop gradient on the target branch" : "Stop-gradient en la rama objetivo"} checked={cfg.ema ? true : cfg.sg} disabled={cfg.ema} onChange={(v) => set({ sg: v })} />
          <Slider label="Weight decay $\eta$" value={cfg.eta} min={0} max={0.3} step={0.005} onChange={(v) => set({ eta: v })} format={(v) => num(v, 3)} />
          <Slider label={en ? "Relative predictor rate $\\alpha_p$" : "Tasa relativa del predictor $\\alpha_p$"} value={Math.log10(cfg.ap)} min={-1} max={1} step={0.05} onChange={(v) => set({ ap: 10 ** v })} format={(v) => num(10 ** v, 2)} disabled={!cfg.pred} />
          <Slider label={en ? "Augmentation strength $\\sigma^2$" : "Fuerza del aumento $\\sigma^2$"} value={cfg.s2} min={0} max={2} step={0.05} onChange={(v) => set({ s2: v })} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Callout tone={tone}>
            <RichText text={verdict} />
          </Callout>
          <Readout label={en ? "Final min. / max. standard deviation" : "Desviación final mínima / máxima"} value={`${num(Math.min(...last.sv), 3)} / ${num(Math.max(...last.sv), 3)}`} />
          <Readout label={en ? "Largest standard deviation" : "Mayor desviación típica"} value={num(Math.max(...last.sv), 4)} emphasis />
          <Readout label={en ? "Effective rank (from those standard deviations)" : "Rango efectivo (sobre esas desviaciones)"} value={diag.kind === 'completo' ? (en ? "unreliable" : 'no fiable') : num(er, 2)} />
          <Readout label={en ? "Final / maximum loss" : "Pérdida final / máxima"} value={`${num(last.loss, 4)} / ${num(lossMax, 3)}`} />
          {cfg.ema && <Readout label={en ? "Target without gradients" : "Objetivo sin gradiente"} value={en ? "moving average" : "media móvil"} />}
          {diag.kind === 'completo' && dropped > 0.9 && (
            <Callout tone="warn">
              <RichText text={en ? "The loss fell to nearly zero. Judging by loss alone, this training run would look perfect." : "La pérdida ha bajado hasta casi cero: si solo miraras la pérdida, este entrenamiento parecería perfecto."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Standard deviation of the representation in each direction, $\\sqrt{\\lambda_j(\\mat{W}\\mat{X}\\mat{W}^\\top)}$" : "Desviación típica de la representación en cada dirección, $\\sqrt{\\lambda_j(\\mat{W}\\mat{X}\\mat{W}^\\top)}$"} />
        </div>
        <LineChart
          series={series}
          height={250}
          endDots
          x={{ label: (en ? "descent step" : 'paso de descenso'), domain: [0, runs[runs.length - 1].t] }}
          y={{ label: (en ? "std. dev." : 'desv. típica'), log: true, domain: [FLOOR, 3] }}
        />
        <details>
          <summary>{en ? 'Standard deviations by recorded step' : 'Desviaciones típicas por paso registrado'}</summary>
          <p>{en ? 'On narrow screens, scroll the table horizontally.' : 'En pantallas estrechas, desplaza la tabla horizontalmente.'}</p>
          <div role="region" aria-label={en ? 'Recorded deviations' : 'Desviaciones registradas'} tabIndex={0} style={{ maxWidth: '100%', overflowX: 'auto', maxHeight: 280, overflowY: 'auto' }}>
            <table style={{ display: 'table', maxWidth: 'none', width: 'max-content', minWidth: '100%', whiteSpace: 'nowrap' }}><thead><tr><th scope="col" style={{ position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{en ? 'Step' : 'Paso'}</th>{SIAM_X.map((_, j) => <th key={j} scope="col">{en ? 'Direction' : 'Dirección'} {j + 1}</th>)}</tr></thead>
              <tbody>{runs.map((r) => <tr key={r.t}><th scope="row" style={{ position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{r.t}</th>{r.sv.map((v, j) => <td key={j}>{num(v, 4)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={en ? "Loss $\\tfrac12\\,\\E\\|\\mat{W}_p\\mat{W}\\vb{x}_1 - \\mat{W}_a\\vb{x}_2\\|^2$" : "Pérdida $\\tfrac12\\,\\E\\|\\mat{W}_p\\mat{W}\\vb{x}_1 - \\mat{W}_a\\vb{x}_2\\|^2$"} />
        </div>
        <LineChart series={lossSeries} height={150} x={{ label: (en ? "descent step" : 'paso de descenso'), domain: [0, runs[runs.length - 1].t] }} y={{ label: (en ? "loss" : 'pérdida'), domain: [0, lossDomainMax] }} />
      </div>
    </Widget>
  );
}
