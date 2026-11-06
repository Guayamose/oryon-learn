import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, LineChart, num, pct, useNarrow } from '@/widgets/kit';
import data from './deep-short.json';

/*
  Interactivo 6 de m13-l16: la ejecución corta del laboratorio de la GPU.
  Datos: salida real de la celda local «Double descent profundo con CNN de cinco capas» con ORYON_VERIFY_SHORT=1
  (deep-short.json en esta carpeta): CNN de cinco capas [k, 2k, 4k, 8k], n = 4000 imágenes de CIFAR-10 con un
  20 % de etiquetas ruidosas, Adam lr = 1e-4, 150 épocas, una sola semilla, test limpio de 5000 imágenes.
  Izquierda: error final de entrenamiento y de test frente a k, y el de test en la época que elige la parada
  temprana con validación ruidosa (y, opcionalmente, las anchuras repetidas con AdamW). Derecha: la dinámica
  por épocas de la anchura elegida.
*/

interface Hist {
  epoch: number;
  train: number;
  val: number;
  test: number;
}
interface Run {
  k: number;
  wd: number;
  params: number | null;
  history: Hist[];
}
const D = data as { config: { n_train: number; n_test: number; epochs: number; noise: number; wd: number }; runs: Run[] };
const base = D.runs.filter((r) => r.wd === 0).sort((a, b) => a.k - b.k);
const wdRuns = D.runs.filter((r) => r.wd > 0).sort((a, b) => a.k - b.k);
const last = (r: Run) => r.history[r.history.length - 1];
const early = (r: Run) => r.history.reduce((a, b) => (b.val < a.val ? b : a));

const C_TEST = 'var(--viz-1)';
const C_TRAIN = 'var(--viz-3)';
const C_ES = 'var(--viz-2)';
const C_WD = 'var(--viz-7)';

export default function DeepDoubleDescent() {
  const narrow = useNarrow();
  const [ki, setKi] = useState(Math.max(0, base.findIndex((r) => r.k === 8)));
  const [showWd, setShowWd] = useState(false);
  const run = base[ki];
  const L = last(run);
  const E = early(run);
  const thr = base.find((r) => last(r).train < 0.01);

  const left = [
    { name: 'test (final)', points: base.map((r) => [r.k, last(r).test] as [number, number]), color: C_TEST },
    { name: 'entrenamiento, etiquetas ruidosas (final)', points: base.map((r) => [r.k, last(r).train] as [number, number]), color: C_TRAIN },
    { name: 'test con parada temprana', points: base.map((r) => [r.k, early(r).test] as [number, number]), color: C_ES, dashed: true },
    ...(showWd && wdRuns.length ? [{ name: `test con AdamW (wd = ${D.config.wd})`, points: wdRuns.map((r) => [r.k, last(r).test] as [number, number]), color: C_WD }] : []),
  ];
  const right = [
    { name: 'test', points: run.history.map((h) => [h.epoch, h.test] as [number, number]), color: C_TEST },
    { name: 'entrenamiento', points: run.history.map((h) => [h.epoch, h.train] as [number, number]), color: C_TRAIN },
  ];
  const wdSame = wdRuns.find((r) => r.k === run.k);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setKi(Math.max(0, base.findIndex((r) => r.k === 8)));
        setShowWd(false);
      }}
      hint="Elige una anchura y compara su dinámica con la de las vecinas. Fíjate en cuándo llega a cero el error de entrenamiento."
      controls={
        <>
          <Slider label="Anchura $k$" value={ki} min={0} max={base.length - 1} step={1} onChange={(v) => setKi(Math.round(v))} format={(v) => `${base[Math.round(v)].k} · ${(base[Math.round(v)].params ?? 0).toLocaleString('es-ES')} parám.`} />
          <Toggle label="Mostrar las anchuras repetidas con AdamW" checked={showWd} onChange={setShowWd} />
        </>
      }
      readouts={
        <>
          <Readout label="Error de test final" value={pct(L.test)} color={C_TEST} emphasis />
          <Readout label="Error de entrenamiento final" value={pct(L.train)} color={C_TRAIN} />
          <Readout label="Parada temprana: época y error de test" value={`${E.epoch}, ${pct(E.test)}`} color={C_ES} />
          {wdSame && <Readout label="Con AdamW: error de test final" value={pct(last(wdSame).test)} color={C_WD} />}
          <Callout tone="info">
            <RichText text={`Ejecución corta de verificación: $n = ${D.config.n_train}$, ${D.config.epochs} épocas y una semilla, con test de ${D.config.n_test} imágenes (error estándar de unos ${num(100 * Math.sqrt(0.25 / D.config.n_test), 1)} puntos). ${thr ? `La primera anchura que interpola es $k = ${thr.k}$.` : ''}`} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart height={narrow ? 250 : 300} marker={run.k} series={left} x={{ label: 'anchura k (log)', log: true, domain: [base[0].k, base[base.length - 1].k] }} y={{ label: 'error', domain: [0, 0.75], format: (v) => `${Math.round(100 * v)} %` }} />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart height={narrow ? 250 : 300} marker={E.epoch} series={right} x={{ label: `época (log), k = ${run.k}`, log: true, domain: [1, D.config.epochs] }} y={{ label: 'error', domain: [0, 0.95], format: (v) => `${Math.round(100 * v)} %` }} />
        </div>
      </div>
    </Widget>
  );
}
