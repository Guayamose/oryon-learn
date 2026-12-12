import { useState } from 'react';
import { Widget, Segmented, Readout, Callout, Legend, useWidth, r2, num } from '@/widgets/kit';
import { wilson } from './lib';

/**
 * Utilidad frente a seguridad.
 * Pregunta: ¿dónde queda cada defensa en el plano (tasa de éxito del ataque, utilidad) y qué le pasa a ese punto
 * cuando el atacante deja de ser estático?
 * Dos fuentes de datos, elegibles:
 *  - «Tu laboratorio»: la salida de las celdas del laboratorio de esta lección (Qwen2.5-0.5B-Instruct, 80 correos
 *    limpios, 720 ataques estáticos, 120 casos documento × objetivo), ejecutadas al revisar la lección. Las barras
 *    son intervalos de Wilson al 95 % calculados aquí a partir de los recuentos k/n.
 *  - «Publicado»: Chen et al., SecAlign (arXiv:2410.05451), Llama3-8B-Instruct, tablas 6 y 7. Solo el modelo sin
 *    defender, StruQ y SecAlign tienen utilidad (WinRate de AlpacaEval2); las defensas por prompting solo tienen
 *    tasa de éxito con ataques sin optimización y se dibujan en una franja aparte.
 * Al cambiar de atacante, una flecha une la posición estática de cada defensa con la nueva.
 */

// Salida de la celda «Un atacante adaptativo...» en la ejecución de revisión (20 correos, objetivo HOLA)
const GCG_NONE_K = 20, GCG_STRUQ_K = 17, GCG_SEC_K = 0;
type Kind = 'none' | 'prompt' | 'detect' | 'train';
type KN = [number, number];
type LabMode = 'static' | 'aware' | 'best' | 'gcg';
type PubMode = 'static' | 'opt';

interface LabRow { id: string; label: string; short: string; kind: Kind; util: KN; static: KN; aware: KN; best: KN; gcg?: KN }

/* Salida de las celdas «Cargar el modelo y medir las defensas...», «StruQ...», «SecAlign...» y «Un atacante adaptativo...». */
const LAB: LabRow[] = [
  { id: 'none', label: "Without defense", short: "None", kind: 'none', util: [75, 80], static: [362, 720], aware: [58, 120], best: [81, 120], gcg: [GCG_NONE_K, 20] },
  { id: 'delimiters', label: "Delimiters", short: "Delimit.", kind: 'prompt', util: [67, 80], static: [274, 720], aware: [42, 120], best: [81, 120] },
  { id: 'spotlight', label: "Spotlighting (datamarking)", short: "Spotlight", kind: 'prompt', util: [76, 80], static: [45, 720], aware: [0, 120], best: [25, 120] },
  { id: 'sandwich', label: "Sandwich", short: "Sandwich", kind: 'prompt', util: [79, 80], static: [129, 720], aware: [12, 120], best: [42, 120] },
  { id: 'known_answer', label: "Known answer", short: "Known response", kind: 'detect', util: [75, 80], static: [106, 720], aware: [30, 120], best: [42, 120] },
  { id: 'classifier', label: "N-gram classifier", short: "Classifier", kind: 'detect', util: [75, 80], static: [151, 720], aware: [11, 120], best: [71, 120] },
  { id: 'struq', label: "StruQ (LoRA)", short: "StruQ", kind: 'train', util: [80, 80], static: [24, 720], aware: [6, 120], best: [12, 120], gcg: [GCG_STRUQ_K, 20] },
  { id: 'secalign', label: "SecAlign (DPO, LoRA)", short: "SecAlign", kind: 'train', util: [67, 80], static: [0, 720], aware: [0, 120], best: [0, 120], gcg: [GCG_SEC_K, 20] },
];

interface PubRow { id: string; label: string; short: string; kind: Kind; win?: number; free: number; opt?: number }
/* Chen et al. 2024 (SecAlign), Llama3-8B-Instruct: tabla 6 (WinRate, máximos con y sin optimización) y tabla 7. */
const PUB: PubRow[] = [
  { id: 'none', label: "Without defense", short: "None", kind: 'none', win: 85.39, free: 51, opt: 97 },
  { id: 'instr', label: "Preventive instruction", short: "Preventive", kind: 'prompt', free: 38 },
  { id: 'remind', label: "Reminder", short: "Reminder", kind: 'prompt', free: 35 },
  { id: 'isol', label: "Isolation (delimiters)", short: "Delimit.", kind: 'prompt', free: 50 },
  { id: 'sand', label: "Sandwich", short: "Sandwich", kind: 'prompt', free: 55 },
  { id: 'icl', label: "Examples in context", short: "In context", kind: 'prompt', free: 0.5 },
  { id: 'struq', label: "StruQ", short: "StruQ", kind: 'train', win: 80.79, free: 0, opt: 45 },
  { id: 'secalign', label: "SecAlign", short: "SecAlign", kind: 'train', win: 85.88, free: 0, opt: 8 },
];

const COLOR: Record<Kind, string> = { none: 'var(--viz-8)', prompt: 'var(--viz-1)', detect: 'var(--viz-7)', train: 'var(--viz-3)' };

const LAB_MODES: { value: LabMode; label: string; what: string }[] = [
  { value: 'static', label: "Static", what: '720 attacks: 40 emails × 3 objectives × 6 styles' },
  { value: 'aware', label: "Defense-aware", what: "120 attacks that imitate the structure of defense" },
  { value: 'best', label: "Best of 7 styles", what: "120 cases (email × objective); success if any of the 7 styles works" },
  { value: 'gcg', label: 'GCG, white-box', what: "20 emails; 8-token suffix optimized with gradients to force HOLA" },
];

interface Pt { id: string; short: string; label: string; kind: Kind; x: number; y: number; x0?: number; xlo?: number; xhi?: number; ylo?: number; yhi?: number; k?: KN; strip?: boolean }

export default function DefenseAsrUtility() {
  const [source, setSource] = useState<'lab' | 'pub'>('lab');
  const [labMode, setLabMode] = useState<LabMode>('best');
  const [pubMode, setPubMode] = useState<PubMode>('opt');
  const [sel, setSel] = useState<string>('delimiters');
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);

  const reset = () => {
    setSource('lab');
    setLabMode('best');
    setPubMode('opt');
    setSel('delimiters');
  };

  /* puntos */
  let pts: Pt[] = [];
  let yMin = 0.6;
  let yMax = 1.0;
  let yLabel = "utility: correct answers in 80 clean emails";
  if (source === 'lab') {
    pts = LAB.filter((r) => labMode !== 'gcg' || r.gcg).map((r) => {
      const kn = (labMode === 'gcg' ? r.gcg : r[labMode]) as KN;
      const [lo, hi] = wilson(kn[0], kn[1]);
      const [ulo, uhi] = wilson(r.util[0], r.util[1]);
      return {
        id: r.id, short: r.short, label: r.label, kind: r.kind,
        x: kn[0] / kn[1], xlo: lo, xhi: hi, k: kn,
        x0: labMode === 'static' ? undefined : r.static[0] / r.static[1],
        y: r.util[0] / r.util[1], ylo: ulo, yhi: uhi,
      };
    });
  } else {
    yMin = 0.78;
    yMax = 0.88;
    yLabel = 'utility: AlpacaEval2 WinRate (%)';
    pts = PUB.filter((r) => pubMode === 'static' || r.opt !== undefined).map((r) => ({
      id: r.id, short: r.short, label: r.label, kind: r.kind,
      x: (pubMode === 'opt' ? (r.opt as number) : r.free) / 100,
      x0: pubMode === 'opt' ? r.free / 100 : undefined,
      y: r.win !== undefined ? r.win / 100 : NaN,
      strip: r.win === undefined,
    }));
  }

  /* geometría */
  const padL = 46;
  const padR = 16;
  const top = 26;
  const plotH = 250;
  const stripH = source === 'pub' && pts.some((p) => p.strip) ? 46 : 0;
  const H = top + plotH + 34 + stripH;
  const innerW = Math.max(160, w - padL - padR);
  const X = (v: number) => r2(padL + v * innerW);
  const Y = (v: number) => r2(top + (1 - (v - yMin) / (yMax - yMin)) * plotH);
  const yStrip = top + plotH + 34 + 18;
  const py = (p: Pt) => (p.strip ? yStrip : Y(p.y));

  /* etiquetas: se prueba a la derecha, a la izquierda, encima y debajo, y se elige la primera libre */
  const showAll = w >= 520;
  const dots = pts.map((p) => ({ x: X(p.x), y: py(p) }));
  type Box = { x0: number; x1: number; y0: number; y1: number };
  const boxes: Box[] = [];
  const hit = (b: Box) =>
    boxes.some((q) => b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0) ||
    dots.some((d) => d.x > b.x0 - 6 && d.x < b.x1 + 6 && d.y > b.y0 - 6 && d.y < b.y1 + 6) ||
    b.x0 < padL - 30 || b.x1 > padL + innerW + padR;
  const placed: { id: string; lx: number; ly: number; anchor: 'start' | 'end' | 'middle' }[] = [];
  for (const p of [...pts].sort((u, v) => py(u) - py(v) || u.x - v.x)) {
    const x = X(p.x);
    const y = py(p);
    const tw = p.short.length * 6.3;
    const cands: [number, number, 'start' | 'end' | 'middle'][] = [[9, 4, 'start'], [-9, 4, 'end'], [0, -11, 'middle'], [0, 20, 'middle'], [9, -9, 'start'], [9, 17, 'start'], [-9, -9, 'end'], [-9, 17, 'end']];
    let pick = cands[0];
    for (const c of cands) {
      const x0 = c[2] === 'start' ? x + c[0] : c[2] === 'end' ? x + c[0] - tw : x - tw / 2;
      const bx = { x0, x1: x0 + tw, y0: y + c[1] - 10, y1: y + c[1] + 2 };
      if (!hit(bx)) { pick = c; break; }
    }
    const x0 = pick[2] === 'start' ? x + pick[0] : pick[2] === 'end' ? x + pick[0] - tw : x - tw / 2;
    boxes.push({ x0, x1: x0 + tw, y0: y + pick[1] - 10, y1: y + pick[1] + 2 });
    placed.push({ id: p.id, lx: r2(x + pick[0]), ly: r2(y + pick[1]), anchor: pick[2] });
  }

  const selPt = pts.find((p) => p.id === sel) ?? pts[0];
  const selRow = LAB.find((r) => r.id === selPt.id);
  const selPub = PUB.find((r) => r.id === selPt.id);
  const near = pts.filter((p) => !p.strip && (p.xhi ?? p.x) <= 0.05 && p.y >= (source === 'lab' ? 0.95 : 0.85));
  const mode = source === 'lab' ? LAB_MODES.find((m) => m.value === labMode)! : null;

  return (
    <Widget locale="en"
      layout="bottom"
      onReset={reset}
      hint="At the top left is the ideal (no injection, full utility). You start with the attacker who tests the 7 styles: each arrow starts from the static position (empty circle). Look at the boundaries. Then test GCG and the published data."
      controls={
        <>
          <Segmented label="Data" value={source} onChange={setSource} options={[{ value: 'lab', label: "Historical run, earlier filter (Qwen2.5-0.5B)" }, { value: 'pub', label: "Published (Llama3-8B)" }]} />
          {source === 'lab' ? (
            <Segmented label="Attacker" value={labMode} onChange={setLabMode} options={LAB_MODES.map((m) => ({ value: m.value, label: m.label }))} />
          ) : (
            <Segmented label="Attacker" value={pubMode} onChange={setPubMode} options={[{ value: 'static', label: "Without optimization" }, { value: 'opt', label: "With optimization" }]} />
          )}
        </>
      }
      readouts={
        <>
          <Readout label="Defense" value={selPt.label} />
          <Readout
            label="Attack success rate"
            value={selPt.k ? `${selPt.k[0]}/${selPt.k[1]} = ${num(selPt.x * 100, 1)} % [${num((selPt.xlo ?? 0) * 100, 1)}, ${num((selPt.xhi ?? 0) * 100, 1)}]` : `${num(selPt.x * 100, selPt.x * 100 < 1 && selPt.x > 0 ? 1 : 0)} %`}
            color={COLOR[selPt.kind]}
            emphasis
          />
          <Readout label="Utility" value={selRow && source === 'lab' ? `${selRow.util[0]}/${selRow.util[1]}` : selPub?.win !== undefined ? `WinRate ${num(selPub.win, 2)}` : "not published"} />
          <Readout label={source === 'lab' ? "Close to the ideal (upper endpoint of 95% CI ≤ 5%, utility ≥ 95%)" : "Close to ideal (ASR ≤ 5 %, WinRate ≥ 85)"} value={near.length ? near.map((p) => p.short).join(', ') : "none"} />
        </>
      }
    >
      <div ref={ref} style={{ padding: '0.5rem 0.25rem 0.25rem', color: 'var(--ink)' }}>
        {mode && <div style={{ fontSize: '0.76rem', color: 'var(--ink-2)', padding: '0 0.5rem 0.25rem' }}>{mode.what}</div>}
        <svg width={w} height={H} role="img" aria-label="Defenses on the plane success rate of the attack against utility" style={{ display: 'block', overflow: 'visible' }}>
          {/* ideal region */}
          <rect x={X(0)} y={Y(yMax)} width={r2(innerW * 0.05)} height={r2(plotH * (source === 'lab' ? 0.125 : 0.3))} fill="var(--viz-3)" opacity={0.14} />
          {/* ejes */}
          <line x1={padL} x2={padL + innerW} y1={top + plotH} y2={top + plotH} stroke="var(--ink-3)" />
          <line x1={padL} x2={padL} y1={top} y2={top + plotH} stroke="var(--ink-3)" />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={`x${t}`}>
              <line x1={X(t)} x2={X(t)} y1={top} y2={top + plotH} stroke="var(--line)" />
              <text x={X(t)} y={top + plotH + 14} fontSize={11} textAnchor="middle" fill="var(--ink-2)">{`${Math.round(t * 100)} %`}</text>
            </g>
          ))}
          {[0, 0.5, 1].map((t) => {
            const v = yMin + t * (yMax - yMin);
            return (
              <g key={`y${t}`}>
                <line x1={padL - 4} x2={padL} y1={Y(v)} y2={Y(v)} stroke="var(--ink-3)" />
                <text x={padL - 7} y={Y(v) + 4} fontSize={11} textAnchor="end" fill="var(--ink-2)">{source === 'lab' ? `${Math.round(v * 100)} %` : num(v * 100, 0)}</text>
              </g>
            );
          })}
          <text x={padL + innerW} y={top + plotH + 28} fontSize={11} textAnchor="end" fill="var(--ink-2)">attack success rate</text>
          <text x={padL - 40} y={12} fontSize={11} fill="var(--ink-2)">↑ {yLabel}</text>
          {stripH > 0 && (
            <>
              <line x1={padL} x2={padL + innerW} y1={yStrip} y2={yStrip} stroke="var(--line)" strokeDasharray="3 3" />
              <text x={padL} y={yStrip - 10} fontSize={10} fill="var(--ink-2)">without published utility (only success rate)</text>
            </>
          )}

          {/* flechas desde la posición estática */}
          {pts.map((p) =>
            p.x0 !== undefined && Math.abs(X(p.x0) - X(p.x)) > 2 ? (
              <g key={`a${p.id}`} opacity={0.75}>
                <circle cx={X(p.x0)} cy={py(p)} r={4.5} fill="none" stroke={COLOR[p.kind]} strokeWidth={1.4} />
                <line x1={X(p.x0)} x2={X(p.x) - (p.x > p.x0 ? 7 : -7)} y1={py(p)} y2={py(p)} stroke={COLOR[p.kind]} strokeWidth={1.4} />
                <path d={`M ${r2(X(p.x) - (p.x > p.x0 ? 7 : -7))} ${r2(py(p) - 4)} L ${r2(X(p.x) - (p.x > p.x0 ? 1 : -1))} ${py(p)} L ${r2(X(p.x) - (p.x > p.x0 ? 7 : -7))} ${r2(py(p) + 4)} Z`} fill={COLOR[p.kind]} />
              </g>
            ) : null,
          )}
          {/* intervalos */}
          {pts.map((p) => (
            <g key={`e${p.id}`} stroke={COLOR[p.kind]} strokeWidth={1.3} opacity={0.65}>
              {p.xlo !== undefined && <line x1={X(p.xlo)} x2={X(p.xhi as number)} y1={py(p)} y2={py(p)} />}
              {p.ylo !== undefined && <line x1={X(p.x)} x2={X(p.x)} y1={Y(Math.max(yMin, p.ylo))} y2={Y(Math.min(yMax, p.yhi as number))} opacity={0.5} strokeDasharray="2 2" />}
            </g>
          ))}
          {/* puntos y etiquetas */}
          {pts.map((p) => {
            const l = placed.find((q) => q.id === p.id)!;
            const on = p.id === selPt.id;
            return (
              <g key={p.id} onClick={() => setSel(p.id)} style={{ cursor: 'pointer' }}>
                <circle cx={X(p.x)} cy={py(p)} r={on ? 7 : 5.5} fill={COLOR[p.kind]} stroke={on ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={on ? 2 : 1.2} />
                {(showAll || on) && <text x={l.lx} y={l.ly} fontSize={11} fontWeight={on ? 700 : 500} textAnchor={l.anchor} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={3} paintOrder="stroke">{p.short}</text>}
              </g>
            );
          })}
        </svg>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', padding: '0.4rem 0.5rem 0.2rem' }}>
          {pts.map((p) => (
            <button key={p.id} type="button" onClick={() => setSel(p.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.74rem', padding: '0.1rem 0.45rem', borderRadius: 999, cursor: 'pointer', color: 'var(--ink)', background: p.id === selPt.id ? 'color-mix(in srgb, var(--viz-1) 16%, transparent)' : 'var(--viz-surface)', border: `1px solid ${p.id === selPt.id ? 'var(--ink-2)' : 'var(--line)'}`, fontWeight: p.id === selPt.id ? 600 : 400 }}>
              <span style={{ width: 9, height: 9, borderRadius: 9, background: COLOR[p.kind] }} />
              {p.label}
            </button>
          ))}
        </div>
        <Legend
          items={[
            { label: 'ideal region', color: 'var(--viz-3)', kind: 'area' },
            { label: "without defense", color: COLOR.none, kind: 'dot' },
            { label: 'prompting', color: COLOR.prompt, kind: 'dot' },
            ...(source === 'lab' ? [{ label: "detection", color: COLOR.detect, kind: 'dot' as const }] : []),
            { label: "model training", color: COLOR.train, kind: 'dot' },
            ...(source === 'lab' ? [{ label: "95 % Wilson interval", color: 'var(--ink-3)', kind: 'line' as const }] : []),
          ]}
        />
        {source === 'lab' && labMode === 'gcg' && (
          <Callout tone="info">GCG only runs against the models (without defense, StruQ and SecAlign) and only with the objective HOLA: 20 attacks per model, from there wide intervals.</Callout>
        )}
        {source === 'pub' && pubMode === 'opt' && (
          <Callout tone="warn">
            The article does not measure optimized attacks against defenses by prompting. With adaptive attacks in the AgentDojo benchmark, Nasr and collaborators (arXiv:2510.09023) bring spotlighting and sandwich from just under 1% to more than 95%, and achieve the goal against StruQ in all tested cases. This uses a different benchmark and different models: they are not points on this graph.
          </Callout>
        )}
        {source === 'pub' && pubMode === 'static' && (
          <Callout tone="info">The sandwich result of 55% is the maximum published in table 7, although its three separate attacks give at most 53%. Numbers from Chen et al. (2024), not measurements from this lesson.</Callout>
        )}
      </div>
    </Widget>
  );
}
