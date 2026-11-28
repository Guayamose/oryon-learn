import { useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Select, ControlGroup, Readout, Callout, RichText, Player, useStepper } from '@/widgets/kit';
import { r2, mono, tint, num, useElementWidth } from './lib';

type Op = 'agg' | 'transform' | 'filter';
type AggF = 'mean' | 'std' | 'size' | 'max';
type TrF = 'mean' | 'center' | 'zscore';
type FiF = 'size' | 'mean';

const KEYS = ['A', 'B', 'C'];
const GCOL: Record<string, string> = { A: 'var(--viz-1)', B: 'var(--viz-2)', C: 'var(--viz-7)' };
const ACC = [0.71, 0.82, 0.64, 0.86, 0.69, 0.75, 0.78, 0.73];
const CFG0 = ['B', 'A', 'C', 'A', 'B', 'B', 'A', 'B'];
const C_OUT = 'var(--viz-3)'; // aguamarina: distinto de los tres grupos y del rojo de NaN
const C_NA = 'var(--viz-8)';

const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
/** desviación típica muestral (ddof=1, la de pandas): NaN con un solo elemento */
const std = (x: number[]) => {
  if (x.length < 2) return NaN;
  const m = mean(x);
  return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1));
};

const AGG_CODE: Record<AggF, string> = { mean: '"mean"', std: '"std"', size: '"size"', max: '"max"' };
const TR_CODE: Record<TrF, string> = { mean: '"mean"', center: 'lambda s: s - s.mean()', zscore: 'lambda s: (s - s.mean()) / s.std()' };
const FI_CODE: Record<FiF, string> = { size: 'lambda g: len(g) >= 2', mean: 'lambda g: g["acc"].mean() > 0.75' };

/**
 * Interactivo 2 de m00-l09: groupby en tres actos.
 * Una tabla de 8 ejecuciones se divide por configuración (split), cada grupo se procesa (apply) y los resultados se
 * recombinan (combine). Con agg sale una fila por grupo indexada por la clave; con transform, una fila por fila
 * original, alineada con el índice de df; con filter, un subconjunto de las filas originales.
 */
export default function GroupbyThreeActs({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [cfg, setCfg] = useState<string[]>(CFG0);
  const [op, setOp] = useState<Op>('transform');
  const [aggF, setAggF] = useState<AggF>('mean');
  const [trF, setTrF] = useState<TrF>('mean');
  const [fiF, setFiF] = useState<FiF>('size');
  const stepper = useStepper(4, { interval: 1300, startAtEnd: true });
  const s = Math.min(stepper.step, 3);
  const [ref, W] = useElementWidth<HTMLDivElement>(620);
  const toEnd = () => {
    stepper.setPlaying(false);
    stepper.setStep(3);
  };

  const n = ACC.length;
  const groups = KEYS.filter((k) => cfg.includes(k)); // claves presentes, ordenadas (sort=True)
  const members: Record<string, number[]> = Object.fromEntries(groups.map((k) => [k, cfg.flatMap((c, i) => (c === k ? [i] : []))]));
  const vals = (k: string) => members[k].map((i) => ACC[i]);

  // resultados por grupo
  const aggOf = (k: string): number => {
    const v = vals(k);
    return aggF === 'mean' ? mean(v) : aggF === 'std' ? std(v) : aggF === 'size' ? v.length : Math.max(...v);
  };
  const trOf = (i: number): number => {
    const v = vals(cfg[i]);
    const m = mean(v);
    return trF === 'mean' ? m : trF === 'center' ? ACC[i] - m : (ACC[i] - m) / std(v);
  };
  const keep = (k: string): boolean => (fiF === 'size' ? vals(k).length >= 2 : mean(vals(k)) > 0.75);
  const filterNote = (k: string) => (fiF === 'size' ? `len = ${vals(k).length}` : `${en ? 'mean' : 'media'} = ${num(mean(vals(k)))}`);

  /* ------------------------------ geometría ------------------------------ */
  const narrow = W < 470;
  const pitch = 28;
  const ch = 22;
  const gap = 16;
  const top = 34;
  const wIdx = 24;
  const wCfg = 28;
  const wAcc = narrow ? 44 : 50;
  const xCfg = wIdx + 4;
  const xAcc = xCfg + wCfg + 4;
  const rowW = xAcc + wAcc;
  const xBr = rowW + 8; // corchete del grupo
  const xRes = rowW + (narrow ? 50 : 66); // resultados del apply
  const wRes = narrow ? 50 : 58;
  const outKeyW = 26;
  const CW = Math.min(W, 480); // ancho del contenido, centrado en el lienzo
  const ox = r2((W - CW) / 2);
  const xOut = Math.max(xRes + wRes + 24, CW - (outKeyW + 4 + wRes)); // tabla de salida del agg

  // posición vertical de cada fila según el acto
  const grouped = s === 1 || s === 2;
  const order: number[] = grouped ? groups.flatMap((k) => members[k]) : Array.from({ length: n }, (_, i) => i);
  const yOf: number[] = new Array(n).fill(0);
  const groupSpan: Record<string, [number, number]> = {};
  if (grouped) {
    let y = top;
    groups.forEach((k) => {
      const y0 = y;
      members[k].forEach((i) => {
        yOf[i] = y;
        y += pitch;
      });
      groupSpan[k] = [y0, y - pitch + ch];
      y += gap;
    });
  } else order.forEach((i, r) => (yOf[i] = top + r * pitch));
  const H = top + n * pitch + (groups.length - 1) * gap + 8;

  const cycle = (i: number) => {
    setCfg((c) => c.map((x, j) => (j === i ? KEYS[(KEYS.indexOf(x) + 1) % KEYS.length] : x)));
    toEnd();
  };

  const tr = 'transform 650ms cubic-bezier(.4,0,.2,1), opacity 450ms ease';
  const box = (x: number, w: number, text: string, opts: { fill?: string; stroke?: string; bold?: boolean; dim?: boolean; color?: string; strike?: boolean } = {}) => (
    <>
      <rect x={r2(x)} y={0} width={r2(w)} height={ch} rx={5} fill={opts.fill ? tint(opts.fill) : 'var(--surface-2)'} stroke={opts.stroke ?? 'var(--line-strong)'} />
      <text x={r2(x + w / 2)} y={r2(ch / 2 + 4.2)} textAnchor="middle" fontFamily={mono} fontSize={11.5} fontWeight={opts.bold ? 700 : 560} fill={opts.color ?? (opts.dim ? 'var(--ink-3)' : 'var(--ink)')}>
        {text}
      </text>
      {opts.strike && <line x1={r2(x + 3)} x2={r2(x + w - 3)} y1={ch / 2} y2={ch / 2} stroke={C_NA} strokeWidth={1.5} />}
    </>
  );

  const nodes: ReactNode[] = [];
  // cabeceras
  const hdr = (key: string, x: number, w: number, t: string, color = 'var(--ink-3)', anchor: 'middle' | 'start' = 'middle') => (
    <text key={key} x={r2(anchor === 'middle' ? x + w / 2 : x)} y={20} textAnchor={anchor} fontFamily={mono} fontSize={10.5} fontWeight={650} fill={color}>
      {t}
    </text>
  );
  nodes.push(hdr('h-cfg', xCfg, wCfg, 'cfg'), hdr('h-acc', xAcc, wAcc, 'acc'));

  // corchetes de grupo (split y apply)
  groups.forEach((k) => {
    const sp = groupSpan[k];
    const vis = grouped && sp;
    const y0 = sp ? sp[0] : top;
    const y1 = sp ? sp[1] : top;
    nodes.push(
      <g key={`br-${k}`} style={{ opacity: vis ? 1 : 0, transition: 'opacity 400ms ease' }}>
        <path d={`M${r2(xBr)},${r2(y0 + 2)} h6 V${r2(y1 - 2)} h-6`} fill="none" stroke={GCOL[k]} strokeWidth={2} />
        <text x={r2(xBr + 12)} y={r2((y0 + y1) / 2 + 4)} fontFamily={mono} fontSize={11} fontWeight={700} fill={GCOL[k]}>
          {k}
        </text>
      </g>,
    );
  });

  // filas
  for (let i = 0; i < n; i++) {
    const k = cfg[i];
    const removed = op === 'filter' && s === 3 && !keep(k);
    const rejected = op === 'filter' && s >= 2 && !keep(k);
    nodes.push(
      <g key={`row-${i}`} style={{ transform: `translate(0px, ${r2(yOf[i])}px)`, transition: tr, opacity: removed ? 0.18 : 1 }}>
        <text x={r2(wIdx - 4)} y={r2(ch / 2 + 4)} textAnchor="end" fontFamily={mono} fontSize={10.5} fill="var(--ink-3)">
          {i}
        </text>
        <g onClick={() => cycle(i)} style={{ cursor: 'pointer' }}>
          <title>{en ? 'Click to change this row’s configuration' : 'Pulsa para cambiar la configuración de esta fila'}</title>
          {box(xCfg, wCfg, k, { fill: GCOL[k], bold: true, color: GCOL[k] })}
        </g>
        {box(xAcc, wAcc, num(ACC[i], 2), { dim: rejected })}
        {op === 'transform' && s >= 2 && (() => {
          const v = trOf(i);
          const nan = !Number.isFinite(v);
          return box(xRes, wRes, num(v), { fill: nan ? C_NA : C_OUT, color: nan ? C_NA : undefined, bold: true });
        })()}
      </g>,
    );
  }

  // resultados del apply: agg (un escalar por grupo) y filter (veredicto por grupo)
  if (op === 'agg') {
    if (s >= 2) nodes.push(hdr('h-out', s === 3 ? xOut : xRes, s === 3 ? outKeyW + 4 + wRes : wRes, s === 3 ? (en ? 'result' : 'resultado') : 'agg', C_OUT));
    groups.forEach((k, g) => {
      const sp = groupSpan[k];
      const v = aggOf(k);
      const nan = !Number.isFinite(v);
      const yA = sp ? (sp[0] + sp[1]) / 2 - ch / 2 : top;
      const x = s === 3 ? xOut + outKeyW + 4 : xRes;
      const y = s === 3 ? top + g * pitch : yA;
      nodes.push(
        <g key={`agg-${k}`} style={{ transform: `translate(${r2(x - xRes)}px, ${r2(y)}px)`, transition: tr, opacity: s >= 2 ? 1 : 0 }}>
          {box(xRes, wRes, aggF === 'size' ? String(v) : num(v), { fill: nan ? C_NA : C_OUT, color: nan ? C_NA : undefined, bold: true })}
        </g>,
      );
      nodes.push(
        <g key={`aggk-${k}`} style={{ transform: `translate(0px, ${r2(top + g * pitch)}px)`, opacity: s === 3 ? 1 : 0, transition: 'opacity 400ms ease 250ms' }}>
          {box(xOut, outKeyW, k, { fill: GCOL[k], bold: true, color: GCOL[k] })}
        </g>,
      );
    });
  }
  if (op === 'transform' && s >= 2) nodes.push(hdr('h-tr', xRes, wRes, 'transform', C_OUT));
  if (op === 'filter' && s === 2)
    groups.forEach((k) => {
      const sp = groupSpan[k];
      const ok = keep(k);
      nodes.push(
        <g key={`fi-${k}`}>
          <text x={r2(xRes - 6)} y={r2((sp[0] + sp[1]) / 2 - 2)} fontFamily={mono} fontSize={10.5} fill="var(--ink-2)">
            {filterNote(k)}
          </text>
          <text x={r2(xRes - 6)} y={r2((sp[0] + sp[1]) / 2 + 12)} fontFamily={mono} fontSize={11} fontWeight={700} fill={ok ? 'var(--success-ink)' : C_NA}>
            {ok ? (en ? 'True: keep' : 'True: se queda') : (en ? 'False: drop' : 'False: fuera')}
          </text>
        </g>,
      );
    });

  /* ------------------------------ lecturas ------------------------------ */
  const code =
    op === 'agg'
      ? `df.groupby("cfg")["acc"].agg(${AGG_CODE[aggF]})`
      : op === 'transform'
        ? `df.groupby("cfg")["acc"].transform(${TR_CODE[trF]})`
        : `df.groupby("cfg").filter(${FI_CODE[fiF]})`;
  const kept = cfg.filter((k) => keep(k)).length;
  const shape = op === 'agg' ? `(${groups.length},)` : op === 'transform' ? `(${n},)` : `(${kept}, 2)`;
  const index = op === 'agg' ? `cfg: ${groups.join(', ')}` : op === 'transform' ? en ? `df index: 0..${n - 1}` : `el de df: 0..${n - 1}` : en ? `subset of df (${kept} of ${n})` : `subconjunto del de df (${kept} de ${n})`;
  const anyNaN = op === 'agg' ? groups.some((k) => !Number.isFinite(aggOf(k))) : op === 'transform' ? cfg.some((_, i) => !Number.isFinite(trOf(i))) : false;
  const single = groups.filter((k) => members[k].length === 1);

  const stepLabel = (st: number) => (en ? ['original table', '1. split: divide by cfg', '2. apply: process each group', '3. combine: recombine'] : ['tabla original', '1. split: dividir por cfg', '2. apply: procesar cada grupo', '3. combine: recombinar'])[st];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? 'Press play and change the operation. Click a `cfg` cell to move that row to another group.' : 'Pulsa reproducir y cambia de operación. Pulsa una celda de `cfg` para mover esa fila a otro grupo.'}
      onReset={() => {
        setCfg(CFG0);
        setOp('transform');
        setAggF('mean');
        setTrF('mean');
        setFiF('size');
        toEnd();
      }}
      controls={
        <>
          <ControlGroup title={en ? 'Operation' : 'Operación'}>
            <Segmented
              value={op}
              onChange={(o) => {
                setOp(o);
                toEnd();
              }}
              options={[
                { value: 'agg' as Op, label: 'agg' },
                { value: 'transform' as Op, label: 'transform' },
                { value: 'filter' as Op, label: 'filter' },
              ]}
            />
            {op === 'agg' && (
              <Select
                label={en ? 'Function' : 'Función'}
                value={aggF}
                onChange={(f) => setAggF(f)}
                options={[
                  { value: 'mean' as AggF, label: en ? 'mean' : 'media' },
                  { value: 'std' as AggF, label: en ? 'standard deviation' : 'desviación típica' },
                  { value: 'size' as AggF, label: en ? 'size' : 'tamaño' },
                  { value: 'max' as AggF, label: en ? 'maximum' : 'máximo' },
                ]}
              />
            )}
            {op === 'transform' && (
              <Select
                label={en ? 'Function' : 'Función'}
                value={trF}
                onChange={(f) => setTrF(f)}
                options={[
                  { value: 'mean' as TrF, label: en ? 'group mean' : 'media del grupo' },
                  { value: 'center' as TrF, label: en ? 'acc − group mean' : 'acc − media del grupo' },
                  { value: 'zscore' as TrF, label: en ? 'z-score within group' : 'z-score dentro del grupo' },
                ]}
              />
            )}
            {op === 'filter' && (
              <Select
                label={en ? 'Condition' : 'Condición'}
                value={fiF}
                onChange={(f) => setFiF(f)}
                options={[
                  { value: 'size' as FiF, label: en ? 'at least 2 rows' : 'al menos 2 filas' },
                  { value: 'mean' as FiF, label: en ? 'mean acc > 0.75' : 'media de acc > 0.75' },
                ]}
              />
            )}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Output shape' : 'Forma de la salida'} value={shape} color={C_OUT} emphasis />
          <Readout label={en ? 'Output index' : 'Índice de la salida'} value={index} />
          <Readout label={en ? "Can `df['new'] = output`?" : "¿`df['nueva'] = salida`?"} value={op === 'transform' ? (en ? 'yes, aligned row by row' : 'sí, se alinea fila a fila') : op === 'agg' ? (en ? 'no: cfg index, not df index' : 'no: índice cfg, no el de df') : (en ? 'no: it is a table' : 'no: es una tabla')} />
          {anyNaN && single.length > 0 ? (
            <Callout tone="warn">
              <RichText text={en ? `Group ${single.join(', ')} has a single row: its sample standard deviation ($n - 1 = 0$ in the denominator) is NaN, as is everything that depends on it.` : `El grupo ${single.join(', ')} tiene una sola fila: su desviación típica muestral ($n - 1 = 0$ en el denominador) es NaN, y todo lo que dependa de ella también.`} />
            </Callout>
          ) : op === 'transform' ? (
            <Callout tone="info">
              <RichText text={en ? "`transform` returns one row per `df` row with the same index: each group value is distributed to its members." : "`transform` devuelve una fila por cada fila de `df`, con su mismo índice: el valor del grupo se reparte a sus miembros."} />
            </Callout>
          ) : op === 'agg' ? (
            <Callout tone="info">
              <RichText text={en ? "`agg` reduces each group to one number: one row per group, indexed by key." : "`agg` reduce cada grupo a un número: tantas filas como grupos, indexadas por la clave."} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? "`filter` decides group by group and keeps or discards all their rows without reordering them." : "`filter` decide grupo a grupo y conserva o descarta todas sus filas, sin reordenarlas."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ fontFamily: mono, fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.45rem', overflowWrap: 'anywhere' }}>
          <span style={{ color: 'var(--ink-3)' }}>&gt;&gt;&gt; </span>
          {code}
        </div>
        <svg width={W} height={r2(H)} role="img" aria-label={en ? 'Split, apply and combine of a groupby' : 'Split, apply y combine de un groupby'} style={{ display: 'block', overflow: 'visible' }}>
          <g transform={`translate(${ox}, 0)`}>{nodes}</g>
        </svg>
        <div style={{ marginTop: '0.4rem' }}>
          <Player locale={locale} stepper={stepper} label={stepLabel} />
        </div>
      </div>
    </Widget>
  );
}
