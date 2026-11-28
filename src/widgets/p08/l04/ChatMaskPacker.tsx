import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Readout, Segmented, Legend, Callout, r2, useWidth } from '@/widgets/kit';
import data from './chatTokens.json';

/**
 * Interactivo «Máscara del asistente y empaquetado» (p08-l04).
 * Tres ejemplos reales tokenizados con la plantilla de chat de Qwen2.5-0.5B-Instruct.
 * El lector elige dónde se calcula la pérdida y cómo se forma el lote (relleno, empaquetado ingenuo,
 * empaquetado con máscara por bloques) y, pulsando un token, ve a qué tokens puede atender.
 */

type Role = 's' | 't' | 'u' | 'a';
type Tok = { text: string; role: Role; ex: number; local: number };
type Mode = 'relleno' | 'ingenuo' | 'bloques';
type LossMode = 'todo' | 'asistente';

const EXAMPLES: Tok[][] = (data as [string, string][][]).map((rows, ex) =>
  rows.map(([text, role], local) => ({ text, role: role as Role, ex, local })),
);
const LONGEST = Math.max(...EXAMPLES.map((e) => e.length));
const ROLE_STYLE: Record<Role, { bg: string; label: string }> = {
  s: { bg: 'color-mix(in srgb, var(--ink-3) 16%, transparent)', label: 'sistema (por defecto de la plantilla)' },
  t: { bg: 'var(--surface-3)', label: 'marcas de la plantilla' },
  u: { bg: 'color-mix(in srgb, var(--viz-1) 22%, transparent)', label: 'usuario' },
  a: { bg: 'color-mix(in srgb, var(--viz-2) 38%, transparent)', label: 'asistente' },
};
const EN_ROLE_LABELS: Record<Role, string> = { s: 'system (template default)', t: 'template markers', u: 'user', a: 'assistant' };
const LEGEND_COLOR: Record<Role, string> = { s: 'var(--ink-3)', t: 'var(--viz-axis)', u: 'var(--viz-1)', a: 'var(--viz-2)' };
const show = (t: string) => t.replace(/\n/g, '⏎').replace(/ /g, '·');

export default function ChatMaskPacker({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('ingenuo');
  const [loss, setLoss] = useState<LossMode>('asistente');
  // token elegido: ejemplo 2, primer token del asistente
  const firstA = EXAMPLES[1].findIndex((t) => t.role === 'a');
  const [sel, setSel] = useState<{ ex: number; local: number }>({ ex: 1, local: firstA });
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);

  // filas del lote: con relleno, una por ejemplo; empaquetado, una sola
  const rows: (Tok | null)[][] = useMemo(
    () =>
      mode === 'relleno'
        ? EXAMPLES.map((e) => [...e, ...new Array(LONGEST - e.length).fill(null)])
        : [EXAMPLES.flat()],
    [mode],
  );
  const flat = EXAMPLES.flat();
  const globalIndex = (t: Tok) => EXAMPLES.slice(0, t.ex).reduce((s, e) => s + e.length, 0) + t.local;

  // ¿puede el token q atender al token k? (atención causal)
  const sees = (q: Tok, k: Tok) => {
    if (mode === 'ingenuo') return globalIndex(k) <= globalIndex(q);
    return k.ex === q.ex && k.local <= q.local;
  };
  const query = EXAMPLES[sel.ex][sel.local];
  const visible = flat.filter((k) => sees(query, k));
  const leaked = visible.filter((k) => k.ex !== query.ex).length;
  const withLoss = (t: Tok) => (loss === 'todo' ? true : t.role === 'a');
  const lossCount = flat.filter(withLoss).length;
  const slots = rows.reduce((s, r) => s + r.length, 0);
  // pares (consulta, clave) permitidos entre ejemplos distintos
  const cross = mode === 'ingenuo' ? EXAMPLES.reduce((s, e, i) => s + e.length * EXAMPLES.slice(0, i).reduce((a, b) => a + b.length, 0), 0) : 0;
  const position = mode === 'ingenuo' ? globalIndex(query) : query.local;

  // matriz de atención esquemática
  const S = Math.min(200, Math.max(140, width * 0.3));
  const N = flat.length;
  const sc = (i: number) => r2((i / N) * S);
  const tri = (a: number, b: number) => `${sc(a)},${sc(a)} ${sc(a)},${sc(b)} ${sc(b)},${sc(b)}`;
  const starts = EXAMPLES.map((_, i) => EXAMPLES.slice(0, i).reduce((s, e) => s + e.length, 0));
  const qRow = globalIndex(query);

  return (
    <Widget
      layout="bottom"
      hint={en ? "Click a token to see what it can attend to. Try naive packing with a token from the second or third example." : "Pulsa cualquier token para ver a qué tokens puede atender. Prueba el empaquetado ingenuo con un token del segundo o tercer ejemplo."}
      onReset={() => {
        setMode('ingenuo');
        setLoss('asistente');
        setSel({ ex: 1, local: firstA });
      }}
      controls={
        <>
          <Segmented
            label={en ? "Compute loss on" : "Pérdida en"}
            value={loss}
            onChange={setLoss}
            options={[
              { value: 'todo', label: (en ? "All tokens" : "Todos los tokens") },
              { value: 'asistente', label: (en ? "Assistant only" : "Solo el asistente") },
            ]}
          />
          <Segmented
            label={en ? "Batch" : "Lote"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'relleno', label: (en ? "Padding" : "Relleno") },
              { value: 'ingenuo', label: (en ? "Naive packing" : "Empaquetado ingenuo") },
              { value: 'bloques', label: (en ? "Block-diagonal packing" : "Empaquetado por bloques") },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Tokens contributing to loss" : "Tokens con pérdida"} value={(en ? `${lossCount} of ${flat.length}` : `${lossCount} de ${flat.length}`)} emphasis />
          <Readout label={en ? "Occupied batch slots" : "Casillas útiles del lote"} value={(en ? `${flat.length} of ${slots} (${Math.round((100 * flat.length) / slots)} %)` : `${flat.length} de ${slots} (${Math.round((100 * flat.length) / slots)} %)`)} />
          <Readout label={en ? "Cross-example attention pairs" : "Pares de atención entre ejemplos"} value={String(cross)} color={cross ? 'var(--viz-8)' : undefined} />
          <Readout label={en ? "Selected token" : "Token elegido"} value={(en ? `“${show(query.text)}”, example ${query.ex + 1}` : `«${show(query.text)}», ejemplo ${query.ex + 1}`)} />
          <Readout label={en ? "Assigned position" : "Posición que recibe"} value={String(position)} />
          <Readout label={en ? "Visible tokens from other examples" : "Tokens visibles de otros ejemplos"} value={String(leaked)} color={leaked ? 'var(--viz-8)' : undefined} emphasis={leaked > 0} />
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: width > 620 ? 'minmax(0, 1fr) auto' : 'minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          {rows.map((row, ri) => (
            <div key={ri} style={{ display: 'flex', flexWrap: 'wrap', gap: 2, marginBottom: 8, padding: 6, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface)' }}>
              <span style={{ fontSize: 10, color: 'var(--ink-3)', width: '100%', marginBottom: 2 }}>
                {mode === 'relleno' ? (en ? `row ${ri + 1}: example ${ri + 1} and padding` : `fila ${ri + 1}: ejemplo ${ri + 1} y relleno`) : (en ? "single row: all three examples in order" : "una sola fila: los tres ejemplos seguidos")}
              </span>
              {row.map((t, i) => {
                if (!t) return <span key={'p' + i} title={en ? "padding" : "relleno"} style={{ width: 9, height: 20, borderRadius: 3, background: 'repeating-linear-gradient(45deg, var(--surface-3), var(--surface-3) 2px, transparent 2px, transparent 4px)' }} />;
                const isQ = t.ex === query.ex && t.local === query.local;
                const vis = sees(query, t);
                const leak = vis && t.ex !== query.ex;
                const newEx = mode !== 'relleno' && t.local === 0 && t.ex > 0;
                return (
                  <span key={i} style={{ display: 'contents' }}>
                    {newEx && <span aria-hidden="true" style={{ width: 2, height: 20, background: 'var(--ink-3)', margin: '0 3px', borderRadius: 1 }} />}
                    <button
                      type="button"
                      onClick={() => setSel({ ex: t.ex, local: t.local })}
                      title={(en ? `example ${t.ex + 1}, token ${t.local}` : `ejemplo ${t.ex + 1}, token ${t.local}`)}
                      style={{
                        font: 'inherit',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        lineHeight: '16px',
                        padding: '1px 3px',
                        borderRadius: 4,
                        cursor: 'pointer',
                        color: 'var(--ink)',
                        background: ROLE_STYLE[t.role].bg,
                        border: isQ ? '2px solid var(--ink)' : leak ? '2px solid var(--viz-8)' : vis ? '1px solid var(--line-strong)' : '1px solid transparent',
                        opacity: vis || isQ ? 1 : 0.38,
                        boxShadow: withLoss(t) ? 'inset 0 -4px 0 var(--viz-5)' : 'none',
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'pre',
                      }}
                    >
                      {show(t.text)}
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
          <Legend
            items={[
              ...(['s', 't', 'u', 'a'] as Role[]).map((r) => ({ label: en ? EN_ROLE_LABELS[r] : ROLE_STYLE[r].label, color: LEGEND_COLOR[r], kind: 'area' as const })),
              { label: (en ? "contributes to loss (bottom bar)" : "con pérdida (barra inferior)"), color: 'var(--viz-5)', kind: 'line' as const },
              { label: (en ? "visible across examples" : "visible desde otro ejemplo"), color: 'var(--viz-8)', kind: 'line' as const },
            ]}
          />
        </div>
        <div style={{ minWidth: 0, justifySelf: 'center' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 4, textAlign: 'center' }}>{en ? "Allowed attention (row: query)" : "Atención permitida (fila: consulta)"}</div>
          <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} role="img" aria-label={en ? "Allowed attention matrix" : "Matriz de atención permitida"} style={{ display: 'block', border: '1px solid var(--line)', background: 'var(--viz-surface)' }}>
            {mode === 'ingenuo' ? (
              <polygon points={tri(0, N)} fill="var(--viz-1)" opacity={0.35} />
            ) : (
              EXAMPLES.map((e, i) => <polygon key={i} points={tri(starts[i], starts[i] + e.length)} fill="var(--viz-1)" opacity={0.35} />)
            )}
            {mode === 'ingenuo' &&
              EXAMPLES.slice(1).map((e, i) => (
                <rect key={i} x={0} y={sc(starts[i + 1])} width={sc(starts[i + 1])} height={sc(e.length)} fill="var(--viz-8)" opacity={0.35} />
              ))}
            {starts.slice(1).map((s) => (
              <g key={s}>
                <line x1={sc(s)} x2={sc(s)} y1={0} y2={S} stroke="var(--line-strong)" strokeWidth={1} />
                <line x1={0} x2={S} y1={sc(s)} y2={sc(s)} stroke="var(--line-strong)" strokeWidth={1} />
              </g>
            ))}
            <line x1={0} x2={S} y1={r2(sc(qRow) + 0.5)} y2={r2(sc(qRow) + 0.5)} stroke="var(--ink)" strokeWidth={1.5} />
          </svg>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: 4, maxWidth: S }}>
            {mode === 'ingenuo' ? (en ? "Red indicates attention from one example to the preceding example." : "Rojo: atención de un ejemplo al anterior.") : mode === 'bloques' ? (en ? "The three triangles let each example attend only to itself." : "Tres triángulos: cada ejemplo solo se ve a sí mismo.") : (en ? "With padding, each row is independent." : "Con relleno cada fila es independiente.")}
          </div>
        </div>
      </div>
      {mode === 'ingenuo' && leaked > 0 && (
        <Callout tone="warn">
          {en ? <>The selected token bases its prediction on {leaked} tokens from other examples. Its packed position is {position}, while its inference position would be {query.local}.</> : <>El token elegido condiciona su predicción en {leaked} tokens de otros ejemplos, y su posición ({position}) no es la que tendría en inferencia ({query.local}).</>}
        </Callout>
      )}
    </Widget>
  );
}
