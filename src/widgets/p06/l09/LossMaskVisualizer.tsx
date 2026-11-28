import { useMemo, useState } from 'react';
import { Widget, Toggle, Segmented, Readout, Legend, useWidth, r2 } from '@/widgets/kit';

// Secuencia simbólica empaquetada con la plantilla del laboratorio: cada bloque es un token.
// Rol 'plantilla': fin de documento y marcadores que inserta el código (nunca son objetivo, salvo el
// <|end|> que cierra un turno del asistente, que pertenece a la respuesta).
type Role = 'plantilla' | 'sistema' | 'usuario' | 'asistente' | 'relleno';
type Tok = { text: string; role: Role; doc: number };

const conv = (doc: number, turns: [Role, string[]][]): Tok[] => {
  const out: Tok[] = [{ text: '⟨eot⟩', role: 'plantilla', doc }];
  for (const [role, words] of turns) {
    if (role === 'asistente') {
      out.push(...words.map((w) => ({ text: w, role, doc })), { text: '⟨end⟩', role: 'asistente', doc });
    } else {
      const marker = role === 'sistema' ? '⟨system⟩' : '⟨user⟩';
      out.push({ text: marker, role: 'plantilla', doc }, ...words.map((w) => ({ text: w, role, doc })),
        { text: '⟨end⟩', role: 'plantilla', doc });
      if (role === 'usuario') out.push({ text: '⟨assistant⟩', role: 'plantilla', doc });
    }
  }
  return out;
};

const TOKENS: Tok[] = [
  ...conv(1, [['usuario', ['capital', 'Francia']], ['asistente', ['París']]]),
  ...conv(2, [['usuario', ['2+2']], ['asistente', ['4']], ['usuario', ['¿y', '3+3?']], ['asistente', ['6']]]),
  ...conv(3, [['sistema', ['breve']], ['usuario', ['hola']], ['asistente', ['hola']]]),
  { text: '⟨pad⟩', role: 'relleno', doc: 0 },
  { text: '⟨pad⟩', role: 'relleno', doc: 0 },
];
const T = TOKENS.length;
const START = TOKENS.map((t, i) => {
  let s = i;
  while (s > 0 && TOKENS[s - 1].doc === t.doc && t.doc !== 0) s--;
  return s;
});
const DEFAULT_QUERY = TOKENS.findIndex((t, i) => i > 0 && t.text === '6') - 1; // ⟨assistant⟩ antes de «6»

const ROLE_COLOR: Record<Role, string> = {
  plantilla: 'var(--ink-3)',
  sistema: 'var(--viz-7)',
  usuario: 'var(--viz-2)',
  asistente: 'var(--viz-1)',
  relleno: 'var(--surface-3)',
};

type Policy = 'asistente' | 'sin-cierre' | 'todo';

/** ¿Es el token j un objetivo que cuenta en la pérdida? (lo predice la posición j - 1) */
function counts(j: number, policy: Policy): boolean {
  if (j === 0) return false;
  const t = TOKENS[j];
  const prev = TOKENS[j - 1];
  if (t.role === 'relleno') return false;
  if (policy === 'todo') return true; // error típico: también usuario, plantilla y cruces de documento
  if (prev.doc !== t.doc) return false;
  if (t.role !== 'asistente') return false;
  if (policy === 'sin-cierre' && t.text === '⟨end⟩') return false;
  return true;
}

export default function LossMaskVisualizer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [docMask, setDocMask] = useState(true);
  const [reset, setReset] = useState(true);
  const [policy, setPolicy] = useState<Policy>('asistente');
  const [q, setQ] = useState(DEFAULT_QUERY);
  const [ref, w] = useWidth<HTMLDivElement>(560, 280);

  const allowed = (i: number, j: number) => {
    if (j > i) return false;
    const a = TOKENS[i], b = TOKENS[j];
    if (a.role === 'relleno' || b.role === 'relleno') return a.role === b.role; // el relleno forma su propio documento
    return docMask ? a.doc === b.doc : true;
  };

  const stats = useMemo(() => {
    let leaks = 0;
    for (let i = 0; i < T; i++) for (let j = 0; j <= i; j++) if (allowed(i, j) && TOKENS[i].doc !== TOKENS[j].doc) leaks++;
    const targets = TOKENS.map((_, j) => counts(j, policy));
    const n = targets.filter(Boolean).length;
    const userTargets = targets.filter((c, j) => c && TOKENS[j].role !== 'asistente').length;
    const stops = TOKENS.filter((t, j) => t.role === 'asistente' && t.text === '⟨end⟩' && targets[j]).length;
    return { leaks, targets, n, userTargets, stops };
  }, [docMask, policy]);

  const visible = TOKENS.map((_, j) => allowed(q, j));
  // Como en el laboratorio: con posiciones reiniciadas, cada conversación empieza en 0 y el relleno usa la 0.
  const pos = (i: number) => (!reset ? i : TOKENS[i].doc === 0 ? 0 : i - START[i]);
  const next = q + 1 < T ? q + 1 : -1;

  // Geometría: banda de rol, banda de pérdida y matriz de atención (filas = consultas, columnas = claves).
  const left = 44;
  const cell = Math.max(6, Math.min(15, Math.floor((w - left - 4) / T)));
  const top = 2 * cell + 10;
  const width = left + cell * T + 2;
  const height = top + cell * T + 2;
  const x = (j: number) => r2(left + j * cell);
  const y = (i: number) => r2(top + i * cell);

  return (
    <Widget
      layout="bottom"
      hint={english ? 'Select a matrix row or token to choose the query. Disable the document mask and inspect the red cells; change the loss policy to see which tokens become targets.' : 'Pulsa una fila de la matriz o un token para elegir la consulta. Desactiva la máscara de documento y mira las celdas rojas; cambia la política de pérdida y mira qué tokens pasan a ser objetivo.'}
      onReset={() => { setDocMask(true); setReset(true); setPolicy('asistente'); setQ(DEFAULT_QUERY); }}
      controls={<>
        <Toggle label={english ? 'Document mask' : 'Máscara de documento'} checked={docMask} onChange={setDocMask} />
        <Toggle label={english ? 'Reset positions' : 'Reiniciar posiciones'} checked={reset} onChange={setReset} />
        <Segmented label={english ? 'Loss targets' : 'Objetivos de la pérdida'} value={policy} onChange={setPolicy} options={[
          { value: 'asistente', label: english ? 'Assistant and closing token' : 'Asistente y cierre' },
          { value: 'sin-cierre', label: english ? 'Assistant without closing token' : 'Asistente sin cierre' },
          { value: 'todo', label: english ? 'All tokens' : 'Todos los tokens' },
        ]} />
      </>}
      readouts={<>
        <Readout label={english ? 'Loss targets' : 'Objetivos en la pérdida'} value={english ? `${stats.n} of ${T - 1} positions` : `${stats.n} de ${T - 1} posiciones`} emphasis />
        <Readout label={english ? 'Targets outside the assistant' : 'Objetivos fuera del asistente'} value={String(stats.userTargets)} color={stats.userTargets ? 'var(--viz-8)' : undefined} />
        <Readout label={english ? 'Supervised ⟨end⟩ tokens' : 'Cierres ⟨end⟩ supervisados'} value={english ? `${stats.stops} of 4` : `${stats.stops} de 4`} color={stats.stops ? undefined : 'var(--viz-8)'} />
        <Readout label={english ? 'Pairs crossing conversations' : 'Pares que cruzan conversaciones'} value={String(stats.leaks)} color={stats.leaks ? 'var(--viz-8)' : undefined} />
        <Readout label={`${english ? 'Query' : 'Consulta'} ${q}: «${TOKENS[q].text}»`} value={english ? `${reset ? 'position' : 'position without reset'} ${pos(q)}, sees ${visible.filter(Boolean).length} keys` : `${reset ? 'posición' : 'posición sin reiniciar'} ${pos(q)}, ve ${visible.filter(Boolean).length} claves`} />
        <Readout label={english ? 'Predicts' : 'Predice'} value={next < 0 ? (english ? 'nothing (end of row)' : 'nada (fin de fila)') : `«${TOKENS[next].text}»: ${stats.targets[next] ? (english ? 'counts' : 'cuenta') : (english ? 'ignored (-100)' : 'ignorado (-100)')}`} />
      </>}
    >
      <div ref={ref} style={{ minWidth: 0, width: '100%' }}>
        <svg width={width} height={height} role="img" aria-label={english ? 'Role and loss bands above the attention matrix of the packed sequence' : 'Bandas de rol y de pérdida sobre la matriz de atención de la secuencia empaquetada'} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={0} y={r2(cell * 0.8)} fontSize={9} fill="var(--viz-text)">{english ? 'role' : 'rol'}</text>
          <text x={0} y={r2(cell * 1.8 + 4)} fontSize={9} fill="var(--viz-text)">{english ? 'loss' : 'pérdida'}</text>
          {TOKENS.map((t, j) => (
            <g key={`b${j}`}>
              <rect x={x(j) + 0.5} y={0.5} width={cell - 1} height={cell - 1} rx={1.5} fill={ROLE_COLOR[t.role]}
                stroke={t.role === 'relleno' ? 'var(--ink-3)' : 'none'} strokeDasharray="2 2" />
              <rect x={x(j) + 0.5} y={cell + 4.5} width={cell - 1} height={cell - 1} rx={1.5}
                fill={stats.targets[j] ? 'var(--viz-6)' : 'none'} stroke={stats.targets[j] ? 'none' : 'var(--viz-grid)'} />
            </g>
          ))}
          {TOKENS.map((_, i) => (
            <g key={`r${i}`} onClick={() => setQ(i)} style={{ cursor: 'pointer' }}>
              <rect x={0} y={y(i)} width={left - 2} height={cell} fill={i === q ? 'var(--surface-3)' : 'transparent'} />
              {(i === q || (i % 5 === 0 && Math.abs(i - q) > (cell < 11 ? 1 : 0))) && <text x={left - 4} y={r2(y(i) + cell * 0.78)} fontSize={Math.min(9, cell)} textAnchor="end" fill="var(--viz-text)">{i}</text>}
              {TOKENS.map((t, j) => {
                const ok = allowed(i, j);
                const leak = ok && TOKENS[i].doc !== t.doc;
                return <rect key={j} x={x(j) + 0.5} y={y(i) + 0.5} width={cell - 1} height={cell - 1}
                  fill={!ok ? 'var(--surface-2)' : leak ? 'var(--viz-8)' : 'var(--viz-3)'}
                  opacity={i === q || !ok ? 1 : 0.55} />;
              })}
            </g>
          ))}
          <rect x={left} y={y(q)} width={cell * T} height={cell} fill="none" stroke="var(--ink)" strokeWidth={1.5} />
        </svg>
        <div style={{ fontSize: '0.75rem', color: 'var(--ink-3)', margin: '0.25rem 0 0.35rem' }}>
          {english ? 'Matrix: each row is a query and each column is a key, indexed within the packed row. Dashed ⟨pad⟩ tokens are padding: they are not targets and only attend to each other.' : 'Matriz: cada fila es una consulta y cada columna una clave, por su índice en la fila empaquetada. Los ⟨pad⟩ de borde discontinuo son relleno: no son objetivo y solo se atienden entre sí.'}
        </div>
        <Legend items={[
          { label: english ? 'user' : 'usuario', color: 'var(--viz-2)', kind: 'area' },
          { label: english ? 'assistant' : 'asistente', color: 'var(--viz-1)', kind: 'area' },
          { label: english ? 'system' : 'sistema', color: 'var(--viz-7)', kind: 'area' },
          { label: english ? 'template' : 'plantilla', color: 'var(--ink-3)', kind: 'area' },
          { label: english ? 'counted target' : 'objetivo que cuenta', color: 'var(--viz-6)', kind: 'area' },
          { label: english ? 'attention within conversation' : 'atención en la conversación', color: 'var(--viz-3)', kind: 'area' },
          { label: english ? 'attention to another conversation' : 'atención a otra conversación', color: 'var(--viz-8)', kind: 'area' },
        ]} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.5rem' }}>
          {TOKENS.map((t, i) => (
            <button type="button" key={i} onClick={() => setQ(i)} aria-pressed={i === q}
              title={english ? `position ${pos(i)}, conversation ${t.doc || 'padding'}` : `posición ${pos(i)}, conversación ${t.doc || 'relleno'}`}
              style={{
                font: 'inherit', fontSize: '0.78rem', lineHeight: 1.2, color: 'var(--ink)', cursor: 'pointer',
                padding: '0.15rem 0.35rem', borderRadius: '0.3rem', minWidth: 0,
                background: i === q ? 'var(--surface-3)' : 'var(--surface)',
                border: `2px solid ${ROLE_COLOR[t.role]}`, borderStyle: t.role === 'relleno' ? 'dashed' : 'solid',
                opacity: visible[i] ? 1 : 0.35,
                textDecoration: stats.targets[i] ? 'underline' : 'none', textDecorationColor: 'var(--viz-6)', textDecorationThickness: '2px',
              }}>
              <span style={{ color: 'var(--ink-3)' }}>{i}</span> {t.text}
            </button>
          ))}
        </div>
      </div>
    </Widget>
  );
}
