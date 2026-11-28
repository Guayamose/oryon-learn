import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, LineChart, Button, Player, useStepper, useWidth, useNarrow, r2, fmtCount } from '@/widgets/kit';
import { queueRun, queueEvents, batchMeans, naiveStats, Z95, type QueueSnapshot } from './lib';

/*
  Interactivo 5 de m09-l18: simulador de una cola M/M/1.
  Pregunta: ¿cómo avanza una simulación de sucesos discretos y por qué sus salidas no son independientes?
  Modelo: llegadas de Poisson de tasa λ y servicios exponenciales de tasa μ, sacados con rng(seed). Arriba, la
  simulación por eventos de los 40 primeros clientes (reloj, lista de eventos futuros, cola y servidor). Abajo,
  50 000 clientes con los mismos tiempos por la recursión de Lindley W_{k+1} = max(0, W_k + S_k − A_{k+1}), que da
  las mismas esperas que la simulación por eventos en una cola FIFO de un servidor. Teoría: W_q = ρ/(μ − λ).
*/

const NCUST = 50_000;
const NANIM = 40;
const NB = 20;
const C_Q = 'var(--viz-1)';
const C_SRV = 'var(--viz-2)';
const C_TH = 'var(--ink-2)';
const C_BAD = 'var(--viz-8)';

type View = 'media' | 'esperas' | 'acf';

function QueueStrip({ s, maxQ, locale }: { s: QueueSnapshot; maxQ: number; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);
  const H = 92;
  const srvX = w - 120;
  const slot = Math.min(30, (srvX - 70) / Math.max(6, maxQ));
  const cy = 46;
  const visible = s.queue.slice(0, Math.floor((srvX - 70) / slot));
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg width={w} height={H} role="img" aria-label={tr("Estado de la cola", "Queue state")}>
        <text x={4} y={cy - 22} style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
          {tr("llegadas", "arrivals")}
        </text>
        <line x1={4} x2={52} y1={cy} y2={cy} stroke="var(--ink-3)" strokeWidth={1.5} markerEnd="url(#qs-arrow)" />
        <defs>
          <marker id="qs-arrow" viewBox="0 0 10 10" refX={9} refY={5} markerWidth={7} markerHeight={7} orient="auto">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
          </marker>
        </defs>
        <rect x={58} y={cy - 18} width={r2(srvX - 64)} height={36} rx={6} fill="none" stroke="var(--line-strong)" strokeDasharray="4 3" />
        {visible.map((id, k) => {
          const x = r2(srvX - 16 - k * slot);
          return (
            <g key={id}>
              <circle cx={x} cy={cy} r={Math.min(12, slot * 0.42)} fill={C_Q} opacity={0.85} />
              {slot >= 22 && (
                <text x={x} y={cy + 4} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--viz-surface)' }}>
                  {id + 1}
                </text>
              )}
            </g>
          );
        })}
        {s.queue.length > visible.length && (
          <text x={62} y={cy + 32} style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
            +{s.queue.length - visible.length} {tr('más', 'more')}
          </text>
        )}
        <rect x={srvX + 6} y={cy - 26} width={56} height={52} rx={8} fill="none" stroke={C_SRV} strokeWidth={2} />
        <text x={srvX + 34} y={cy - 32} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
          {tr("servidor", "server")}
        </text>
        {s.inService !== null && (
          <g>
            <circle cx={srvX + 34} cy={cy} r={14} fill={C_SRV} />
            <text x={srvX + 34} y={cy + 4} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--viz-surface)' }}>
              {s.inService + 1}
            </text>
          </g>
        )}
        <line x1={srvX + 66} x2={w - 6} y1={cy} y2={cy} stroke="var(--ink-3)" strokeWidth={1.5} markerEnd="url(#qs-arrow)" />
        <text x={58} y={cy + 32} style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }} dx={s.queue.length > visible.length ? 60 : 0}>
          {tr('cola', 'queue')}: {s.queue.length}
        </text>
      </svg>
    </div>
  );
}

function EventList({ s, locale }: { s: QueueSnapshot; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const txt = locale === 'en' ? (s.kind === 'inicio' ? 'System empty. The first arrival is scheduled.' : s.kind === 'llegada' ? `Customer ${s.who + 1} arrives: ${s.inService === s.who ? 'the server is free and begins service; their departure is scheduled.' : `the server is busy and the customer joins the queue (${s.queue.length} waiting).`} The next arrival is scheduled.` : `Customer ${s.who + 1} departs. ${s.inService !== null ? `Customer ${s.inService + 1} enters service after waiting ${s.lastWait!.toFixed(2)}; their departure is scheduled.` : 'The queue is empty: the server is free.'}`) :
    s.kind === 'inicio'
      ? 'Sistema vacío. Se programa la primera llegada.'
      : s.kind === 'llegada'
        ? `Llega el cliente ${s.who + 1}: ${s.inService === s.who ? 'el servidor está libre y empieza a atenderlo; se programa su salida.' : `el servidor está ocupado y pasa a la cola (${s.queue.length} esperando).`} Se programa la llegada siguiente.`
        : `Sale el cliente ${s.who + 1}. ${s.inService !== null ? `Entra en servicio el ${s.inService + 1}, que ha esperado ${s.lastWait!.toFixed(2)}; se programa su salida.` : 'La cola está vacía: el servidor queda libre.'}`;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem', font: '13px var(--font-sans)', color: 'var(--ink-2)' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, color: 'var(--ink-1)' }}>{tr('Reloj', 'Clock')} t = {s.t.toFixed(2)}</div>
        <div>{txt}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, color: 'var(--ink-1)' }}>{tr("Lista de eventos futuros", "Future event list")}</div>
        {s.fel.length === 0 && <div>{tr("vacía", "empty")}</div>}
        {s.fel.map((e, k) => (
          <div key={k} style={{ fontVariantNumeric: 'tabular-nums', color: k === 0 ? 'var(--ink-1)' : 'var(--ink-3)', fontWeight: k === 0 ? 600 : 400 }}>
            {k === 0 ? '▸ ' : '  '}
            {e.t.toFixed(2)}: {locale === 'en' ? (e.kind === 'llegada' ? 'arrival' : 'departure') : e.kind} {e.who + 1}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function QueueSimulator({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [lam, setLam] = useState(0.8);
  const [mu, setMu] = useState(1.0);
  const [seed, setSeed] = useState(1);
  const [view, setView] = useState<View>('media');
  const [warm, setWarm] = useState(true);
  const rho = lam / mu;
  const stable = rho < 1;
  const Wq = stable ? rho / (mu - lam) : Infinity;

  const run = useMemo(() => queueRun(lam, mu, NCUST, 17 + 1009 * seed), [lam, mu, seed]);
  const snaps = useMemo(() => queueEvents(run, NANIM, 2 * NANIM), [run]);
  const stepper = useStepper(snaps.length, { interval: 700 });
  // estado inicial instructivo: el primer evento con al menos 3 clientes en cola
  const busyStep = useMemo(() => Math.max(0, snaps.findIndex((q) => q.queue.length >= 3)), [snaps]);
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(busyStep);
  }, [busyStep]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = snaps[Math.min(stepper.step, snaps.length - 1)];
  const maxQ = useMemo(() => Math.max(1, ...snaps.map((q) => q.queue.length)), [snaps]);

  const stats = useMemo(() => {
    const start = warm ? Math.floor(NCUST / 10) : 0;
    const x = run.W.subarray(start);
    const nv = naiveStats(x);
    const bm = batchMeans(x, NB);
    const acf: [number, number][] = [];
    for (let h = 0; h <= 300; h += 5) acf.push([h, nv.acf(h)]);
    return { nv, bm, acf, start };
  }, [run, warm]);

  const yMax = stable ? Math.max(2 * Wq, 1) : undefined;
  const series = useMemo(() => {
    if (view === 'acf') return [{ name: tr("Autocorrelación de W_k", "Autocorrelation of W_k"), points: stats.acf, color: C_Q }];
    if (view === 'esperas') {
      const pts: [number, number][] = [];
      for (let k = 0; k < 3000; k += 3) pts.push([k + 1, run.W[k]]);
      return [{ name: tr("Espera W_k", "Wait W_k"), points: pts, color: C_Q }, ...(stable ? [{ name: tr("W_q teórico", "Theoretical W_q"), points: [[1, Wq], [3000, Wq]] as [number, number][], color: C_TH, dashed: true }] : [])];
    }
    const pts: [number, number][] = [];
    let sum = 0;
    let next = 10;
    for (let k = 0; k < NCUST; k++) {
      sum += run.W[k];
      if (k + 1 >= next) {
        pts.push([k + 1, Math.min(yMax ?? Infinity, sum / (k + 1))]);
        next = Math.ceil(next * 1.08);
      }
    }
    return [{ name: tr("Media acumulada desde el cliente 1", "Running mean from customer 1"), points: pts, color: C_Q }, ...(stable ? [{ name: tr("W_q teórico", "Theoretical W_q"), points: [[10, Wq], [NCUST, Wq]] as [number, number][], color: C_TH, dashed: true }] : [])];
  }, [view, run, stats, stable, Wq, yMax, locale]);

  const ratio = stats.bm.se / stats.nv.se;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setLam(0.8);
        setMu(1.0);
        setSeed(1);
        setView('media');
        setWarm(true);
        stepper.setStep(busyStep);
      }}
      hint={tr("Avanza evento a evento: el reloj salta al primer evento de la lista. Después sube λ hasta ρ = 0.95 y compara el intervalo ingenuo con el de medias por lotes; mira la autocorrelación.", "Advance event by event: the clock jumps to the first event in the list. Then raise λ to ρ = 0.95 and compare the naive interval with the batch-means interval; inspect the autocorrelation.")}
      controls={
        <>
          <Slider label={tr("Tasa de llegadas $\\lambda$", "Arrival rate $\\lambda$")} value={lam} min={0.2} max={1.2} step={0.05} onChange={(v) => { setLam(v); stepper.setStep(busyStep); }} format={(v) => v.toFixed(2)} />
          <Slider label={tr("Tasa de servicio $\\mu$", "Service rate $\\mu$")} value={mu} min={0.5} max={1.5} step={0.05} onChange={(v) => { setMu(v); stepper.setStep(busyStep); }} format={(v) => v.toFixed(2)} />
          <Segmented label={tr("Gráfica", "Chart")} value={view} options={[{ value: 'media', label: tr("Media acumulada", "Running mean") }, { value: 'esperas', label: tr("Esperas", "Waits") }, { value: 'acf', label: tr("Autocorrelación", "Autocorrelation") }]} onChange={setView} />
          <Toggle label={tr("Descartar el 10 % inicial", "Discard first 10%")} checked={warm} onChange={setWarm} />
          <Button onClick={() => { setSeed((q) => q + 1); stepper.setStep(busyStep); }}>{tr('Otra semilla', 'Another seed')} ({seed})</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ocupación ρ = λ/μ", "Utilization ρ = λ/μ")} value={rho.toFixed(3)} color={stable ? undefined : C_BAD} emphasis />
          <Readout label={tr("W_q teórico = ρ/(μ − λ)", "Theoretical W_q = ρ/(μ − λ)")} value={stable ? Wq.toFixed(3) : '∞'} />
          <Readout label={`${tr('W_q simulado', 'Simulated W_q')} (${fmtCount(NCUST - stats.start)} ${tr('clientes', 'customers')})`} value={stats.nv.mean.toFixed(3)} color={C_Q} />
          <Readout label={tr("± 1.96 SE ingenuo (como si fueran independientes)", "± 1.96 naive SE (as if independent)")} value={`± ${(Z95 * stats.nv.se).toFixed(3)}`} />
          <Readout label={`± t·SE ${tr('por medias de', 'by means of')} ${NB} ${tr('lotes', 'batches')}`} value={`± ${(2.093 * stats.bm.se).toFixed(3)}`} />
          <Readout label={tr("Autocorrelación a retardo 1 y 100", "Autocorrelation at lags 1 and 100")} value={`${stats.nv.acf(1).toFixed(3)}, ${stats.nv.acf(100).toFixed(3)}`} />
          <Callout tone={stable && ratio < 3 ? 'info' : 'warn'}>
            <RichText
              text={
                locale === 'en' ? (stable ? `The batch standard error is ${ratio.toFixed(1)} times the naive one: consecutive waits are correlated and the naive interval is ${ratio.toFixed(1)} times too narrow.` : 'With $\\rho \\ge 1$ there is no steady state: the queue grows without limit and no mean converges.') : stable
                  ? `El error estándar por lotes es ${ratio.toFixed(1)} veces el ingenuo: las esperas consecutivas están correladas y el intervalo ingenuo es ${ratio.toFixed(1)} veces demasiado estrecho.`
                  : 'Con $\\rho \\ge 1$ no hay régimen estacionario: la cola crece sin límite y ninguna media converge.'
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.5rem', gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <QueueStrip s={s} maxQ={maxQ} locale={locale} />
        <EventList s={s} locale={locale} />
        <Player stepper={stepper} label={(k) => `${tr('evento', 'event')} ${k} ${tr('de', 'of')} ${snaps.length - 1}`} />
        <LineChart
          height={narrow ? 230 : 260}
          series={series}
          x={view === 'media' ? { label: tr("clientes", "customers"), log: true, domain: [10, NCUST] } : view === 'esperas' ? { label: tr("cliente k", "customer k"), domain: [1, 3000] } : { label: tr("retardo h", "lag h"), domain: [0, 300] }}
          y={view === 'acf' ? { label: tr("autocorrelación", "autocorrelation"), domain: [-0.2, 1] } : { label: tr("espera en cola", "queue wait"), domain: view === 'media' && yMax ? [0, yMax] : undefined }}
        />
      </div>
    </Widget>
  );
}
