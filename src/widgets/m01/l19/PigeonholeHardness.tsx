import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Button, Readout, Callout, RichText, LineChart, Legend, useWidth, type Series } from '@/widgets/kit';
import { dpllGen, dpllTrace, median, mulberry, php, r2, randomKSat, type FastResult } from './lib';

/*
  Interactivo 4 de m01-l19: por qué el palomar es difícil para la resolución.
  Pregunta: ¿cómo crece el coste de demostrar PHP(n+1, n) frente a fórmulas aleatorias del mismo tamaño?
  Para n de 3 a 9 se mide (en directo, en segundo plano) el árbol de DPLL sobre PHP(n+1, n), el tamaño de la
  refutación en árbol que se extrae de él (n ≤ 6) y la mediana del árbol en 3-SAT aleatorio con el mismo número de
  variables en el umbral (α = 4.26). A la derecha, una asignación crítica: n palomas en n huecos distintos y una
  paloma fuera, que falsifica una sola cláusula. Son los objetos del argumento de Haken.
*/

const NMIN = 3;
const NMAX = 9;
const NRAND = 11;
const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
const binom2 = (n: number) => (n * (n - 1)) / 2;
const fmt = (x: number) => (x < 1e4 ? String(Math.round(x)) : Math.round(x).toLocaleString('es-ES').replace(/\./g, ' '));

interface Row {
  php?: FastResult;
  proof?: number;
  rand: number[];
}

export default function PigeonholeHardness({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(5);
  const [rows, setRows] = useState<Record<number, Row>>({});
  const [busy, setBusy] = useState<string>('');
  const [crit, setCrit] = useState(0);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 560;
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const R: Record<number, Row> = {};
    for (let h = NMIN; h <= NMAX; h++) R[h] = { rand: [] };
    // trabajos: refutaciones pequeñas, aleatorias y palomar en orden creciente (el de n = 9 es el más caro)
    type Job = { kind: 'php' | 'rand'; h: number; s?: number };
    const jobs: Job[] = [];
    for (let h = NMIN; h <= NMAX; h++) {
      for (let s = 0; s < NRAND; s++) jobs.push({ kind: 'rand', h, s });
      jobs.push({ kind: 'php', h });
    }
    let j = 0;
    let gen: Generator<number, FastResult, void> | null = null;
    let cur: Job | null = null;
    let timer = 0;
    const tick = () => {
      if (!alive.current) return;
      const t0 = performance.now();
      while (performance.now() - t0 < 24) {
        if (!gen) {
          if (j >= jobs.length) break;
          cur = jobs[j++];
          const N = cur.h * (cur.h + 1);
          if (cur.kind === 'php') {
            if (cur.h <= 6) {
              const t = dpllTrace(php(cur.h + 1, cur.h), N, { unit: true, pure: false, heuristic: 'jw' }, 5000);
              R[cur.h].proof = t.proof?.length;
            }
            gen = dpllGen(php(cur.h + 1, cur.h), N, 5_000_000, 4000);
          } else gen = dpllGen(randomKSat(N, Math.round(4.26 * N), 3, mulberry(5000 + N * 31 + cur.s!)), N, 2_000_000, 4000);
          setBusy(cur.kind === 'php' ? `${en ? 'pigeonhole' : 'palomar'} n = ${cur.h}` : `${en ? 'random with' : 'aleatorias con'} ${N} ${en ? 'variables' : 'variables'}`);
        }
        const r = gen.next();
        if (r.done) {
          if (cur!.kind === 'php') R[cur!.h].php = r.value;
          else R[cur!.h].rand.push(r.value.nodes);
          gen = null;
        }
      }
      setRows({ ...R });
      if (j >= jobs.length && !gen) {
        setBusy('');
        return;
      }
      timer = window.setTimeout(tick, 0);
    };
    timer = window.setTimeout(tick, 30);
    return () => {
      alive.current = false;
      window.clearTimeout(timer);
    };
  }, []);

  const series: Series[] = useMemo(() => {
    const s: Series[] = [];
    const pp: [number, number][] = [];
    const pr: [number, number][] = [];
    const rr: [number, number][] = [];
    const ff: [number, number][] = [];
    for (let h = NMIN; h <= NMAX; h++) {
      const r = rows[h];
      ff.push([h, fact(h)]);
      if (!r) continue;
      if (r.php) pp.push([h, r.php.nodes]);
      if (r.proof) pr.push([h, r.proof]);
      if (r.rand.length === NRAND) rr.push([h, median(r.rand)]);
    }
    s.push({ name: en ? 'n! (reference)' : 'n! (referencia)', points: ff, color: 'var(--ink-3)', dashed: true });
    if (pp.length) s.push({ name: en ? 'pigeonhole: DPLL nodes' : 'palomar: nodos de DPLL', points: pp, color: 'var(--viz-8)' });
    if (pr.length) s.push({ name: en ? 'pigeonhole: refutation lines' : 'palomar: líneas de la refutación', points: pr, color: 'var(--viz-7)' });
    if (rr.length) s.push({ name: en ? 'random at threshold: median nodes' : 'aleatoria en el umbral: mediana de nodos', points: rr, color: 'var(--viz-1)' });
    return s;
  }, [rows, en]);

  const row = rows[n];
  const N = n * (n + 1);
  const M = n + 1 + n * binom2(n + 1);

  // asignación crítica: permutación aleatoria de n palomas en n huecos, una paloma fuera
  const ca = useMemo(() => {
    const rnd = mulberry(1000 * n + crit);
    const out = Math.floor(rnd() * (n + 1));
    const holes = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const k = Math.floor(rnd() * (i + 1));
      [holes[i], holes[k]] = [holes[k], holes[i]];
    }
    const at: number[] = [];
    let q = 0;
    for (let p = 0; p <= n; p++) at.push(p === out ? -1 : holes[q++]);
    return { out, at };
  }, [n, crit]);

  const G = Math.min(narrow ? 30 : 26, Math.floor((narrow ? width - 60 : 250) / n));
  const gw = r2(28 + n * G + 8);
  const gh = r2(22 + (n + 1) * G + 6);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setN(5);
        setCrit(0);
      }}
      hint={en ? 'Move n and compare the curves on a logarithmic scale. Change the critical assignment: exactly one clause always fails.' : 'Mueve n y compara las curvas en escala logarítmica. Cambia de asignación crítica: siempre falla una única cláusula.'}
      controls={
        <>
          <Slider label={en ? 'Holes n (pigeons n + 1)' : 'Huecos n (palomas n + 1)'} value={n} min={NMIN} max={NMAX} step={1} onChange={setN} format={(v) => String(v)} />
          <Button onClick={() => setCrit(crit + 1)}>{en ? 'Another critical assignment' : 'Otra asignación crítica'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Variables / clauses' : 'Variables / cláusulas'} value={`${N} / ${M}`} />
          <Readout label={en ? 'Pigeonhole: DPLL tree nodes' : 'Palomar: nodos del árbol de DPLL'} value={row?.php ? fmt(row.php.nodes) : (en ? 'calculating…' : 'calculando…')} color="var(--viz-8)" />
          <Readout label={en ? 'Pigeonhole: conflict leaves' : 'Palomar: hojas de conflicto'} value={row?.php ? `${fmt(row.php.conflicts)}  (n! = ${fmt(fact(n))})` : '…'} />
          <Readout label={en ? 'Pigeonhole: tree refutation lines' : 'Palomar: líneas de la refutación en árbol'} value={n > 6 ? (en ? 'not extracted (n > 6)' : 'no se extrae (n > 6)') : row?.proof ? fmt(row.proof) : '…'} color="var(--viz-7)" />
          <Readout label={`${en ? 'Random with' : 'Aleatoria con'} ${N} ${en ? 'variables: median nodes' : 'variables: mediana de nodos'}`} value={row && row.rand.length === NRAND ? fmt(median(row.rand)) : '…'} color="var(--viz-1)" />
          {busy && <Readout label={en ? 'Measuring' : 'Midiendo'} value={busy} />}
          <Callout tone="info">
            <RichText text={en ? `A human proves this by counting: each of the $${n + 1}$ pigeons occupies a different hole, so at least $${n + 1}$ holes are needed but there are only $${n}$. Resolution cannot count: it only combines disjunctions of literals.` : `Un humano lo demuestra contando: cada una de las $${n + 1}$ palomas ocupa un hueco distinto, así que harían falta al menos $${n + 1}$ huecos y solo hay $${n}$. La resolución no puede contar: solo combina disyunciones de literales.`} />
          </Callout>
        </>
      }
    >
      <div ref={wref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) auto', gap: '0.75rem', alignItems: 'start', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <LineChart series={series} x={{ label: en ? 'n (holes)' : 'n (huecos)', domain: [NMIN, NMAX] }} y={{ label: en ? 'size' : 'tamaño', log: true, domain: [1, 2e6] }} height={narrow ? 250 : 300} marker={n} endDots={false} />
        </div>
        <div style={{ minWidth: 0, justifySelf: 'center' }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem', textAlign: 'center' }}>{en ? 'A critical assignment' : 'Una asignación crítica'}</div>
          <svg viewBox={`0 0 ${gw} ${gh}`} width={gw} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Pigeonhole critical assignment' : 'Asignación crítica del palomar'}>
            {Array.from({ length: n }, (_, j) => (
              <text key={`h${j}`} x={r2(28 + j * G + G / 2)} y={14} textAnchor="middle" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {j + 1}
              </text>
            ))}
            {ca.at.map((h, p) => {
              const out = p === ca.out;
              const y = 22 + p * G;
              return (
                <g key={p}>
                  <text x={20} y={r2(y + G / 2 + 4)} textAnchor="end" style={{ font: `${out ? 700 : 500} 10.5px var(--font-sans)`, fill: out ? 'var(--viz-8)' : 'var(--ink-3)' }}>
                    {p + 1}
                  </text>
                  {out && <rect x={25} y={r2(y + 1)} width={r2(n * G + 6)} height={r2(G - 2)} rx={4} fill="none" stroke="var(--viz-8)" strokeWidth={1.8} strokeDasharray="4 3" />}
                  {Array.from({ length: n }, (_, j) => (
                    <g key={j}>
                      <rect x={r2(28 + j * G + 1)} y={r2(y + 2)} width={G - 2} height={G - 4} rx={3} fill="var(--viz-surface)" stroke="var(--line)" />
                      {h === j && <circle cx={r2(28 + j * G + G / 2)} cy={r2(y + G / 2)} r={r2(G * 0.28)} fill="var(--viz-1)" />}
                    </g>
                  ))}
                </g>
              );
            })}
          </svg>
          <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-2)', maxWidth: 300, marginTop: '0.25rem' }}>
            <RichText text={en ? `Rows: pigeons; columns: holes. Pigeon ${ca.out + 1} is left out and only its clause $p_{${ca.out + 1},1} \\lor \\dots \\lor p_{${ca.out + 1},${n}}$ fails. There are $(n+1)\\,n! = ${fmt((n + 1) * fact(n))}$ such assignments.` : `Filas: palomas; columnas: huecos. La paloma ${ca.out + 1} se queda fuera y solo falla su cláusula $p_{${ca.out + 1},1} \\lor \\dots \\lor p_{${ca.out + 1},${n}}$. Hay $(n+1)\\,n! = ${fmt((n + 1) * fact(n))}$ asignaciones así.`} />
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={[{ label: en ? 'pigeon in hole' : 'paloma en el hueco', color: 'var(--viz-1)', kind: 'dot' }, { label: en ? 'falsified clause' : 'cláusula falsificada', color: 'var(--viz-8)', kind: 'dash' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
