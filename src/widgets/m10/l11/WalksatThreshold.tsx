import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, LineChart, VIZ } from '@/widgets/kit';
import { random3Sat, dpll3, walksat, median, type DpllResult, type WalkResult } from './lib';

/*
  Interactivo 4 de m10-l11: WalkSAT junto al umbral.
  Pregunta: ¿cuándo gana la búsqueda local a DPLL, qué ruido le conviene y qué no puede hacer nunca?
  Cálculo real en el navegador, por trozos para no bloquear la página: fórmulas 3-SAT aleatorias con n = 200 y
  m = αn cláusulas; cada una se resuelve con el DPLL iterativo de la lección (lib.ts, dpll3: trail, niveles, dos
  literales vigilados) y con WalkSAT SKC (lib.ts, walksat). El esfuerzo se mide en visitas a cláusulas, una unidad
  común a los dos algoritmos que no depende de la máquina.
*/

const N = 200;
const ALPHAS = [3.5, 3.6, 3.7, 3.8, 3.9, 4.0, 4.1, 4.2, 4.3, 4.4, 4.5];
const NOISES = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
const ALPHA_NOISE = 4.2;
const RUNS_NOISE = 3;
const MAX_FLIPS = 100000;
const FLIPS_TXT = '100 000';
type Mode = 'alpha' | 'noise';
type Budget = '5000' | '20000' | '100000';

const seedOf = (alpha: number, s: number, base: number) => 7919 * s + Math.round(alpha * 100) + 100003 * base;
/** dominio logarítmico en potencias de 10 que cubre los valores finitos (o uno por defecto si aún no hay datos) */
const logDomain = (vals: number[], def: [number, number]): [number, number] => {
  const v = vals.filter((x) => Number.isFinite(x) && x > 0);
  if (!v.length) return def;
  const lo = Math.pow(10, Math.floor(Math.log10(Math.min(...v))));
  const hi = Math.pow(10, Math.ceil(Math.log10(Math.max(...v))));
  return [lo, hi > lo ? hi : lo * 10];
};

export default function WalksatThreshold() {
  const [mode, setMode] = useState<Mode>('alpha');
  const [p, setP] = useState(0.5);
  const [K, setK] = useState(6);
  const [budget, setBudget] = useState<Budget>('20000');
  const [base, setBase] = useState(0);
  const [, setVersion] = useState(0);
  const dpCache = useRef(new Map<string, DpllResult>());
  const wsCache = useRef(new Map<string, WalkResult>());
  const [progress, setProgress] = useState({ done: 0, total: 1 });

  // lista de trabajos que faltan para el modo actual
  const jobs = useMemo(() => {
    const list: { kind: 'dp' | 'ws'; alpha: number; s: number; p: number; run: number }[] = [];
    if (mode === 'alpha') {
      for (let s = 0; s < K; s++)
        for (const a of ALPHAS) {
          list.push({ kind: 'dp', alpha: a, s, p, run: 0 });
          list.push({ kind: 'ws', alpha: a, s, p, run: 0 });
        }
    } else {
      for (let s = 0; s < 2 * K; s++) list.push({ kind: 'dp', alpha: ALPHA_NOISE, s, p: 0, run: 0 });
      for (let s = 0; s < 2 * K; s++) for (let run = 0; run < RUNS_NOISE; run++) for (const q of NOISES) list.push({ kind: 'ws', alpha: ALPHA_NOISE, s, p: q, run });
    }
    return list;
  }, [mode, K, p]);

  const dpKey = (a: number, s: number) => `${base}|${budget}|${a}|${s}`;
  const wsKey = (a: number, s: number, q: number, run: number) => `${base}|${a}|${s}|${q}|${run}`;

  useEffect(() => {
    let cancelled = false;
    let i = 0;
    const total = jobs.length;
    const tick = () => {
      if (cancelled) return;
      const t0 = performance.now();
      while (i < total && performance.now() - t0 < 30) {
        const j = jobs[i++];
        if (j.kind === 'dp') {
          const k = dpKey(j.alpha, j.s);
          if (!dpCache.current.has(k)) dpCache.current.set(k, dpll3(random3Sat(N, Math.round(j.alpha * N), seedOf(j.alpha, j.s, base)), Number(budget)));
        } else {
          // en el modo de ruido solo se ejecuta WalkSAT en las fórmulas que DPLL ha demostrado satisfacibles
          if (mode === 'noise' && dpCache.current.get(dpKey(j.alpha, j.s))?.status !== 'SAT') continue;
          const k = wsKey(j.alpha, j.s, j.p, j.run);
          if (!wsCache.current.has(k)) wsCache.current.set(k, walksat(random3Sat(N, Math.round(j.alpha * N), seedOf(j.alpha, j.s, base)), j.p, MAX_FLIPS, 1 + j.s * 31 + j.run * 7));
        }
      }
      setProgress({ done: i, total });
      setVersion((v) => v + 1);
      if (i < total) window.setTimeout(tick, 0);
    };
    window.setTimeout(tick, 0);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, base, budget]);

  // agregados
  const agg = (() => {
    if (mode === 'alpha') {
      const rows = ALPHAS.map((a) => {
        const dp: DpllResult[] = [];
        const ws: WalkResult[] = [];
        const wsOnSat: number[] = [];
        const dpOnSat: number[] = [];
        let wsOnUnsat = 0;
        let nUnsat = 0;
        for (let s = 0; s < K; s++) {
          const d = dpCache.current.get(dpKey(a, s));
          const w = wsCache.current.get(wsKey(a, s, p, 0));
          if (!d || !w) continue;
          dp.push(d);
          ws.push(w);
          if (d.status === 'SAT') {
            dpOnSat.push(d.work);
            wsOnSat.push(w.solved ? w.work : Infinity);
          }
          if (d.status === 'UNSAT') {
            nUnsat++;
            if (w.solved) wsOnUnsat++;
          }
        }
        const nn = dp.length;
        return {
          a,
          nn,
          sat: nn ? dp.filter((d) => d.status === 'SAT').length / nn : NaN,
          unsat: nn ? nUnsat / nn : NaN,
          limit: nn ? dp.filter((d) => d.status === 'LIMIT').length / nn : NaN,
          wsFound: nn ? ws.filter((w) => w.solved).length / nn : NaN,
          dpWork: median(dpOnSat),
          wsWork: median(wsOnSat),
          wsOnUnsat,
          nUnsat,
          ratios: dpOnSat.map((d, i) => d / wsOnSat[i]),
        };
      });
      return { rows };
    }
    const sats: number[] = [];
    for (let s = 0; s < 2 * K; s++) if (dpCache.current.get(dpKey(ALPHA_NOISE, s))?.status === 'SAT') sats.push(s);
    const rows = NOISES.map((q) => {
      const res: WalkResult[] = [];
      for (const s of sats) for (let run = 0; run < RUNS_NOISE; run++) {
        const w = wsCache.current.get(wsKey(ALPHA_NOISE, s, q, run));
        if (w) res.push(w);
      }
      return { q, n: res.length, rate: res.length ? res.filter((w) => w.solved).length / res.length : NaN, flips: median(res.map((w) => (w.solved ? w.flips : Infinity))) };
    });
    return { rows, sats: sats.length };
  })();

  const busy = progress.done < progress.total;

  let charts;
  let readouts;
  if (mode === 'alpha') {
    const rows = (agg as { rows: { a: number; nn: number; sat: number; unsat: number; limit: number; wsFound: number; dpWork: number; wsWork: number; wsOnUnsat: number; nUnsat: number; ratios: number[] }[] }).rows;
    const ok = rows.filter((r) => r.nn > 0);
    const pts = (f: (r: (typeof ok)[number]) => number) => ok.map((r) => [r.a, f(r)] as [number, number]).filter((q) => Number.isFinite(q[1]));
    const totUnsat = rows.reduce((s, r) => s + r.nUnsat, 0);
    const wsUnsat = rows.reduce((s, r) => s + r.wsOnUnsat, 0);
    const near = rows.filter((r) => r.a >= 4.1).flatMap((r) => r.ratios).filter((x) => Number.isFinite(x));
    const wsMissNear = rows.filter((r) => r.a >= 4.1).flatMap((r) => r.ratios).filter((x) => x === 0).length;
    charts = (
      <>
        <LineChart
          height={220}
          x={{ label: 'α = m/n', domain: [3.5, 4.5] }}
          y={{ label: 'fracción de fórmulas', domain: [0, 1] }}
          series={[
            { name: 'DPLL demuestra SAT', points: pts((r) => r.sat), color: VIZ(1) },
            { name: 'DPLL demuestra UNSAT', points: pts((r) => r.unsat), color: VIZ(8) },
            { name: 'WalkSAT encuentra modelo', points: pts((r) => r.wsFound), color: VIZ(3), dashed: true },
          ].filter((q) => q.points.length)}
        />
        <LineChart
          height={220}
          x={{ label: 'α = m/n', domain: [3.5, 4.5] }}
          y={{ label: 'visitas a cláusulas (mediana, satisfacibles)', log: true, domain: logDomain([...pts((r) => r.dpWork), ...pts((r) => r.wsWork)].map((q) => q[1]), [1e4, 1e8]) }}
          series={[
            { name: 'DPLL', points: pts((r) => r.dpWork), color: VIZ(1) },
            { name: `WalkSAT, p = ${p.toFixed(2)}`, points: pts((r) => r.wsWork), color: VIZ(3) },
          ].filter((q) => q.points.length)}
        />
      </>
    );
    readouts = (
      <>
        <Readout label="Insatisfacibles demostradas por DPLL · resueltas por WalkSAT" value={`${totUnsat} · ${wsUnsat}`} emphasis />
        <Readout label="Satisfacibles con α ≥ 4.1: trabajo de DPLL / de WalkSAT (mediana)" value={near.length ? `${median(near).toFixed(1)}×` : 'calculando'} emphasis />
        <Readout label="Satisfacibles con α ≥ 4.1 · sin resolver por WalkSAT" value={`${near.length} · ${wsMissNear}`} />
        <Readout label="Fórmulas en las que DPLL agota su presupuesto" value={`${rows.reduce((s, r) => s + Math.round(r.limit * r.nn), 0)}`} />
        <Callout tone="info">
          {totUnsat > 0
            ? `En las ${totUnsat} insatisfacibles WalkSAT gasta sus ${FLIPS_TXT} volteos sin poder decir nada: la búsqueda local solo sabe encontrar modelos.`
            : 'Esperando a que DPLL demuestre alguna insatisfacible.'}
        </Callout>
      </>
    );
  } else {
    const rows = (agg as { rows: { q: number; n: number; rate: number; flips: number }[]; sats: number }).rows;
    const sats = (agg as { sats: number }).sats;
    const pts = (f: (r: (typeof rows)[number]) => number) => rows.filter((r) => r.n > 0).map((r) => [r.q, f(r)] as [number, number]).filter((q) => Number.isFinite(q[1]));
    const best = rows.filter((r) => r.n > 0).sort((u, v) => v.rate - u.rate || u.flips - v.flips)[0];
    charts = (
      <>
        <LineChart height={220} marker={p} x={{ label: 'ruido p', domain: [0, 1] }} y={{ label: 'tasa de éxito', domain: [0, 1] }} series={[{ name: `éxito en ${FLIPS_TXT} volteos`, points: pts((r) => r.rate), color: VIZ(3) }].filter((q) => q.points.length)} />
        <LineChart height={220} marker={p} x={{ label: 'ruido p', domain: [0, 1] }} y={{ label: 'volteos hasta el modelo (mediana)', log: true, domain: logDomain(pts((r) => r.flips).map((q) => q[1]), [1e2, 1e5]) }} series={[{ name: 'mediana de volteos (solo si más de la mitad se resuelven)', points: pts((r) => r.flips), color: VIZ(1) }].filter((q) => q.points.length)} />
      </>
    );
    readouts = (
      <>
        <Readout label={`Fórmulas satisfacibles con α = ${ALPHA_NOISE} (de ${2 * K})`} value={String(sats)} />
        <Readout label="Mejor ruido en esta muestra" value={best ? `p = ${best.q.toFixed(1)}: ${(100 * best.rate).toFixed(0)} % de éxito` : 'calculando'} emphasis />
        <Readout label="Con p = 0 · con p = 1" value={rows[0].n && rows[10].n ? `${(100 * rows[0].rate).toFixed(0)} % · ${(100 * rows[10].rate).toFixed(0)} %` : 'calculando'} />
        <Callout tone="info">El ruido óptimo es intermedio: sin ruido, WalkSAT se queda dando vueltas en un mínimo local; con ruido 1, camina casi al azar.</Callout>
      </>
    );
  }

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setMode('alpha');
        setP(0.5);
        setK(6);
        setBudget('20000');
        setBase(0);
      }}
      hint="Cambia el ruido y mira cómo se mueve la curva de WalkSAT; en el modo de ruido, el barrido se hace sobre las satisfacibles con α = 4.2."
      controls={
        <>
          <Segmented<Mode>
            label="Experimento"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'alpha', label: 'Barrer α' },
              { value: 'noise', label: 'Barrer el ruido' },
            ]}
          />
          <Slider label="Ruido p de WalkSAT" value={p} min={0} max={1} step={0.05} onChange={setP} format={(v) => v.toFixed(2)} />
          <Slider label={mode === 'alpha' ? 'Fórmulas por cada α' : 'Fórmulas generadas (×2)'} value={K} min={2} max={12} step={2} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Segmented<Budget>
            label="Presupuesto de DPLL (decisiones)"
            value={budget}
            onChange={setBudget}
            options={[
              { value: '5000', label: '5 000' },
              { value: '20000', label: '20 000' },
              { value: '100000', label: '100 000' },
            ]}
          />
          <Button onClick={() => setBase(base + 1)}>Otras fórmulas</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Progreso del cálculo" value={busy ? `${Math.round((100 * progress.done) / Math.max(1, progress.total))} %` : 'terminado'} />
          {readouts}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>{charts}</div>
    </Widget>
  );
}
