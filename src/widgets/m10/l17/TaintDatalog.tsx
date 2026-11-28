import { useMemo, useState } from 'react';
import { Widget, Readout, Callout, Legend, Player, useStepper, useWidth, VIZ, r2 } from '@/widgets/kit';
import { TAINT_NODES, TAINT_FLOW, DEFAULT_SAN, runTaint, type Kind } from './lib';

/*
  Interactivo 4 de m10-l17: taint con reglas.
  Pregunta: ¿cómo encuentra un análisis Datalog los caminos de una fuente HTTP a un sumidero, y qué cambia al
  poner o quitar un sanitizador?
  Datos: el grafo de flujo y los sanitizadores son los EDB de la celda del análisis de taint; runTaint (lib.ts)
  evalúa las mismas tres reglas por iteraciones seminaive. Por defecto da 20 hechos taint y 3 alertas, como la celda.
  El lector pulsa un nodo intermedio para cambiar qué limpia (nada, SQL, HTML, ambos) y un sumidero para
  parametrizarlo (deja de ser sumidero). El reproductor muestra en qué iteración llega cada mancha.
*/

const SQL = VIZ(2);
const HTML = VIZ(5);
const SAN = VIZ(3);
const ALERT = VIZ(8);
const SRC = VIZ(1);
const KCOL: Record<Kind, string> = { sql: SQL, html: HTML };
const CYCLE: Kind[][] = [[], ['sql'], ['html'], ['sql', 'html']];

export default function TaintDatalog({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [san, setSan] = useState<Record<string, Kind[]>>(DEFAULT_SAN);
  const [param, setParam] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);

  const res = useMemo(() => runTaint(san, param), [san, param]);
  const stepper = useStepper(res.iterations + 1, { interval: 900, startAtEnd: true });
  const step = Math.min(stepper.step, res.iterations);
  const showAlerts = step >= res.iterations;

  const reset = () => {
    setSan(DEFAULT_SAN);
    setParam(new Set());
    setMsg(null);
    stepper.setStep(res.iterations);
  };

  const narrow = width < 600;
  const H = narrow ? 400 : 360;
  const bw = r2(Math.min(170, width * (narrow ? 0.235 : 0.215)));
  const bh = narrow ? 30 : 30;
  const cx = (x: number) => r2(x * width);
  const cy = (y: number) => r2(26 + y * (H - 58));

  const tainted = (id: string, k: Kind) => res.facts.some((f) => f.node === id && f.kind === k && f.iter <= step);
  const alertsAt = (id: string) => (showAlerts ? res.alerts.filter((a) => a.sink === id) : []);

  const click = (id: string) => {
    const n = TAINT_NODES.find((x) => x.id === id)!;
    if (n.role === 'mid') {
      const cur = san[id] ?? [];
      const idx = CYCLE.findIndex((c) => c.length === cur.length && c.every((k) => cur.includes(k)));
      const next = CYCLE[(idx + 1) % CYCLE.length];
      const s = { ...san };
      if (next.length) s[id] = next;
      else delete s[id];
      setSan(s);
      setMsg(null);
    } else if (n.role === 'sink') {
      const p = new Set(param);
      if (p.has(id)) p.delete(id);
      else p.add(id);
      setParam(p);
      setMsg(null);
    } else {
      setMsg(en ? (n.role === 'source' ? `${n.label} is a source: data comes from the client and cannot be sanitized here.` : `${n.label} is a configuration constant, not a source, so sql1 is tainted only through term.`) : (n.role === 'source' ? `${n.label} es una fuente: el dato llega del cliente y no se puede limpiar aquí.` : `${n.label} es una constante de configuración: no es una fuente, y por eso sql1 solo se mancha a través de term.`));
    }
  };

  const describe = (a: { src: string; sink: string; kind: Kind }) => {
    const s = TAINT_NODES.find((x) => x.id === a.src)!;
    const t = TAINT_NODES.find((x) => x.id === a.sink)!;
    return `${narrow ? s.short : s.label} → ${narrow ? t.short : t.label} (${a.kind.toUpperCase()})`;
  };
  const escapeLeak = showAlerts && res.alerts.some((a) => a.sink === 'exec3') && (san.c2 ?? []).includes('html') && !(san.c2 ?? []).includes('sql');

  const label = (id: string) => {
    const n = TAINT_NODES.find((x) => x.id === id)!;
    return narrow ? n.short : n.label;
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Select an intermediate node to change what it sanitizes (nothing, SQL, HTML, both), or a sink to parameterize it. Play through the iterations.' : 'Pulsa un nodo intermedio para cambiar lo que limpia (nada, SQL, HTML, ambos) y un sumidero para parametrizarlo. Reproduce las iteraciones.'}
      controls={<Player locale={locale} stepper={stepper} label={(k) => (k >= res.iterations ? (en ? 'alerts (alert stratum)' : 'alertas (estrato de alert)') : `${en ? 'taint iteration' : 'iteración'} ${k}${en ? '' : ' de taint'}`)} />}
      readouts={
        <>
          <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
            <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)' }}>{showAlerts ? `${en ? 'Findings' : 'Hallazgos'}: ${res.alerts.length}` : (en ? 'Findings: calculated in the last step (alert stratum)' : 'Hallazgos: se calculan en el último paso (estrato de alert)')}</div>
            {showAlerts &&
              res.alerts.map((a) => (
                <div key={`${a.src}-${a.sink}-${a.kind}`} style={{ font: '600 12.5px var(--font-mono)', color: ALERT, overflowWrap: 'anywhere' }}>
                  {describe(a)}
                </div>
              ))}
          </div>
          <Readout label={en ? 'Taint facts · iterations with new facts' : 'Hechos taint · iteraciones con hechos nuevos'} value={`${res.facts.length} · ${res.iterations}`} />
          <Callout tone={msg ? 'info' : escapeLeak ? 'warn' : res.alerts.length ? 'warn' : 'good'}>
            {msg ??
              (escapeLeak
                ? (en ? 'escape_html sanitizes text for HTML, not SQL: c2 remains tainted for the query sink. The rule detects this because the sanitizer has a kind.' : 'escape_html limpia el texto para HTML, no para SQL: c2 sigue manchado para el sumidero de la consulta. La regla lo ve porque el sanitizador lleva su clase.')
                : res.alerts.length
                  ? (en ? 'Each alert is a path from a source to a sink of its kind without an intervening sanitizer of that kind.' : 'Cada alerta es un camino de una fuente a un sumidero de su clase sin un sanitizador de esa clase por medio.')
                  : (en ? 'No findings: no path reaches a sink without a sanitizer of its kind.' : 'Sin hallazgos: ningún camino llega a un sumidero sin pasar por un sanitizador de su clase.'))}
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ font: '12px/1.55 var(--font-mono)', background: 'var(--viz-grid)', borderRadius: 6, padding: '6px 9px', marginBottom: 8, overflowWrap: 'anywhere' }}>
          <div>taint(S, S, K) :- source(S), kind(K).</div>
          <div>taint(S, W, K) :- taint(S, V, K), flow(V, W), not sanitizes(W, K).</div>
          <div>alert(S, T, K) :- taint(S, T, K), sink(T, K).</div>
        </div>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={en ? 'Application data-flow graph with derived taints' : 'Grafo de flujo de datos de la aplicación con las manchas derivadas'} style={{ display: 'block', userSelect: 'none' }}>
          <defs>
            <marker id="tn-a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" style={{ fill: 'var(--ink-3)' }} />
            </marker>
          </defs>
          {['buscar', 'perfil', 'comentar'].map((h, i) => (
            <text key={h} x={4} y={cy([0.0, 0.42, 0.66][i]) - 6} style={{ font: `600 ${narrow ? 10 : 11}px var(--font-sans)`, fill: 'var(--viz-text)' }}>
              {`handler ${h}`}
            </text>
          ))}
          {TAINT_FLOW.map(([a, b]) => {
            const A = TAINT_NODES.find((x) => x.id === a)!;
            const B = TAINT_NODES.find((x) => x.id === b)!;
            const x1 = r2(cx(A.x) + bw / 2);
            const y1 = cy(A.y);
            const x2 = r2(cx(B.x) - bw / 2 - 2);
            const y2 = cy(B.y);
            const kinds = (['sql', 'html'] as Kind[]).filter((k) => tainted(a, k) && tainted(b, k) && !(san[b] ?? []).includes(k));
            const d = `M${x1},${y1} C${r2(x1 + 18)},${y1} ${r2(x2 - 18)},${y2} ${x2},${y2}`;
            return (
              <g key={`${a}-${b}`}>
                <path d={d} fill="none" markerEnd="url(#tn-a)" style={{ stroke: 'var(--ink-3)', strokeWidth: 1.2 }} />
                {kinds.map((k, i) => (
                  <path key={k} d={d} fill="none" transform={`translate(0, ${i ? 3 : kinds.length > 1 ? -2 : 0})`} style={{ stroke: KCOL[k], strokeWidth: 2.6, opacity: 0.9 }} />
                ))}
              </g>
            );
          })}
          {TAINT_NODES.map((n) => {
            const x = r2(cx(n.x) - bw / 2);
            const y = r2(cy(n.y) - bh / 2);
            const al = alertsAt(n.id);
            const sanK = san[n.id] ?? [];
            const isParam = param.has(n.id);
            const stroke = al.length ? ALERT : n.role === 'source' ? SRC : n.role === 'sink' && !isParam ? 'var(--ink-2)' : 'var(--ink-3)';
            return (
              <g key={n.id} onClick={() => click(n.id)} role="button" tabIndex={0} aria-label={en ? `Select ${n.label}` : `Seleccionar ${n.label}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(n.id); } }} style={{ cursor: 'pointer' }}>
                <title>{n.label}</title>
                <rect
                  x={x}
                  y={y}
                  width={bw}
                  height={bh}
                  rx={6}
                  style={{
                    fill: al.length ? `color-mix(in srgb, ${ALERT} 14%, var(--viz-surface))` : 'var(--viz-surface)',
                    stroke,
                    strokeWidth: al.length || n.role === 'source' ? 2.2 : 1.3,
                    strokeDasharray: isParam || n.role === 'const' ? '4 3' : undefined,
                  }}
                />
                <text x={r2(x + bw / 2)} y={r2(y + bh / 2 + 4)} textAnchor="middle" style={{ font: `${narrow ? 600 : 500} ${narrow ? 11 : 10.5}px var(--font-mono)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {isParam ? (narrow ? `${n.short}(?)` : n.sinkKind === 'sql' ? (en ? 'parameterized query' : 'consulta parametrizada') : (en ? 'autoescaping template' : 'plantilla con autoescape')) : label(n.id)}
                </text>
                {/* manchas: barra SQL y barra HTML bajo la caja */}
                {(['sql', 'html'] as Kind[]).map((k, i) =>
                  tainted(n.id, k) ? <rect key={k} x={r2(x + 6 + i * (bw / 2 - 3))} y={r2(y + bh - 4)} width={r2(bw / 2 - 9)} height={3.5} rx={1.5} style={{ fill: KCOL[k] }} /> : null,
                )}
                {sanK.length > 0 && (
                  <text x={r2(x + 3)} y={r2(y - 4)} style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: SAN }}>
                    {`${en ? 'sanitizes' : 'limpia'} ${sanK.map((k) => k.toUpperCase()).join(en ? ' and ' : ' y ')}`}
                  </text>
                )}
                {n.role === 'sink' && !isParam && (
                  <text x={r2(x + bw - 3)} y={r2(y - 4)} textAnchor="end" style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: al.length ? ALERT : 'var(--viz-text)' }}>
                    {al.length ? `${en ? 'alert' : 'alerta'} ${n.sinkKind?.toUpperCase()}` : `${en ? 'sink' : 'sumidero'} ${n.sinkKind?.toUpperCase()}`}
                  </text>
                )}
                {n.role === 'source' && (
                  <text x={r2(x + 3)} y={r2(y - 4)} style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: SRC }}>
                    {en ? 'source' : 'fuente'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: 4 }}>
          <Legend
            items={[
              { label: en ? 'tainted for SQL' : 'manchado para SQL', color: SQL, kind: 'line' },
              { label: en ? 'tainted for HTML' : 'manchado para HTML', color: HTML, kind: 'line' },
              { label: en ? 'sanitizer' : 'sanitizador', color: SAN, kind: 'dot' },
              { label: en ? 'alert' : 'alerta', color: ALERT, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
