import { useMemo, useState } from 'react';
import { Widget, Toggle, Readout, Callout, Legend, Player, useStepper, useWidth, VIZ, r2 } from '@/widgets/kit';
import { runRete, DEMO_RULES, DEMO_EVENTS, fmtFact, type ReteNet } from './lib';

/*
  Interactivo 1 de m10-l18: tokens por una red Rete.
  Pregunta: ¿qué trabajo hace Rete al insertar un hecho, comparado con volver a emparejar todo?
  Datos: runRete (lib.ts) compila las tres reglas de la celda «Un motor Rete desde cero» y les inserta sus doce
  eventos; las comparaciones por nodo, los tokens y la cuenta del emparejador ingenuo salen de ese algoritmo, que da
  las mismas cifras que la celda (94 frente a 1703 compartiendo nodos, 130 sin compartir).
*/

const ALPHA = VIZ(2);
const JOIN = VIZ(1);
const TOK = VIZ(3);
const ACT = VIZ(5);
const NAIVE = VIZ(8);

const RULE_SHORT: Record<string, string> = { 'fuerza-bruta': 'fuerza-bruta', 'fuerza-bruta-admin': 'f-b-admin', 'lista-negra': 'lista-negra' };
const ALPHA_LABEL: Record<string, string> = { 'a:fallo': 'fallo', 'a:exito': 'exito', 'a:exito/admin': 'exito·admin', 'a:negra': 'negra' };
const ALPHA_X: Record<string, number> = { 'a:fallo': 0.1, 'a:exito': 0.5, 'a:exito/admin': 0.7, 'a:negra': 0.9 };
const ALPHA_X_NARROW: Record<string, number> = { 'a:fallo': 0.06, 'a:exito': 0.37, 'a:exito/admin': 0.66, 'a:negra': 0.94 };

interface Pos {
  x: number;
  y: number;
}

/** Posiciones: memorias alfa arriba; cada regla en su columna; un nodo compartido, entre las columnas que lo usan. */
function layout(net: ReteNet, narrow: boolean): Record<string, Pos> {
  const col: Record<string, number> = { 'fuerza-bruta': 0.18, 'fuerza-bruta-admin': 0.44, 'lista-negra': 0.78 };
  const users: Record<string, { xs: number[]; level: number }> = {};
  for (const [rule, chain] of Object.entries(net.chains)) {
    chain.forEach((mem, level) => {
      const id = level === 0 ? mem : Object.values(net.joins).find((j) => j.out === mem)!.id;
      (users[id] ??= { xs: [], level }).xs.push(col[rule]);
    });
  }
  const pos: Record<string, Pos> = {};
  for (const [id, u] of Object.entries(users)) pos[id] = { x: u.xs.reduce((a, b) => a + b, 0) / u.xs.length, y: u.level + 1 };
  for (const a of net.alphas) pos[a.id] = { x: (narrow ? ALPHA_X_NARROW : ALPHA_X)[a.id] ?? 0.5, y: 0 };
  for (const rule of Object.keys(net.chains)) pos[`r:${rule}`] = { x: col[rule], y: 4 };
  return pos;
}

export default function ReteNetwork({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [share, setShare] = useState(true);
  const [ref, width] = useWidth<HTMLDivElement>(680, 300);
  const { net, logs } = useMemo(() => runRete(DEMO_RULES, DEMO_EVENTS, share), [share]);
  const stepper = useStepper(logs.length + 1, { interval: 1100, startAtEnd: true });
  const step = Math.min(stepper.step, logs.length);
  const log = step > 0 ? logs[step - 1] : null;
  const narrow = width < 520;
  const pos = useMemo(() => layout(net, narrow), [net, narrow]);

  const cumR = logs.slice(0, step).reduce((s, g) => s + g.comps, 0);
  const cumN = logs.slice(0, step).reduce((s, g) => s + g.naive, 0);

  const padX = narrow ? 30 : 46;
  const top = 30;
  const rowH = narrow ? 58 : 64;
  const H = top + 4 * rowH + 34;
  const X = (x: number) => r2(padX + x * (width - 2 * padX));
  const Y = (y: number) => r2(top + y * rowH);

  const sizes = log?.memSizes ?? {};
  const memOfJoin = (jid: string) => net.joins[jid].out;
  const hits = log?.hits ?? {};
  const passed = new Set(log?.alphaPassed ?? []);
  const tested = new Set(log?.alphaTested ?? []);
  const newActRules = new Set((log?.newActs ?? []).map((a) => a.rule));
  const actCount = (rule: string) => (log?.agenda ?? []).filter((a) => a.rule === rule).length;

  // aristas: alfa -> sucesor (entrada derecha, o primera memoria), memoria -> join (izquierda), última -> producción
  const edges: { from: string; to: string; kind: 'right' | 'left' | 'prod'; hot: boolean }[] = [];
  for (const a of net.alphas)
    for (const s of a.succ) edges.push({ from: a.id, to: s.node, kind: s.kind === 'join' ? 'right' : 'left', hot: passed.has(a.id) });
  for (const j of Object.values(net.joins)) {
    const leftNode = j.left.startsWith('p') ? j.left : Object.values(net.joins).find((k) => k.out === j.left)!.id;
    edges.push({ from: leftNode, to: j.id, kind: 'left', hot: (hits[leftNode]?.added ?? 0) > 0 });
  }
  for (const [rule, mem] of Object.entries(net.prodOf)) {
    const node = mem.startsWith('p') ? mem : Object.values(net.joins).find((k) => k.out === mem)!.id;
    edges.push({ from: node, to: `r:${rule}`, kind: 'prod', hot: newActRules.has(rule) });
  }

  const maxBar = Math.max(...logs.map((g) => g.naive));
  const barW = (width - 2 * padX) / logs.length;

  let msg = 'Pulsa reproducir o avanza evento a evento: cada hecho baja solo por las memorias alfa que lo aceptan.';
  if (log) {
    const tokens = Object.values(hits).reduce((s, h) => s + h.added, 0);
    msg =
      `${fmtFact(log.fact)}: ${log.alphaTested.length} prueba${log.alphaTested.length === 1 ? '' : 's'} alfa, ` +
      `${log.comps - log.alphaTested.length} comparaci${log.comps - log.alphaTested.length === 1 ? 'ón' : 'ones'} en joins y ${tokens} token${tokens === 1 ? '' : 's'} nuevo${tokens === 1 ? '' : 's'}` +
      (log.newActs.length ? `; ${log.newActs.length} activaci${log.newActs.length === 1 ? 'ón' : 'ones'} a la agenda.` : '; ninguna activación.') +
      ` El emparejador ingenuo habría hecho ${log.naive} comparaciones.`;
  }
  if (en) {
    msg = 'Press play or advance event by event: each fact travels only through alpha memories that accept it.';
    if (log) {
      const tokens = Object.values(hits).reduce((s, h) => s + h.added, 0);
      msg = `${fmtFact(log.fact)}: ${log.alphaTested.length} alpha test${log.alphaTested.length === 1 ? '' : 's'}, ${log.comps - log.alphaTested.length} join comparisons and ${tokens} new token${tokens === 1 ? '' : 's'}${log.newActs.length ? `; ${log.newActs.length} activation${log.newActs.length === 1 ? '' : 's'} added to the agenda.` : '; no activation.'} The naive matcher would have made ${log.naive} comparisons.`;
    }
  }

  const nodeBox = (id: string, w: number, h: number) => ({ x: r2(X(pos[id].x) - w / 2), y: r2(Y(pos[id].y) - h / 2), w, h });
  const aw = narrow ? 54 : 82;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setShare(true);
        stepper.setStep(logs.length);
      }}
      hint={en ? 'Advance events with the player. Orange: alpha memories passed by the fact; blue: comparisons at each join; green: new tokens; magenta: activations.' : 'Avanza los eventos con el reproductor. Naranja: memorias alfa que el hecho pasa; azul: comparaciones en cada join; verde: tokens nuevos; magenta: activaciones.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(k) => (k === 0 ? (en ? 'empty memory' : 'memoria vacía') : `${en ? 'event' : 'evento'} ${Math.min(k, logs.length)} ${en ? 'of' : 'de'} ${logs.length}`)} />
          <Toggle label={en ? 'Share beta nodes between rules' : 'Compartir nodos beta entre reglas'} checked={share} onChange={setShare} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Rete comparisons (this event · cumulative)' : 'Comparaciones de Rete (este evento · acumuladas)'} value={`${log ? log.comps : 0} · ${cumR}`} color={JOIN} emphasis />
          <Readout label={en ? 'Naive matcher (this event · cumulative)' : 'Emparejador ingenuo (este evento · acumuladas)'} value={`${log ? log.naive : 0} · ${cumN}`} color={NAIVE} />
          <div style={{ minWidth: 0, font: '12px/1.5 var(--font-sans)', color: 'var(--ink-2)' }}>
            <span style={{ color: ACT, fontWeight: 600 }}>{en ? `Agenda (${log ? log.agenda.length : 0} activations, not fired): ` : `Agenda (${log ? log.agenda.length : 0} activaci${log && log.agenda.length === 1 ? 'ón' : 'ones'}, sin disparar): `}</span>
            <span style={{ font: '11.5px/1.5 var(--font-mono)', color: 'var(--ink)', overflowWrap: 'anywhere' }}>
              {log && log.agenda.length ? log.agenda.map((a) => `${RULE_SHORT[a.rule]}[${a.tags.join(',')}]`).join('  ') : (en ? 'empty' : 'vacía')}
            </span>
          </div>
          <Callout tone={log && log.newActs.length ? 'good' : 'info'}>{msg}</Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
          {DEMO_EVENTS.map((f, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                stepper.setPlaying(false);
                stepper.setStep(i + 1);
              }}
              style={{
                font: '11px var(--font-mono)',
                padding: '2px 5px',
                borderRadius: 5,
                cursor: 'pointer',
                border: `1px solid ${i + 1 === step ? JOIN : 'var(--viz-grid)'}`,
                background: i < step ? 'var(--viz-grid)' : 'var(--viz-surface)',
                color: i < step ? 'var(--ink)' : 'var(--ink-3)',
                fontWeight: i + 1 === step ? 700 : 400,
              }}
            >
              {i + 1}·{f.join(' ')}
            </button>
          ))}
        </div>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={en ? 'Rete network for the three rules' : 'Red Rete de las tres reglas'} style={{ display: 'block' }}>
          <text x={4} y={Y(0) + 4} style={{ font: '10px var(--font-sans)', fill: 'var(--viz-text)' }}>α</text>
          <text x={4} y={Y(2) + 4} style={{ font: '10px var(--font-sans)', fill: 'var(--viz-text)' }}>β</text>
          {edges.map((e, i) => {
            const a = pos[e.from];
            const b = pos[e.to];
            if (!a || !b) return null;
            return (
              <line
                key={i}
                x1={X(a.x)}
                y1={Y(a.y)}
                x2={X(b.x)}
                y2={Y(b.y)}
                style={{
                  stroke: e.hot ? (e.kind === 'prod' ? ACT : e.kind === 'right' ? ALPHA : TOK) : 'var(--viz-axis)',
                  strokeWidth: e.hot ? 2.2 : 1.1,
                  strokeDasharray: e.kind === 'right' ? '5 3' : undefined,
                }}
              />
            );
          })}
          {net.alphas.map((a) => {
            const bx = nodeBox(a.id, aw, 26);
            const isP = passed.has(a.id);
            const isT = tested.has(a.id);
            return (
              <g key={a.id}>
                <rect
                  x={bx.x}
                  y={bx.y}
                  width={bx.w}
                  height={bx.h}
                  rx={6}
                  style={{ fill: isP ? ALPHA : 'var(--viz-surface)', fillOpacity: isP ? 0.22 : 1, stroke: isP || isT ? ALPHA : 'var(--ink-3)', strokeWidth: isP ? 2.2 : isT ? 1.4 : 1, strokeDasharray: isT && !isP ? '3 2' : undefined }}
                />
                <text x={X(pos[a.id].x)} y={r2(Y(0) + 4)} textAnchor="middle" style={{ font: `${narrow ? 9 : 11.5}px var(--font-mono)`, fill: 'var(--ink)' }}>
                  {narrow && a.id === 'a:exito/admin' ? 'exito·adm' : ALPHA_LABEL[a.id] ?? a.id}
                </text>
                <text x={r2(bx.x + bx.w + 2)} y={r2(bx.y + 8)} style={{ font: '9.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                  {sizes[a.id] ?? 0}
                </text>
              </g>
            );
          })}
          {Object.entries(net.betas)
            .filter(([id]) => id.startsWith('p'))
            .map(([id]) => {
              const h = hits[id];
              const bx = nodeBox(id, narrow ? 30 : 38, 20);
              return (
                <g key={id}>
                  <title>{en ? `First-level beta memory: single-fact tokens (${sizes[id] ?? 0})` : `Memoria beta de primer nivel: tokens de un solo hecho (${sizes[id] ?? 0})`}</title>
                  <rect x={bx.x} y={bx.y} width={bx.w} height={bx.h} rx={4} style={{ fill: h?.added ? TOK : 'var(--viz-surface)', fillOpacity: h?.added ? 0.25 : 1, stroke: h?.added ? TOK : 'var(--ink-2)', strokeWidth: h?.added ? 2 : 1 }} />
                  <text x={X(pos[id].x)} y={r2(Y(pos[id].y) + 4)} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--ink)' }}>
                    {sizes[id] ?? 0}
                  </text>
                  {h?.added ? (
                    <text x={r2(bx.x + bx.w + 3)} y={r2(Y(pos[id].y) + 4)} style={{ font: '600 10px var(--font-sans)', fill: TOK }}>
                      +{h.added}
                    </text>
                  ) : null}
                </g>
              );
            })}
          {Object.values(net.joins).map((j) => {
            const h = hits[j.id];
            const x = X(pos[j.id].x);
            const y = Y(pos[j.id].y);
            const R = narrow ? 12 : 14;
            return (
              <g key={j.id}>
                <title>{`Join ${j.pattern.join(' ')}${j.tests.length ? (en ? ' with ' : ' con ') + j.tests.map((t) => t.text).join(', ') : ''}: ${sizes[memOfJoin(j.id)] ?? 0} ${en ? 'tokens in memory' : 'tokens en su memoria'}`}</title>
                <circle cx={x} cy={y} r={R} style={{ fill: h?.comps ? JOIN : 'var(--viz-surface)', fillOpacity: h?.comps ? 0.2 : 1, stroke: h?.comps ? JOIN : 'var(--ink-2)', strokeWidth: h?.comps ? 2.2 : 1.1 }} />
                <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: '12px var(--font-sans)', fill: 'var(--ink)' }}>
                  ⋈
                </text>
                <text x={r2(x + R + 3)} y={r2(y - 3)} style={{ font: '9.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                  {sizes[memOfJoin(j.id)] ?? 0} tok
                  {h?.added ? <tspan style={{ fill: TOK, fontWeight: 600 }}> +{h.added}</tspan> : null}
                </text>
                {h?.comps ? (
                  <text x={r2(x + R + 3)} y={r2(y + 9)} style={{ font: '600 10px var(--font-sans)', fill: JOIN }}>
                    {h.comps} cmp
                  </text>
                ) : null}
              </g>
            );
          })}
          {Object.keys(net.chains).map((rule) => {
            const id = `r:${rule}`;
            const w = narrow ? 70 : 104;
            const bx = nodeBox(id, w, 24);
            const hot = newActRules.has(rule);
            return (
              <g key={id}>
                <rect x={bx.x} y={bx.y} width={bx.w} height={bx.h} rx={5} style={{ fill: hot ? ACT : 'var(--viz-grid)', fillOpacity: hot ? 0.25 : 1, stroke: hot ? ACT : 'var(--ink-3)', strokeWidth: hot ? 2 : 1 }} />
                <text x={X(pos[id].x)} y={r2(Y(4) + 4)} textAnchor="middle" style={{ font: `${narrow ? 9.5 : 11}px var(--font-mono)`, fill: 'var(--ink)' }}>
                  {narrow ? RULE_SHORT[rule] : rule}
                </text>
                <text x={X(pos[id].x)} y={r2(Y(4) + 25)} textAnchor="middle" style={{ font: '9.5px var(--font-sans)', fill: hot ? ACT : 'var(--viz-text)' }}>
                  {actCount(rule)} activ.
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ font: '11px var(--font-sans)', color: 'var(--ink-2)', margin: '6px 0 2px' }}>{en ? 'Comparisons per event' : 'Comparaciones por evento'}</div>
        <svg width={width} height={70} viewBox={`0 0 ${width} 70`} role="img" aria-label={en ? 'Comparisons per event, Rete versus naive' : 'Comparaciones por evento, Rete frente a ingenuo'} style={{ display: 'block' }}>
          <line x1={padX} x2={width - padX} y1={60} y2={60} style={{ stroke: 'var(--viz-axis)' }} />
          {logs.map((g, i) => {
            const x0 = padX + i * barW;
            const hn = (g.naive / maxBar) * 54;
            const hr = (g.comps / maxBar) * 54;
            const on = i < step;
            return (
              <g key={i} style={{ opacity: on ? 1 : 0.25 }}>
                <rect x={r2(x0 + barW * 0.12)} y={r2(60 - hn)} width={r2(barW * 0.36)} height={r2(hn)} style={{ fill: NAIVE }} />
                <rect x={r2(x0 + barW * 0.52)} y={r2(60 - Math.max(hr, 1))} width={r2(barW * 0.36)} height={r2(Math.max(hr, 1))} style={{ fill: JOIN }} />
                <text x={r2(x0 + barW / 2)} y={69} textAnchor="middle" style={{ font: '8.5px var(--font-sans)', fill: i + 1 === step ? 'var(--ink)' : 'var(--viz-text)' }}>
                  {i + 1}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'alpha memory accepting the fact' : 'memoria alfa que acepta el hecho', color: ALPHA, kind: 'line' },
            { label: en ? 'join: comparisons' : 'join: comparaciones', color: JOIN, kind: 'dot' },
            { label: en ? 'new tokens' : 'tokens nuevos', color: TOK, kind: 'dot' },
            { label: en ? 'activations' : 'activaciones', color: ACT, kind: 'dot' },
            { label: en ? 'naive' : 'ingenuo', color: NAIVE, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
