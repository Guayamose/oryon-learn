import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Callout, RichText, Legend, ControlGroup } from '@/widgets/kit';
import { simulate, MODELS, COST, fmtBytes, fmtMs, num, pct, px, thousands, useWidth, type LogCfg, type ModelSize, type Seg, type SegKind } from './lib';

/*
  Interactivo 3 de m00-l22: el coste de registrar.
  Pregunta: ¿cuánto frena el entrenamiento y cuánto disco ocupa lo que decido registrar, y por qué?
  Simulación de 100 000 pasos: la CPU lanza núcleos a la cola de la GPU y se adelanta; cada lectura de un valor de la
  GPU (.item(), .tolist(), add_scalar con un tensor, add_histogram) es una sincronización que vacía la cola, y el
  trabajo de CPU que sigue deja la GPU parada. El escritor de TensorBoard es un hilo con una cola de max_queue eventos.
  Los costes unitarios están medidos en una RTX 4060 Laptop con Windows; los tamaños de modelo y tiempos de paso son
  supuestos ilustrativos. Arriba, la duración total descompuesta; abajo, el cronograma de CPU y GPU alrededor de un
  paso que registra.
*/

const N = 100000;
type WinKind = 'scalar' | 'hist' | 'img';

const SEG_STYLE: Record<SegKind, { color: string; label: string; opacity?: number }> = {
  launch: { color: 'var(--viz-3)', label: 'lanzar núcleos', opacity: 0.7 },
  kernel: { color: 'var(--viz-1)', label: 'núcleos del paso' },
  wait: { color: 'var(--ink-3)', label: 'CPU esperando (sincronización)', opacity: 0.35 },
  scalar: { color: 'var(--viz-2)', label: 'escalares' },
  hist: { color: 'var(--viz-7)', label: 'histogramas' },
  img: { color: 'var(--viz-5)', label: 'imágenes' },
  gen: { color: 'var(--viz-5)', label: 'generar muestras', opacity: 0.6 },
  block: { color: 'var(--viz-8)', label: 'cola del escritor llena' },
};

const INIT: LogCfg = { model: 'medium', scalars: true, nScalars: 8, scalarEvery: 1, scalarMode: 'item', writer: 'tb', hist: true, histEvery: 100, img: true, imgEvery: 1000, maxQueue: 10 };

export default function LoggingOverhead({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const segEn: Record<SegKind, string> = { launch: 'launch kernels', kernel: 'step kernels', wait: 'CPU waiting (synchronization)', scalar: 'scalars', hist: 'histograms', img: 'images', gen: 'generate samples', block: 'writer queue full' };
  const [cfg, setCfg] = useState<LogCfg>(INIT);
  const [win, setWin] = useState<WinKind>('hist');
  const [ref, W] = useWidth<HTMLDivElement>(640);
  const narrow = W < 480;
  const up = (patch: Partial<LogCfg>) => setCfg((c) => ({ ...c, ...patch }));

  const off = { scalars: false, hist: false, img: false };
  const base = useMemo(() => simulate({ ...cfg, ...off }, N).total, [cfg.model]); // eslint-disable-line react-hooks/exhaustive-deps
  const sOnly = useMemo(() => (cfg.scalars ? simulate({ ...cfg, hist: false, img: false }, N).total : base), [cfg.model, cfg.scalars, cfg.nScalars, cfg.scalarEvery, cfg.scalarMode, cfg.writer, cfg.maxQueue, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const hOnly = useMemo(() => (cfg.hist ? simulate({ ...cfg, scalars: false, img: false }, N).total : base), [cfg.model, cfg.hist, cfg.histEvery, cfg.maxQueue, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const iOnly = useMemo(() => (cfg.img ? simulate({ ...cfg, scalars: false, hist: false }, N).total : base), [cfg.model, cfg.img, cfg.imgEvery, base]); // eslint-disable-line react-hooks/exhaustive-deps

  const winKind: WinKind | null = (win === 'scalar' && cfg.scalars) || (win === 'hist' && cfg.hist) || (win === 'img' && cfg.img) ? win : cfg.scalars ? 'scalar' : cfg.hist ? 'hist' : cfg.img ? 'img' : null;
  const every = winKind === 'hist' ? cfg.histEvery : winKind === 'img' ? cfg.imgEvery : cfg.scalarEvery;
  // un paso que registre solo lo elegido si es posible (evita múltiplos comunes)
  let wStep = 3 * every;
  if (winKind) {
    for (let k = 3; k < 40; k++) {
      const s = k * every;
      const others = (winKind !== 'hist' && cfg.hist && s % cfg.histEvery === 0) || (winKind !== 'img' && cfg.img && s % cfg.imgEvery === 0);
      if (!others) {
        wStep = s;
        break;
      }
    }
  } else wStep = 3;
  const full = useMemo(() => simulate(cfg, N, { step: wStep, before: 1, after: 1 }), [cfg, wStep]);

  const M = MODELS[cfg.model];
  const over = full.total / base - 1;
  const contrib = [
    { k: 'scalar' as const, v: sOnly - base, label: english ? 'scalars' : 'escalares' },
    { k: 'hist' as const, v: hOnly - base, label: english ? 'histograms' : 'histogramas' },
    { k: 'img' as const, v: iOnly - base, label: english ? 'images' : 'imágenes' },
  ];
  const top = [...contrib].sort((a, b) => b.v - a.v)[0];

  const insight = (() => {
    if (english) {
      if (over < 0.01) return { tone: 'good' as const, text: `Overhead is below 1%: logging hides behind GPU work. Check directory size: ${fmtBytes(full.bytes)}.` };
      if (top.k === 'hist') return { tone: 'warn' as const, text: `Histograms dominate: each snapshot copies ${num(M.P / 1e6, 0)} M parameters to CPU and traverses them with \`np.histogram\` (${fmtMs(M.P * COST.histPerParam)}) while the GPU is idle. Every ${thousands(cfg.histEvery)} steps yields ${thousands(N / cfg.histEvery)} snapshots across training.` };
      if (top.k === 'scalar' && full.blockedMs > 0.02 * full.total) return { tone: 'warn' as const, text: `The writer queue fills: ${cfg.nScalars} events at once with \`max_queue=${cfg.maxQueue}\`, and the main thread waits ${fmtMs(full.blockedMs / N)} per step for it to drain.` };
      if (top.k === 'scalar') return { tone: 'warn' as const, text: `Scalars dominate: ${thousands(full.syncs)} synchronizations. After each, the GPU idles while CPU logs and prepares the next step. Accumulate on GPU and read every 10 or 100 steps.` };
      return { tone: 'info' as const, text: `Images dominate: PNG encoding takes ${fmtMs(COST.imgEncode)} of CPU time while the GPU is idle.` };
    }
    if (over < 0.01) return { tone: 'good' as const, text: `Sobrecoste por debajo del 1 %: el registro se esconde detrás del trabajo de la GPU. Mira el tamaño del directorio: ${fmtBytes(full.bytes)}.` };
    if (top.k === 'hist')
      return {
        tone: 'warn' as const,
        text: `Los histogramas dominan: cada instantánea copia ${num(M.P / 1e6, 0)} M parámetros a la CPU y los recorre con \`np.histogram\` (${fmtMs(M.P * COST.histPerParam)}), con la GPU parada. Cada ${thousands(cfg.histEvery)} pasos son ${thousands(N / cfg.histEvery)} instantáneas en todo el entrenamiento.`,
      };
    if (top.k === 'scalar' && full.blockedMs > 0.02 * full.total)
      return { tone: 'warn' as const, text: `La cola del escritor se llena: ${cfg.nScalars} eventos de golpe con \`max_queue=${cfg.maxQueue}\` y el hilo principal espera ${fmtMs(full.blockedMs / N)} por paso a que el escritor vacíe la cola.` };
    if (top.k === 'scalar')
      return {
        tone: 'warn' as const,
        text: `Los escalares dominan: ${thousands(full.syncs)} sincronizaciones. Tras cada una, la GPU queda parada mientras la CPU registra y prepara el paso siguiente. Acumula en la GPU y lee cada 10 o 100 pasos.`,
      };
    return { tone: 'info' as const, text: `Las imágenes dominan: codificar un PNG cuesta ${fmtMs(COST.imgEncode)} de CPU con la GPU parada.` };
  })();

  // cronograma
  const segs = full.segs;
  const t0 = full.windowStart;
  const t1 = Math.max(full.windowEnd, t0 + 1);
  const labW = narrow ? 34 : 40;
  const plotW = W - labW - 4;
  const X = (t: number) => px(labW + ((t - t0) / (t1 - t0)) * plotW);
  const laneY = { cpu: 18, gpu: 50 };
  const laneH = 24;
  const span = t1 - t0;
  const tickStep = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find((s) => span / s <= (narrow ? 4 : 7)) ?? 5000;
  const ticks: number[] = [];
  for (let t = 0; t <= span + 1e-9; t += tickStep) ticks.push(t);
  const usedKinds = [...new Set(segs.map((s) => s.kind))] as SegKind[];

  // barra de descomposición
  const parts = [{ label: english ? 'training' : 'entrenar', v: base, color: 'var(--viz-1)' }, ...contrib.filter((c) => c.v > 0).map((c) => ({ label: c.label, v: c.v, color: SEG_STYLE[c.k].color }))];
  const inter = full.total - parts.reduce((a, p) => a + p.v, 0);
  const barMax = Math.max(full.total, parts.reduce((a, p) => a + p.v, 0));

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setCfg(INIT);
        setWin('hist');
      }}
      hint={english ? 'Choose what to log and how often. Try reading scalars accumulated on the GPU, spacing histograms further apart and changing model size.' : 'Elige qué registrar y cada cuántos pasos. Prueba a leer los escalares acumulados en la GPU, a espaciar los histogramas y a cambiar el tamaño del modelo.'}
      controls={
        <>
          <ControlGroup title={english ? 'Scalars' : 'Escalares'}>
            <Toggle label={english ? 'Log scalars' : 'Registrar escalares'} checked={cfg.scalars} onChange={(v) => up({ scalars: v })} color="var(--viz-2)" />
            <Slider label={english ? 'Metrics per log' : 'Métricas por registro'} value={cfg.nScalars} min={1} max={32} step={1} onChange={(v) => up({ nScalars: v })} format={(v) => String(v)} disabled={!cfg.scalars} />
            <Segmented label={english ? 'Every (steps)' : 'Cada (pasos)'} value={String(cfg.scalarEvery)} options={['1', '10', '100'].map((v) => ({ value: v, label: v }))} onChange={(v) => up({ scalarEvery: Number(v) })} />
            <Segmented
              label={english ? 'Readout' : 'Lectura'}
              value={cfg.scalarMode}
              options={[
                { value: 'item', label: english ? '.item() each' : '.item() cada una' },
                { value: 'acc', label: english ? 'accumulate' : 'acumular' },
              ]}
              onChange={(v) => up({ scalarMode: v })}
            />
            <Segmented
              label={english ? 'Writer' : 'Escritor'}
              value={cfg.writer}
              options={[
                { value: 'tb', label: 'TensorBoard' },
                { value: 'jsonl', label: 'JSONL' },
              ]}
              onChange={(v) => up({ writer: v })}
            />
            {cfg.writer === 'tb' && (
              <Segmented label="max_queue" value={String(cfg.maxQueue)} options={['10', '1000'].map((v) => ({ value: v, label: v === '10' ? (english ? '10 (default)' : '10 (defecto)') : v }))} onChange={(v) => up({ maxQueue: Number(v) })} />
            )}
          </ControlGroup>
          <ControlGroup title={english ? 'Weight histograms' : 'Histogramas de los pesos'}>
            <Toggle label={english ? 'Log histograms' : 'Registrar histogramas'} checked={cfg.hist} onChange={(v) => up({ hist: v })} color="var(--viz-7)" />
            <Segmented label={english ? 'Every (steps)' : 'Cada (pasos)'} value={String(cfg.histEvery)} options={['100', '1000', '10000'].map((v) => ({ value: v, label: thousands(Number(v)) }))} onChange={(v) => up({ histEvery: Number(v) })} />
          </ControlGroup>
          <ControlGroup title={english ? 'Images (256×128 PNG)' : 'Imágenes (PNG de 256×128)'}>
            <Toggle label={english ? 'Log images' : 'Registrar imágenes'} checked={cfg.img} onChange={(v) => up({ img: v })} color="var(--viz-5)" />
            <Segmented label={english ? 'Every (steps)' : 'Cada (pasos)'} value={String(cfg.imgEvery)} options={['100', '1000', '10000'].map((v) => ({ value: v, label: thousands(Number(v)) }))} onChange={(v) => up({ imgEvery: Number(v) })} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Time per step' : 'Tiempo por paso'} value={`${fmtMs(full.total / N)} (${english ? 'without logging' : 'sin registro'}: ${fmtMs(base / N)})`} />
          <Readout label={english ? 'Overhead' : 'Sobrecoste'} value={pct(over)} emphasis />
          <Readout label={english ? '100,000 steps' : '100 000 pasos'} value={fmtMs(full.total)} />
          <Readout label={english ? 'Synchronizations' : 'Sincronizaciones'} value={thousands(full.syncs)} />
          <Readout label={english ? 'Log directory' : 'Directorio de registros'} value={fmtBytes(full.bytes)} />
          <Readout label={english ? 'Main thread blocked by writer' : 'Hilo principal bloqueado por el escritor'} value={fmtMs(full.blockedMs)} />
          <Callout tone={insight.tone}>
            <RichText text={insight.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '0.5rem 1rem', marginBottom: '0.6rem' }}>
          <Segmented label={english ? 'Model parameters (assumed)' : 'Parámetros del modelo (supuesto)'} value={cfg.model} options={(Object.keys(MODELS) as ModelSize[]).map((k) => ({ value: k, label: MODELS[k].label }))} onChange={(m) => up({ model: m })} />
          <div style={{ font: '400 0.78rem/1.4 var(--font-sans)', color: 'var(--ink-2)', maxWidth: '22rem' }}>
            {english ? `Step: ${M.g} ms GPU and ${M.c} ms CPU to launch; ${M.tensors} weight tensors.` : `Paso: ${M.g} ms de GPU y ${M.c} ms de CPU para lanzarlo; ${M.tensors} tensores de pesos.`}
          </div>
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>{english ? 'Breakdown of 100,000-step duration' : 'Duración de 100 000 pasos, descompuesta'}</div>
        <div style={{ display: 'flex', height: 22, borderRadius: 4, overflow: 'hidden', background: 'var(--surface-sunken)' }} role="img" aria-label={english ? 'Breakdown of total duration' : 'Descomposición de la duración total'}>
          {parts.map((p) => (
            <div key={p.label} title={`${p.label}: ${fmtMs(p.v)}`} style={{ width: `${(100 * p.v) / barMax}%`, background: p.color, opacity: p.label === (english ? 'training' : 'entrenar') ? 0.35 : 0.9 }} />
          ))}
          {inter > 0.002 * barMax && <div title={english ? 'interaction' : 'interacción'} style={{ width: `${(100 * inter) / barMax}%`, background: 'var(--ink-3)', opacity: 0.4 }} />}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.9rem', marginTop: '0.3rem', fontSize: '0.76rem', color: 'var(--ink-2)' }}>
          {parts.map((p) => (
            <span key={p.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: p.color, opacity: p.label === (english ? 'training' : 'entrenar') ? 0.35 : 0.9 }} />
              {p.label} {fmtMs(p.v)}
            </span>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.9rem' }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
            {winKind ? (english ? `Timeline for steps ${thousands(wStep - 1)} to ${thousands(wStep + 1)}` : `Cronograma de los pasos ${thousands(wStep - 1)} a ${thousands(wStep + 1)}`) : (english ? 'Timeline of three steps without logging' : 'Cronograma de tres pasos sin registro')}
          </div>
          <Segmented
            label={english ? 'Around' : 'Alrededor de'}
            value={win}
            options={[
              { value: 'scalar', label: english ? 'scalars' : 'escalares' },
              { value: 'hist', label: english ? 'histogram' : 'histograma' },
              { value: 'img', label: english ? 'image' : 'imagen' },
            ]}
            onChange={setWin}
          />
        </div>
        <svg width={W} height={96} viewBox={`0 0 ${W} 96`} role="img" aria-label={english ? 'CPU and GPU timeline around a logging step' : 'Cronograma de CPU y GPU alrededor de un paso que registra'} style={{ display: 'block', width: '100%', height: 'auto', marginTop: '0.25rem', fontFamily: 'var(--font-sans)' }}>
          {(['cpu', 'gpu'] as const).map((lane) => (
            <g key={lane}>
              <rect x={labW} y={laneY[lane]} width={px(plotW)} height={laneH} fill="var(--surface-sunken)" rx={3} />
              <text x={0} y={laneY[lane] + 16} fontSize={11} fontWeight={600} fill="var(--ink-2)">
                {lane.toUpperCase()}
              </text>
            </g>
          ))}
          {segs.map((s: Seg, i) => {
            const st = SEG_STYLE[s.kind];
            const x0 = X(Math.max(s.t0, t0));
            const x1 = X(Math.min(s.t1, t1));
            const w = Math.max(0.6, px(x1 - x0));
            const op = s.kind === 'kernel' && s.util !== undefined ? 0.35 + 0.6 * s.util : (st.opacity ?? 0.9);
            return <rect key={i} x={x0} y={laneY[s.lane] + 2} width={w} height={laneH - 4} fill={st.color} opacity={op} rx={1.5} />;
          })}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={X(t0 + t)} x2={X(t0 + t)} y1={laneY.gpu + laneH + 2} y2={laneY.gpu + laneH + 6} stroke="var(--viz-axis)" />
              <text x={X(t0 + t)} y={laneY.gpu + laneH + 17} fontSize={10} textAnchor={t === 0 ? 'start' : 'middle'} fill="var(--viz-text)">
                {t === 0 ? '0 ms' : num(t, 0)}
              </text>
            </g>
          ))}
        </svg>
        <div style={{ marginTop: '0.2rem' }}>
          <Legend items={usedKinds.map((k) => ({ label: english ? segEn[k] : SEG_STYLE[k].label, color: SEG_STYLE[k].color, kind: 'dot' as const }))} />
        </div>
      </div>
    </Widget>
  );
}
