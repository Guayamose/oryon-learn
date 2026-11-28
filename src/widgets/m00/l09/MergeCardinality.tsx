import { useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Select, Button, Toggle, ControlGroup, Readout, Callout, RichText } from '@/widgets/kit';
import { mergePairs, validateMerge, duplicated, compareLabels, r2, mono, tint, useElementWidth, type How, type Validate } from './lib';

const KEYS = ['A', 'B', 'C', 'D'];
const LR = ['1e-3', '3e-4', '1e-4', '3e-3', '1e-2'];
const MAXROWS = 5;
const MAXSHOW = 12;

const C_L = 'var(--viz-1)';
const C_R = 'var(--viz-2)';
const C_BOTH = 'var(--viz-5)';
const C_ERR = 'var(--viz-8)';
const MERGE_COL = { both: C_BOTH, left_only: C_L, right_only: C_R } as const;

const L0 = ['A', 'B', 'A', 'C', 'B'];
const R0 = ['A', 'B', 'B', 'D'];

const PRESETS: Record<string, { label: string; l: string[]; r: string[] }> = {
  dup: { label: 'B repetida en R', l: L0, r: R0 },
  clean: { label: 'R sin repetidas', l: L0, r: ['A', 'B', 'C', 'D'] },
  m2m: { label: 'Muchos a muchos', l: ['A', 'A', 'A', 'B', 'B'], r: ['A', 'A', 'A', 'B'] },
};

/**
 * Interactivo 3 de m00-l09: la unión que multiplicó las filas.
 * Dos tablas (ejecuciones y configuraciones) se unen por la clave cfg. Cada línea del diagrama es una fila del
 * resultado: una clave con m filas a la izquierda y n a la derecha produce m·n filas. Una clave duplicada por error en
 * la tabla de configuraciones multiplica ejecuciones en silencio; validate="many_to_one" lo detecta antes.
 */
export default function MergeCardinality({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [lk, setLk] = useState<string[]>(L0);
  const [rk, setRk] = useState<string[]>(R0);
  const [preset, setPreset] = useState('dup');
  const [how, setHow] = useState<How>('inner');
  const [validate, setValidate] = useState<Validate>('none');
  const [indicator, setIndicator] = useState(false);
  const [hover, setHover] = useState(-1);
  const [ref, W] = useElementWidth<HTMLDivElement>(620);

  const pairs = mergePairs(lk, rk, how);
  const error = validateMerge(lk, rk, validate);
  const lDup = duplicated(lk);
  const rDup = duplicated(rk);
  const keys = [...new Set([...lk, ...rk])].sort(compareLabels);
  const m = (k: string) => lk.filter((x) => x === k).length;
  const nn = (k: string) => rk.filter((x) => x === k).length;
  // recuento clave a clave, como en el teorema: m·n si la clave está en los dos lados, m (o n) si solo está en el
  // lado que la unión conserva; compacto para que quepa en una línea a 390 px
  const formula = (() => {
    const keepL = how === 'left' || how === 'outer';
    const keepR = how === 'right' || how === 'outer';
    const terms = keys.flatMap((k) => {
      const a = m(k);
      const b = nn(k);
      if (a > 0 && b > 0) return [`${k} ${a}·${b}`];
      if (a > 0 && keepL) return [`${k} ${a}`];
      if (b > 0 && keepR) return [`${k} ${b}`];
      return [];
    });
    return `${terms.length ? terms.join(' + ') : '0'} = ${pairs.length}`;
  })();

  const edit = (side: 'l' | 'r', fn: (k: string[]) => string[]) => {
    (side === 'l' ? setLk : setRk)((k) => fn(k));
    setPreset('custom');
    setHover(-1);
  };

  /* ------------------------------ geometría ------------------------------ */
  const narrow = W < 470;
  const CW = Math.min(W, 560); // ancho del diagrama, centrado en el lienzo
  const ox = r2((W - CW) / 2);
  const ch = 22;
  const pitch = 28;
  const top = 30;
  const wRun = narrow ? 30 : 36;
  const wKey = 28;
  const wLr = narrow ? 44 : 50;
  const xLk = wRun + 4; // clave izquierda
  const xRk = CW - (wKey + 4 + wLr); // clave derecha
  const H1 = top + Math.max(lk.length, rk.length) * pitch;

  const cell = (key: string, x: number, y: number, w: number, text: string, o: { fill?: string; stroke?: string; sw?: number; bold?: boolean; color?: string; dim?: boolean; onClick?: () => void; title?: string } = {}) => (
    <g key={key} onClick={o.onClick} style={{ cursor: o.onClick ? 'pointer' : undefined }}>
      {o.title && <title>{o.title}</title>}
      <rect x={r2(x)} y={r2(y)} width={r2(w)} height={ch} rx={5} fill={o.fill ? tint(o.fill) : 'var(--surface-2)'} stroke={o.stroke ?? 'var(--line-strong)'} strokeWidth={o.sw ?? 1} />
      <text x={r2(x + w / 2)} y={r2(y + ch / 2 + 4.2)} textAnchor="middle" fontFamily={mono} fontSize={11.5} fontWeight={o.bold ? 700 : 560} fill={o.color ?? (o.dim ? 'var(--ink-3)' : 'var(--ink)')}>
        {text}
      </text>
    </g>
  );

  const nodes: ReactNode[] = [];
  nodes.push(
    <text key="hl" x={0} y={16} fontFamily={mono} fontSize={11} fontWeight={700} fill={C_L}>
      runs (L)
    </text>,
    <text key="hr" x={CW} y={16} textAnchor="end" fontFamily={mono} fontSize={11} fontWeight={700} fill={C_R}>
      configs (R)
    </text>,
  );
  // líneas: una por fila del resultado con las dos partes presentes
  pairs.forEach(([i, j], r) => {
    if (i < 0 || j < 0) return;
    const y1 = top + i * pitch + ch / 2;
    const y2 = top + j * pitch + ch / 2;
    const x1 = xLk + wKey;
    const x2 = xRk;
    const mx = (x1 + x2) / 2;
    const on = hover === r;
    const dupLine = rDup.includes(rk[j]) || lDup.includes(lk[i]);
    nodes.push(
      <path
        key={`ln${r}`}
        d={`M${r2(x1)},${r2(y1)} C${r2(mx)},${r2(y1)} ${r2(mx)},${r2(y2)} ${r2(x2)},${r2(y2)}`}
        fill="none"
        stroke={on ? 'var(--ink)' : C_BOTH}
        strokeWidth={on ? 3 : dupLine ? 2 : 1.4}
        opacity={error ? 0.3 : hover >= 0 && !on ? 0.25 : 0.85}
        strokeDasharray={error ? '4 4' : undefined /* con validate fallido la unión no llega a hacerse */}
      />,
    );
  });
  const hp = hover >= 0 ? pairs[hover] : null;
  // claves que hacen fallar la validación elegida
  const badL = !!error && (validate === 'one_to_one' || validate === 'one_to_many');
  const badR = !!error && (validate === 'one_to_one' || validate === 'many_to_one');
  lk.forEach((k, i) => {
    const hl = hp?.[0] === i;
    const unmatched = nn(k) === 0;
    nodes.push(cell(`lr${i}`, 0, top + i * pitch, wRun, `r${i}`, { dim: unmatched, stroke: hl ? 'var(--ink)' : undefined, sw: hl ? 2 : 1 }));
    nodes.push(cell(`lk${i}`, xLk, top + i * pitch, wKey, k, { fill: C_L, bold: true, color: C_L, stroke: hl ? 'var(--ink)' : badL && lDup.includes(k) ? C_ERR : undefined, sw: hl || (badL && lDup.includes(k)) ? 2 : 1, onClick: () => edit('l', (a) => a.map((x, j) => (j === i ? KEYS[(KEYS.indexOf(x) + 1) % KEYS.length] : x))), title: en ? 'Click to change the key' : 'Pulsa para cambiar la clave' }));
  });
  rk.forEach((k, j) => {
    const hl = hp?.[1] === j;
    const isDup = rDup.includes(k);
    nodes.push(cell(`rk${j}`, xRk, top + j * pitch, wKey, k, { fill: C_R, bold: true, color: C_R, stroke: hl ? 'var(--ink)' : badR && isDup ? C_ERR : undefined, sw: hl || (badR && isDup) ? 2 : 1, onClick: () => edit('r', (a) => a.map((x, i) => (i === j ? KEYS[(KEYS.indexOf(x) + 1) % KEYS.length] : x))), title: en ? 'Click to change the key' : 'Pulsa para cambiar la clave' }));
    nodes.push(cell(`rl${j}`, xRk + wKey + 4, top + j * pitch, wLr, LR[j], { dim: m(k) === 0, stroke: hl ? 'var(--ink)' : undefined, sw: hl ? 2 : 1 }));
  });

  /* ------------------------------ tabla resultado ------------------------------ */
  const cols = [
    { h: 'run', w: narrow ? 34 : 40 },
    { h: 'cfg', w: 32 },
    { h: 'lr', w: narrow ? 46 : 52 },
    ...(indicator ? [{ h: '_merge', w: narrow ? 74 : 84 }] : []),
  ];
  const tW = cols.reduce((s, c) => s + c.w + 4, 0) + 22;
  const tx0 = r2(Math.max(0, (W - tW) / 2));
  const shown = pairs.slice(0, MAXSHOW);
  const H2 = 26 + (shown.length + (pairs.length > MAXSHOW ? 1 : 0)) * 24 + 4;

  const table = error ? (
    <div style={{ border: `1px solid ${C_ERR}`, background: tint(C_ERR, 10), borderRadius: 8, padding: '0.6rem 0.75rem', fontFamily: mono, fontSize: 'var(--text-xs)', color: 'var(--ink)', overflowWrap: 'anywhere' }}>
      <div style={{ fontWeight: 700, color: C_ERR, marginBottom: '0.2rem' }}>pandas.errors.MergeError</div>
      {error}
    </div>
  ) : (
    <svg width={W} height={r2(H2)} role="img" aria-label={en ? 'Merge result table' : 'Tabla resultado de la unión'} style={{ display: 'block', overflow: 'visible' }}>
      {(() => {
        const out: ReactNode[] = [];
        let x = tx0 + 22;
        cols.forEach((c, ci) => {
          out.push(
            <text key={`th${ci}`} x={r2(x + c.w / 2)} y={15} textAnchor="middle" fontFamily={mono} fontSize={10.5} fontWeight={650} fill="var(--ink-3)">
              {c.h}
            </text>,
          );
          x += c.w + 4;
        });
        shown.forEach(([i, j], r) => {
          const y = 24 + r * 24;
          const kind = i >= 0 && j >= 0 ? 'both' : i >= 0 ? 'left_only' : 'right_only';
          const on = hover === r;
          out.push(
            <g key={`tr${r}`} onMouseEnter={() => setHover(r)} onMouseLeave={() => setHover(-1)} style={{ cursor: 'default' }}>
              <rect x={tx0} y={r2(y - 2)} width={r2(tW)} height={24} rx={4} fill={on ? 'var(--surface-3)' : 'transparent'} />
              <text x={r2(tx0 + 16)} y={r2(y + 14)} textAnchor="end" fontFamily={mono} fontSize={10} fill="var(--ink-3)">
                {r}
              </text>
            </g>,
          );
          const vals = [i >= 0 ? `r${i}` : 'NaN', i >= 0 ? lk[i] : rk[j], j >= 0 ? LR[j] : 'NaN', ...(indicator ? [kind] : [])];
          let xx = tx0 + 22;
          cols.forEach((c, ci) => {
            const v = vals[ci];
            const isNaN = v === 'NaN';
            const fill = ci === 3 ? MERGE_COL[kind] : ci === 1 ? C_BOTH : undefined;
            out.push(
              <g key={`td${r}-${ci}`} style={{ pointerEvents: 'none' }}>
                <rect x={r2(xx)} y={r2(y)} width={c.w} height={20} rx={4} fill={fill ? tint(fill, 18) : 'var(--surface-2)'} stroke={on ? 'var(--ink)' : 'var(--line)'} />
                <text x={r2(xx + c.w / 2)} y={r2(y + 14)} textAnchor="middle" fontFamily={mono} fontSize={11} fill={isNaN ? C_ERR : 'var(--ink)'} fontWeight={ci === 1 ? 700 : 500}>
                  {v}
                </text>
              </g>,
            );
            xx += c.w + 4;
          });
        });
        if (pairs.length > MAXSHOW)
          out.push(
            <text key="more" x={r2(W / 2)} y={r2(24 + MAXSHOW * 24 + 14)} textAnchor="middle" fontFamily={mono} fontSize={11} fill="var(--ink-3)">
              {`… ${pairs.length - MAXSHOW} ${en ? 'more rows' : 'filas más'}`}
            </text>,
          );
        return out;
      })()}
    </svg>
  );

  const code = `runs.merge(configs, on="cfg", how="${how}"${validate !== 'none' ? `, validate="${validate}"` : ''}${indicator ? ', indicator=True' : ''})`;
  const extra = pairs.length - lk.length;
  // filas de L que salen repetidas (una por cada coincidencia de más) y filas de L que inner descarta
  const withL = pairs.filter(([i]) => i >= 0);
  const repeated = withL.length - new Set(withL.map(([i]) => i)).size;
  const lost = how === 'inner' ? lk.filter((k) => nn(k) === 0).length : 0;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? 'Click a key to change it, add or remove rows and choose the merge. Hover over a result row to see its source pair.' : 'Pulsa una clave para cambiarla, añade o quita filas y elige la unión. Pasa el puntero por una fila del resultado para ver de qué pareja sale.'}
      onReset={() => {
        setLk(L0);
        setRk(R0);
        setPreset('dup');
        setHow('inner');
        setValidate('none');
        setIndicator(false);
        setHover(-1);
      }}
      controls={
        <>
          <ControlGroup title={en ? 'Tables' : 'Tablas'}>
            <Select
              label={en ? 'Example' : 'Ejemplo'}
              value={preset}
              onChange={(p) => {
                if (p === 'custom') return;
                setPreset(p);
                setLk(PRESETS[p].l);
                setRk(PRESETS[p].r);
                setHover(-1);
              }}
              options={[...(preset === 'custom' ? [{ value: 'custom', label: en ? 'Custom' : 'Personalizado' }] : []), ...Object.keys(PRESETS).map((k) => ({ value: k, label: en ? ({ dup: 'B repeated in R', clean: 'R without duplicates', m2m: 'Many to many' } as Record<string, string>)[k] ?? PRESETS[k].label : PRESETS[k].label }))]}
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.35rem' }}>
              <Button onClick={() => edit('l', (a) => [...a, 'A'])} disabled={lk.length >= MAXROWS}>{en ? '+ row in L' : '+ fila en L'}</Button>
              <Button onClick={() => edit('r', (a) => [...a, 'A'])} disabled={rk.length >= MAXROWS}>{en ? '+ row in R' : '+ fila en R'}</Button>
              <Button onClick={() => edit('l', (a) => a.slice(0, -1))} disabled={lk.length <= 1}>{en ? '− row in L' : '− fila en L'}</Button>
              <Button onClick={() => edit('r', (a) => a.slice(0, -1))} disabled={rk.length <= 1}>{en ? '− row in R' : '− fila en R'}</Button>
            </div>
          </ControlGroup>
          <ControlGroup title={en ? 'Merge' : 'Unión'}>
            <Segmented
              value={how}
              onChange={(h) => {
                setHow(h);
                setHover(-1);
              }}
              options={[
                { value: 'inner' as How, label: 'inner' },
                { value: 'left' as How, label: 'left' },
                { value: 'right' as How, label: 'right' },
                { value: 'outer' as How, label: 'outer' },
              ]}
            />
            <Select
              label="validate"
              value={validate}
              onChange={(v) => setValidate(v)}
              options={[
                { value: 'none' as Validate, label: en ? 'no validation' : 'sin validar' },
                { value: 'one_to_one' as Validate, label: 'one_to_one (1:1)' },
                { value: 'one_to_many' as Validate, label: 'one_to_many (1:m)' },
                { value: 'many_to_one' as Validate, label: 'many_to_one (m:1)' },
                { value: 'many_to_many' as Validate, label: 'many_to_many (m:m)' },
              ]}
            />
            <Toggle label="`indicator=True`" checked={indicator} onChange={setIndicator} color={C_BOTH} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Rows in L, in R' : 'Filas de L, de R'} value={`${lk.length}, ${rk.length}`} />
          <Readout label={en ? 'Result rows' : 'Filas del resultado'} value={error ? 'error' : String(pairs.length)} color={C_BOTH} emphasis />
          <Readout label={en ? 'Rows per key' : 'Filas por clave'} value={error ? '−' : formula} />
          {error ? (
            <Callout tone="good">
              <RichText text={en ? `\`validate="${validate}"\` stopped the merge before producing output: ${[badL && lDup.length ? `duplicate keys ${lDup.join(', ')} in L` : '', badR && rDup.length ? `duplicate keys ${rDup.join(', ')} in R` : ''].filter(Boolean).join(' and ')}.` : `\`validate="${validate}"\` ha parado la unión antes de producir nada: ${[
                badL && lDup.length ? `${lDup.length > 1 ? 'las claves' : 'la clave'} ${lDup.join(', ')} ${lDup.length > 1 ? 'están repetidas' : 'está repetida'} en L` : '',
                badR && rDup.length ? `${rDup.length > 1 ? 'las claves' : 'la clave'} ${rDup.join(', ')} ${rDup.length > 1 ? 'están repetidas' : 'está repetida'} en R` : '',
              ]
                .filter(Boolean)
                .join(' y ')}.`} />
            </Callout>
          ) : (how === 'inner' || how === 'left') && repeated > 0 ? (
            <Callout tone="warn">
              <RichText text={en ? `${pairs.length} rows from ${lk.length} runs: ${repeated} repeated ${repeated === 1 ? 'row' : 'rows'}${lost ? ` and ${lost} discarded ${lost === 1 ? 'run' : 'runs'} without a match in R` : ''}. ${rDup.length ? `Keys ${rDup.join(', ')} are repeated in R, so each matching run appears as many times as the key and any later mean overweights it.` : ''} Try \`validate="many_to_one"\`.` : `${pairs.length} filas a partir de ${lk.length} ejecuciones: ${repeated} ${repeated === 1 ? 'fila repetida' : 'filas repetidas'}${lost ? ` y ${lost} ${lost === 1 ? 'ejecución descartada' : 'ejecuciones descartadas'} por no tener pareja en R` : ''}. ${rDup.length ? `${rDup.length > 1 ? 'Las claves' : 'La clave'} ${rDup.join(', ')} ${rDup.length > 1 ? 'están repetidas' : 'está repetida'} en R, así que cada ejecución con esa clave sale tantas veces como aparece allí, y cualquier media posterior la pondera de más.` : ''} Prueba \`validate="many_to_one"\`.`} />
            </Callout>
          ) : how === 'left' && extra === 0 && rDup.length === 0 ? (
            <Callout tone="good">
              <RichText text={en ? 'With unique R keys, a left merge preserves exactly the rows of L: this is what `many_to_one` guarantees.' : 'Con las claves de R únicas, una unión left conserva exactamente las filas de L: es lo que garantiza `many_to_one`.'} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ fontFamily: mono, fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.45rem', overflowWrap: 'anywhere' }}>
          <span style={{ color: 'var(--ink-3)' }}>&gt;&gt;&gt; </span>
          {code}
        </div>
        <svg width={W} height={r2(H1)} role="img" aria-label={en ? 'Merge matches by cfg key' : 'Emparejamientos de la unión por la clave cfg'} style={{ display: 'block', overflow: 'visible' }}>
          <g transform={`translate(${ox}, 0)`}>{nodes}</g>
        </svg>
        <div style={{ marginTop: '0.6rem', borderTop: '1px solid var(--line)', paddingTop: '0.5rem' }}>{table}</div>
      </div>
    </Widget>
  );
}
