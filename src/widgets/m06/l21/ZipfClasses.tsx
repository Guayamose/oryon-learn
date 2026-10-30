import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, LineChart, useNarrow, num } from '@/widgets/kit';
import { ZIPF_GROUPS, fmtSig, makeZipf, trainZipf, type ZipfRun } from './lib';

/*
  Interactivo 4 de m06-l21: clases raras y Adam (la hipótesis de Kunstner et al., 2024).
  Pregunta: ¿por qué el descenso por gradiente se estanca en las clases raras y Adam no?
  Modelo lineal softmax con K = 100 clases cuyas frecuencias siguen π_k ∝ k^(−s). Gradiente de lote completo (sin ruido),
  150 pasos, la misma inicialización. Cada panel muestra la pérdida media de cuatro grupos de clases ordenadas por
  frecuencia. El lector cambia el exponente s, las tasas, o pide la mejor tasa de cada método en una rejilla.
*/

const K = 100;
const D = 16;
const T = 150;
const RHO = 0.1;
const SEED = 3;
const GROUP_COL = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-2)', 'var(--viz-8)'];
const GROUP_NAME = ['clases 1 a 3', '4 a 10', '11 a 30', '31 a 100'];
const Y_MAX = Math.log(100) + 1.2;
const DEF = { s: 2, logGd: 1.25, logAdam: 0 };
const GD_GRID = [0.5, 1, 1.25, 1.5, 1.75, 2, 2.5];
const ADAM_GRID = [-1, -0.5, 0, 0.25, 0.5, 0.75];
/** media de los últimos pasos: el descenso por gradiente cerca de su tasa máxima oscila y un solo paso engaña */
const tailMean = (a: number[], n = 10) => (a.length ? a.slice(-n).reduce((x, y) => x + y, 0) / Math.min(n, a.length) : NaN);

export default function ZipfClasses() {
  const [s, setS] = useState(DEF.s);
  const [logGd, setLogGd] = useState(DEF.logGd);
  const [logAdam, setLogAdam] = useState(DEF.logAdam);
  const [tuned, setTuned] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const narrow = useNarrow();

  const data = useMemo(() => makeZipf(K, D, s, RHO, SEED), [s]);
  const gd = useMemo(() => trainZipf(data, 'gd', Math.pow(10, logGd), T), [data, logGd]);
  const adam = useMemo(() => trainZipf(data, 'adam', Math.pow(10, logAdam), T), [data, logAdam]);

  const mass = ZIPF_GROUPS.map(([a, b]) => {
    let m = 0;
    for (let k = a; k < b; k++) m += data.pi[k];
    return m;
  });

  const reset = () => {
    setS(DEF.s);
    setLogGd(DEF.logGd);
    setLogAdam(DEF.logAdam);
    setTuned(null);
  };

  const tune = () => {
    setBusy(true);
    // deja que el botón muestre «Afinando…» antes del cálculo (unos 13 entrenamientos de 150 pasos)
    window.setTimeout(() => {
      runTune();
      setBusy(false);
    }, 30);
  };
  const runTune = () => {
    const best = (opt: 'gd' | 'adam', grid: number[]) => {
      let bl = grid[0];
      let bv = Infinity;
      for (const lg of grid) {
        const r = trainZipf(data, opt, Math.pow(10, lg), T);
        const last = tailMean(r.total);
        if (!r.diverged && Number.isFinite(last) && last < bv) {
          bv = last;
          bl = lg;
        }
      }
      return bl;
    };
    const g = best('gd', GD_GRID);
    const a = best('adam', ADAM_GRID);
    setLogGd(g);
    setLogAdam(a);
    setTuned(`Mejores tasas de la rejilla: GD $\\eta = ${fmtSig(Math.pow(10, g), 2)}$, Adam $\\eta = ${fmtSig(Math.pow(10, a), 2)}$ (criterio: pérdida total media de los 10 últimos pasos).`);
  };

  const series = (run: ZipfRun) => [
    ...run.groups.map((g, i) => ({
      name: GROUP_NAME[i],
      color: GROUP_COL[i],
      points: g.map((v, t) => [t, Math.min(v, Y_MAX)] as [number, number]).filter(([, v]) => Number.isFinite(v)),
    })),
    { name: 'log K (sin aprender)', color: 'var(--ink-3)', dashed: true, points: [[0, Math.log(K)], [T, Math.log(K)]] as [number, number][] },
  ];
  const finalOf = (run: ZipfRun, i: number) => {
    return tailMean(run.groups[i]);
  };
  const totalOf = (run: ZipfRun) => tailMean(run.total);

  const rareGd = finalOf(gd, 3);
  const rareAdam = finalOf(adam, 3);
  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (gd.diverged) status = { tone: 'warn', text: 'El descenso por gradiente diverge con esta tasa: la fija la curvatura de las clases frecuentes. Bájala o pulsa «Afinar η».' };
  else if (s < 0.3) status = { tone: 'info', text: 'Con clases equilibradas los dos métodos aprenden todos los grupos a la vez. Sube $s$ para introducir la cola de Zipf.' };
  else if (rareGd - rareAdam > 0.5)
    status = {
      tone: 'warn',
      text: `Las 70 clases más raras reúnen el ${num(100 * mass[3], 1)} % de los datos. El descenso por gradiente las deja en ${num(rareGd, 2)} nats${rareGd > Math.log(K) - 1 ? ' (casi sin aprender: se parte de $\\log K = 4.61$)' : ''}, mientras Adam las baja a ${num(rareAdam, 2)}. Su gradiente es proporcional a $\\pi_k$; Adam lo normaliza coordenada a coordenada.`,
    };
  else status = { tone: 'info', text: 'Con esta configuración la diferencia en las clases raras es pequeña. Prueba $s \\ge 1.5$, o afina las tasas para comparar con justicia.' };

  const chartH = narrow ? 190 : 230;
  const yAxis = { label: 'pérdida (nats)', domain: [0.5, Y_MAX] as [number, number] };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Sube el exponente $s$ y compara los dos paneles. Pulsa «Afinar η» para que cada método use su mejor tasa: la comparación justa."
      controls={
        <>
          <Slider label="Exponente de Zipf $s$" value={s} min={0} max={2} step={0.25} onChange={(v) => { setS(v); setTuned(null); }} format={(v) => num(v, 2)} />
          <Slider label="Tasa de GD" value={logGd} min={0} max={3} step={0.05} onChange={(v) => { setLogGd(v); setTuned(null); }} format={(v) => fmtSig(Math.pow(10, v), 2)} color="var(--viz-1)" />
          <Slider label="Tasa de Adam" value={logAdam} min={-2} max={0.75} step={0.05} onChange={(v) => { setLogAdam(v); setTuned(null); }} format={(v) => fmtSig(Math.pow(10, v), 2)} color="var(--viz-2)" />
          <Button variant="primary" onClick={tune} disabled={busy} title="Busca la mejor tasa de cada método en una rejilla logarítmica">
            {busy ? 'Afinando…' : 'Afinar η'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="Masa por grupo (%)" value={mass.map((m) => num(100 * m, 1)).join(' · ')} />
          {ZIPF_GROUPS.map((_, i) => (
            <Readout key={i} label={`${GROUP_NAME[i][0].toUpperCase()}${GROUP_NAME[i].slice(1)}: GD / Adam`} value={`${num(finalOf(gd, i), 2)} / ${num(finalOf(adam, i), 2)}`} color={GROUP_COL[i]} />
          ))}
          <Readout label="Total: GD / Adam" value={`${num(totalOf(gd), 3)} / ${num(totalOf(adam), 3)}`} emphasis />
          {tuned && (
            <Callout tone="good">
              <RichText text={tuned} />
            </Callout>
          )}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>Descenso por gradiente (lote completo)</div>
          <LineChart height={chartH} series={series(gd)} x={{ label: 'paso', domain: [0, T] }} y={yAxis} endDots={false} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>Adam (lote completo)</div>
          <LineChart height={chartH} series={series(adam)} x={{ label: 'paso', domain: [0, T] }} y={yAxis} endDots={false} />
        </div>
      </div>
    </Widget>
  );
}
