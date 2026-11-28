import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, RichText, Legend, Player, useStepper, useWidth, useNarrow, num, fmtBytes, r2 } from '@/widgets/kit';
import { gotoBlocks, gotoTraffic } from './lib';

/*
  Interactivo 4 de m09-l20: los bucles de un GEMM de alto rendimiento (Goto, BLIS).
  Pregunta: ¿qué datos viven en qué nivel de la jerarquía mientras se calcula C = AB, y cuántas veces se lee cada uno?
  Los cinco bucles: jc (paso nc, columnas de B y C), pc (paso kc), ic (paso mc), jr (paso nr) e ir (paso mr). Se empaqueta
  B~ = B[pc, jc] (kc x nc) para L3, A~ = A[ic, pc] (mc x kc) para L2, y cada microtira de B~ (kc x nr) se queda en L1
  mientras el micronúcleo recorre las microtiras de A~. Tamaños de bloque con las reglas explícitas de gotoBlocks()
  (mitad de L1, L2 y L3) y tráfico con gotoTraffic(): A se lee ceil(N/nc) veces, B una vez y C se lee y escribe
  ceil(N/kc) veces. Es el mismo recuento que verifica la celda «Goto en miniatura» de la lección.
*/

type Lvl = 'jc' | 'pc' | 'ic' | 'jr' | 'ir';
const ORDER: Lvl[] = ['jc', 'pc', 'ic', 'jr', 'ir'];
const LVL_LABEL: Record<Lvl, string> = { jc: 'Bucle 5 · jc', pc: 'Bucle 4 · pc', ic: 'Bucle 3 · ic', jr: 'Bucle 2 · jr', ir: 'Bucle 1 · ir' };
const COL = { B: 'var(--viz-3)', A: 'var(--viz-2)', L1: 'var(--viz-7)', C: 'var(--viz-5)' };

export default function GotoGemm({ locale = 'es' }: { locale?: Locale }) {
  const loc = (es: string, en: string) => locale === 'en' ? en : es;
  const [dtype, setDtype] = useState<'f32' | 'f64'>('f32');
  const [L1k, setL1k] = useState(48);
  const [L2k, setL2k] = useState(2048);
  const [L3m, setL3m] = useState(36);
  const [N, setN] = useState(4096);
  const [lvl, setLvl] = useState<Lvl>('pc');
  const [idx, setIdx] = useState<Record<Lvl, number>>({ jc: 0, pc: 2, ic: 1, jr: 0, ir: 0 });
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620);

  const s = dtype === 'f32' ? 4 : 8;
  const Wv = 32 / s; // carriles de un ymm
  const mr = 6;
  const nr = dtype === 'f32' ? 16 : 8;
  const { kc, mc, nc } = useMemo(() => gotoBlocks({ s, mr, nr, L1: L1k * 1024, L2: L2k * 1024, L3: L3m * 2 ** 20 }), [s, nr, L1k, L2k, L3m]);
  const tr = gotoTraffic(N, kc, nc);

  const cd = (a: number, b: number) => Math.ceil(a / b);
  const counts: Record<Lvl, number> = {
    jc: cd(N, nc),
    pc: cd(N, kc),
    ic: cd(N, mc),
    jr: 0,
    ir: 0,
  };
  const jc = Math.min(idx.jc, counts.jc - 1);
  const pc = Math.min(idx.pc, counts.pc - 1);
  const ic = Math.min(idx.ic, counts.ic - 1);
  const ncEff = Math.min(nc, N - jc * nc);
  const mcEff = Math.min(mc, N - ic * mc);
  const kcEff = Math.min(kc, N - pc * kc);
  counts.jr = cd(ncEff, nr);
  counts.ir = cd(mcEff, mr);
  const jr = Math.min(idx.jr, counts.jr - 1);
  const ir = Math.min(idx.ir, counts.ir - 1);
  const cur: Record<Lvl, number> = { jc, pc, ic, jr, ir };

  const stepper = useStepper(counts[lvl], { interval: 700 });
  useEffect(() => {
    stepper.setStep(cur[lvl]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lvl]);
  useEffect(() => {
    const st = stepper.step;
    if (st === cur[lvl]) return;
    setIdx((prev) => {
      const next = { ...prev, [lvl]: st };
      for (const l of ORDER.slice(ORDER.indexOf(lvl) + 1)) next[l] = 0;
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepper.step]);

  // geometría: B arriba a la derecha, A abajo a la izquierda, C abajo a la derecha
  const Wd = Math.max(280, width);
  const gap = narrow ? 10 : 18;
  const S = Math.min(narrow ? 180 : 250, (Wd - gap - 8) / 2);
  const x0 = r2((Wd - (2 * S + gap)) / 2);
  const A0 = { x: x0, y: S + gap + 14 };
  const B0 = { x: x0 + S + gap, y: 14 };
  const C0 = { x: x0 + S + gap, y: S + gap + 14 };
  const H = 2 * S + gap + 22;
  const sc = S / N;
  const rect = (o: { x: number; y: number }, r0: number, c0: number, rows: number, cols: number, minPx = 0) => ({
    x: r2(o.x + c0 * sc),
    y: r2(o.y + r0 * sc),
    width: r2(Math.max(minPx, cols * sc)),
    height: r2(Math.max(minPx, rows * sc)),
  });

  // progreso de C: cuántas rebanadas de k ha recibido cada bloque (ic, jc)
  const cBlocks: { r: number; c: number; frac: number; key: string }[] = [];
  for (let jb = 0; jb < counts.jc; jb++) {
    for (let ib = 0; ib < counts.ic; ib++) {
      let done = 0;
      if (jb < jc) done = counts.pc;
      else if (jb === jc) done = pc + (ib < ic ? 1 : ib === ic ? 0.5 : 0);
      cBlocks.push({ r: ib * mc, c: jb * nc, frac: done / counts.pc, key: `${ib}-${jb}` });
    }
  }

  const flops = 2 * N ** 3;
  const bytes = s * (tr.A + tr.B + tr.Cr + tr.Cw);
  const ideal = flops / (s * 4 * N * N);

  // micronúcleo
  const cellW = Math.min(narrow ? 15 : 20, (Wd - 80) / nr);
  const mkH = 6 + (mr + 1) * (cellW + 2) + 4;
  const mkX = r2((Wd - (nr * cellW + 46)) / 2) + 46;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setDtype('f32');
        setL1k(48);
        setL2k(2048);
        setL3m(36);
        setN(4096);
        setLvl('pc');
        setIdx({ jc: 0, pc: 2, ic: 1, jr: 0, ir: 0 });
      }}
      hint={loc("Elige qué bucle avanzar y reprodúcelo. Después encoge las cachés: los bloques se achican y crece el número de veces que se relee C o A.", "Choose which loop to advance and play it. Then shrink the caches: blocks shrink and C or A must be reread more often.")}
      controls={
        <>
          <Segmented label={loc("Bucle que avanzas", "Loop to advance")} value={lvl} options={ORDER.map((l) => ({ value: l, label: narrow ? l : locale === 'en' ? LVL_LABEL[l].replace('Bucle', 'Loop') : LVL_LABEL[l] }))} onChange={setLvl} />
          <Player stepper={stepper} label={(k) => `${lvl} = ${k} ${loc('de', 'of')} ${counts[lvl]}`} />
          <Segmented
            label={loc("Tipo (micronúcleo)", "Type (microkernel)")}
            value={dtype}
            options={[
              { value: 'f32', label: 'float32 · 6 × 16' },
              { value: 'f64', label: 'float64 · 6 × 8' },
            ]}
            onChange={setDtype}
          />
          <Slider label={loc("L1 por núcleo (KiB)", "L1 per core (KiB)")} value={L1k} min={16} max={64} step={8} onChange={setL1k} format={(v) => `${v}`} />
          <Slider label={loc("L2 por núcleo (KiB)", "L2 per core (KiB)")} value={L2k} min={256} max={4096} step={256} onChange={setL2k} format={(v) => `${v}`} />
          <Slider label="L3 (MiB)" value={L3m} min={2} max={64} step={1} onChange={setL3m} format={(v) => `${v}`} />
          <Slider label={loc("Tamaño $N$ (m = n = k)", "Size $N$ (m = n = k)")} value={N} min={1024} max={8192} step={512} onChange={setN} format={(v) => `${v}`} />
        </>
      }
      readouts={
        <>
          <Readout label={loc("Bloques $k_c \\cdot m_c \\cdot n_c$", "Blocks $k_c \\cdot m_c \\cdot n_c$")} value={`${kc} · ${mc} · ${nc}`} emphasis />
          <Readout label={loc("$\\tilde{\\mat{B}}$ ($k_c \\times n_c$) en L3", "$\\tilde{\\mat{B}}$ ($k_c \\times n_c$) in L3")} value={`${fmtBytes(kc * nc * s)} ${loc('de', 'of')} ${L3m} MiB`} color={COL.B} />
          <Readout label={loc("$\\tilde{\\mat{A}}$ ($m_c \\times k_c$) en L2", "$\\tilde{\\mat{A}}$ ($m_c \\times k_c$) in L2")} value={`${fmtBytes(mc * kc * s)} ${loc('de', 'of')} ${fmtBytes(L2k * 1024)}`} color={COL.A} />
          <Readout label={loc("Microtira de $\\tilde{\\mat{B}}$ ($k_c \\times n_r$) en L1", "Micro-panel of $\\tilde{\\mat{B}}$ ($k_c \\times n_r$) in L1")} value={`${fmtBytes(kc * nr * s)} ${loc('de', 'of')} ${L1k} KiB`} color={COL.L1} />
          <Readout label={loc("Accesos a memoria por elemento", "Memory accesses per element")} value={`A ${tr.perA} · B 1 · C ${tr.perC} + ${tr.perC}`} />
          <Readout label={loc("Intensidad: este esquema · ideal", "Intensity: this scheme · ideal")} value={`${num(flops / bytes, 0)} · ${num(ideal, 0)} flop/B`} />
          <Readout label={loc("Registros ymm del micronúcleo", "Microkernel ymm registers")} value={`${(mr * nr) / Wv + nr / Wv + 1} ${loc('de', 'of')} 16`} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${Wd} ${H}`} width="100%" height={H} style={{ display: 'block' }} role="img" aria-label={loc("Matrices A, B y C con los bloques empaquetados resaltados", "Matrices A, B and C with packed blocks highlighted")}>
          {/* marcos */}
          {[
            { o: A0, t: `A (${N} × ${N})` },
            { o: B0, t: `B (${N} × ${N})` },
            { o: C0, t: 'C' },
          ].map(({ o, t }) => (
            <g key={t}>
              <rect x={o.x} y={o.y} width={r2(S)} height={r2(S)} fill="var(--viz-surface)" stroke="var(--ink-3)" strokeWidth={1} />
              <text x={o.x} y={o.y - 4} style={{ fill: 'var(--ink-2)', font: '600 11px var(--font-sans)' }}>
                {t}
              </text>
            </g>
          ))}
          {/* progreso de C */}
          {cBlocks.map((b) => (
            <rect key={b.key} {...rect(C0, b.r, b.c, Math.min(mc, N - b.r), Math.min(nc, N - b.c))} fill={COL.C} fillOpacity={0.05 + 0.4 * b.frac} stroke="var(--line)" strokeWidth={0.5} />
          ))}
          {/* rejilla de bloques de k en A y B */}
          {Array.from({ length: counts.pc - 1 }, (_, q) => (
            <g key={`kq${q}`}>
              <line x1={r2(A0.x + (q + 1) * kc * sc)} y1={A0.y} x2={r2(A0.x + (q + 1) * kc * sc)} y2={r2(A0.y + S)} stroke="var(--line)" strokeWidth={0.75} />
              <line x1={B0.x} y1={r2(B0.y + (q + 1) * kc * sc)} x2={r2(B0.x + S)} y2={r2(B0.y + (q + 1) * kc * sc)} stroke="var(--line)" strokeWidth={0.75} />
            </g>
          ))}
          {/* B~ en L3 y su microtira en L1 */}
          <rect {...rect(B0, pc * kc, jc * nc, kcEff, ncEff)} fill={COL.B} fillOpacity={0.35} stroke={COL.B} strokeWidth={1.5} />
          <rect {...rect(B0, pc * kc, jc * nc + jr * nr, kcEff, Math.min(nr, ncEff - jr * nr), 5)} fill={COL.L1} fillOpacity={0.95} />
          {/* A~ en L2 y su microtira */}
          <rect {...rect(A0, ic * mc, pc * kc, mcEff, kcEff)} fill={COL.A} fillOpacity={0.35} stroke={COL.A} strokeWidth={1.5} />
          <rect {...rect(A0, ic * mc + ir * mr, pc * kc, Math.min(mr, mcEff - ir * mr), kcEff, 5)} fill={COL.A} fillOpacity={0.95} />
          {/* bloque de C que se actualiza y su tesela en registros */}
          <rect {...rect(C0, ic * mc, jc * nc, mcEff, ncEff)} fill="none" stroke={COL.C} strokeWidth={1.75} strokeDasharray="4 3" />
          <rect {...rect(C0, ic * mc + ir * mr, jc * nc + jr * nr, Math.min(mr, mcEff - ir * mr), Math.min(nr, ncEff - jr * nr), 7)} fill={COL.C} fillOpacity={1} />
          <circle cx={r2(C0.x + (jc * nc + jr * nr + nr / 2) * sc + 3)} cy={r2(C0.y + (ic * mc + ir * mr + mr / 2) * sc + 3)} r={10} fill="none" stroke={COL.C} strokeWidth={1.5} />
          {/* guías: la fila de la tesela y la columna de la microtira */}
          <line x1={r2(C0.x + (jc * nc + jr * nr) * sc + 1)} y1={r2(B0.y + (pc * kc + kcEff) * sc)} x2={r2(C0.x + (jc * nc + jr * nr) * sc + 1)} y2={r2(C0.y + (ic * mc + ir * mr) * sc)} stroke={COL.L1} strokeWidth={1} strokeDasharray="2 3" />
          <line x1={r2(A0.x + (pc * kc + kcEff) * sc)} y1={r2(A0.y + (ic * mc + ir * mr) * sc + 1)} x2={r2(C0.x + (jc * nc + jr * nr) * sc)} y2={r2(A0.y + (ic * mc + ir * mr) * sc + 1)} stroke={COL.A} strokeWidth={1} strokeDasharray="2 3" />
          {!narrow && (
            <text x={x0} y={r2(14 + S / 2)} style={{ fill: 'var(--ink-2)', font: '400 11px var(--font-sans)' }}>
              <tspan x={x0} dy={0}>{`jc = ${jc} · pc = ${pc} · ic = ${ic}`}</tspan>
              <tspan x={x0} dy={16}>{`jr = ${jr} · ir = ${ir}`}</tspan>
              <tspan x={x0} dy={22} style={{ fill: 'var(--ink-3)' }}>{loc('C se ha leído y escrito', 'C has been read and written')}</tspan>
              <tspan x={x0} dy={15} style={{ fill: 'var(--ink-3)' }}>{`${pc + 1} ${loc('de', 'of')} ${counts.pc} ${loc('veces', 'times')}`}</tspan>
            </text>
          )}
        </svg>
        {/* micronúcleo */}
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0' }}>
          <RichText text={locale === 'en' ? String.raw`Microkernel $${mr} \times ${nr}$: for $p = 0, \dots, ${kcEff - 1}$, $c_{ij} \mathrel{+}= \tilde a_{ip}\,\tilde b_{pj}$. Each box is a ymm register of ${Wv} ${dtype === 'f32' ? 'float32' : 'float64'} values: at each $p$, one FMA per $\mat{C}$ box.` : String.raw`Micronúcleo $${mr} \times ${nr}$: para $p = 0, \dots, ${kcEff - 1}$, $c_{ij} \mathrel{+}= \tilde a_{ip}\,\tilde b_{pj}$. Cada recuadro es un registro ymm de ${Wv} ${dtype === 'f32' ? 'float32' : 'float64'}: en cada $p$, una FMA por recuadro de $\mat{C}$.`} />
        </div>
        <svg viewBox={`0 0 ${Wd} ${mkH}`} width="100%" height={mkH} style={{ display: 'block', marginTop: 4 }} role="img" aria-label={loc("Micronúcleo: tesela de C en registros, columna de A difundida y fila de B", "Microkernel: C tile in registers, broadcast A column and B row")}>
          {/* fila de B */}
          {Array.from({ length: nr }, (_, j) => (
            <rect key={`b${j}`} x={r2(mkX + j * cellW)} y={6} width={r2(cellW - 2)} height={r2(cellW - 2)} rx={2} fill={COL.L1} fillOpacity={0.6} />
          ))}
          {Array.from({ length: nr / Wv }, (_, q) => (
            <rect key={`breg${q}`} x={r2(mkX + q * Wv * cellW - 1)} y={5} width={r2(Wv * cellW)} height={r2(cellW)} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} rx={3} />
          ))}
          {/* columna de A, difundida */}
          {Array.from({ length: mr }, (_, i) => (
            <rect key={`a${i}`} x={r2(mkX - 30)} y={r2(6 + (i + 1) * (cellW + 2))} width={r2(cellW - 2)} height={r2(cellW - 2)} rx={2} fill={COL.A} fillOpacity={0.6} />
          ))}
          {/* tesela de C: un registro por cada Wv columnas de cada fila */}
          {Array.from({ length: mr }, (_, i) =>
            Array.from({ length: nr }, (_, j) => (
              <rect key={`c${i}-${j}`} x={r2(mkX + j * cellW)} y={r2(6 + (i + 1) * (cellW + 2))} width={r2(cellW - 2)} height={r2(cellW - 2)} rx={2} fill={COL.C} fillOpacity={0.35} />
            )),
          )}
          {Array.from({ length: mr }, (_, i) =>
            Array.from({ length: nr / Wv }, (_, q) => (
              <rect key={`creg${i}-${q}`} x={r2(mkX + q * Wv * cellW - 1)} y={r2(6 + (i + 1) * (cellW + 2) - 1)} width={r2(Wv * cellW)} height={r2(cellW)} fill="none" stroke={COL.C} strokeWidth={1.25} rx={3} />
            )),
          )}
        </svg>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: locale === 'en' ? String.raw`$\tilde{\mat{B}}$ packed: L3` : String.raw`$\tilde{\mat{B}}$ empaquetado: L3`, color: COL.B, kind: 'area' },
            { label: locale === 'en' ? String.raw`$\tilde{\mat{A}}$ packed: L2` : String.raw`$\tilde{\mat{A}}$ empaquetado: L2`, color: COL.A, kind: 'area' },
            { label: locale === 'en' ? String.raw`micro-panel of $\tilde{\mat{B}}$: L1` : String.raw`microtira de $\tilde{\mat{B}}$: L1`, color: COL.L1, kind: 'area' },
            { label: loc("tesela de C: registros (más oscuro, más pasadas acumuladas)", "C tile: registers (darker means more accumulated passes)"), color: COL.C, kind: 'area' },
          ]}
        />
      </div>
      <div style={{ font: '400 0.78rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
        <RichText text={loc("Reglas de bloque del modelo: la microtira de $\\tilde{\\mat{B}}$ ocupa la mitad de L1, $\\tilde{\\mat{A}}$ la mitad de L2 y $\\tilde{\\mat{B}}$ la mitad de L3.", "Model block rules: the $\\tilde{\\mat{B}}$ micro-panel occupies half of L1, $\\tilde{\\mat{A}}$ half of L2 and $\\tilde{\\mat{B}}$ half of L3.")} />
      </div>
    </Widget>
  );
}
