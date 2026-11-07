import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, Legend, RichText, ControlGroup, useWidth, r2, num, ROLE } from '@/widgets/kit';
import { Edge, nodeFont, type P2 } from './parts';

/*
  Interactivo 2 de m14-l02: lluvia, aspersor y césped mojado.
  Pregunta: ¿por qué observar un efecto común vuelve dependientes a dos causas independientes?
  Red R → W ← S con P(R), P(S) y la tabla P(W | S, R) editables. Un clic en un nodo cicla su evidencia (sin observar,
  sí, no). Se enumeran las 8 configuraciones de (R, S, W): las posteriores, la tabla conjunta de (R, S) frente al
  producto de sus marginales y la información mutua I(R; S | evidencia) salen de ahí. No hay datos aleatorios.
*/

type Ev = null | 0 | 1;
interface Params {
  pR: number;
  pS: number;
  w00: number; // P(W=1 | S=0, R=0)
  w01: number; // P(W=1 | S=0, R=1)
  w10: number; // P(W=1 | S=1, R=0)
  w11: number; // P(W=1 | S=1, R=1)
}
const DEFAULT: Params = { pR: 0.2, pS: 0.1, w00: 0.05, w01: 0.8, w10: 0.9, w11: 0.95 };

const PRESETS: Record<string, { label: string; p: Params }> = {
  tipico: { label: 'Típico', p: DEFAULT },
  or: { label: 'O casi lógico', p: { ...DEFAULT, w00: 0.01, w01: 0.99, w10: 0.99, w11: 0.995 } },
  soloLluvia: { label: 'Sin efecto del aspersor', p: { ...DEFAULT, w10: 0.05, w11: 0.8 } },
};

/** Conjunta sobre (r, s, w) con evidencia; devuelve P(evidencia), posteriores marginales y la tabla (r, s). */
function infer(p: Params, ev: { R: Ev; S: Ev; W: Ev }) {
  let pe = 0;
  const m = { R: 0, S: 0, W: 0 };
  const rs = [
    [0, 0],
    [0, 0],
  ];
  for (let r = 0; r < 2; r++)
    for (let s = 0; s < 2; s++)
      for (let w = 0; w < 2; w++) {
        if ((ev.R !== null && ev.R !== r) || (ev.S !== null && ev.S !== s) || (ev.W !== null && ev.W !== w)) continue;
        const pw = [[p.w00, p.w01], [p.w10, p.w11]][s][r];
        const pr = (r ? p.pR : 1 - p.pR) * (s ? p.pS : 1 - p.pS) * (w ? pw : 1 - pw);
        pe += pr;
        m.R += r * pr;
        m.S += s * pr;
        m.W += w * pr;
        rs[r][s] += pr;
      }
  if (pe <= 0) return null;
  const t = rs.map((row) => row.map((x) => x / pe));
  return { pe, R: m.R / pe, S: m.S / pe, W: m.W / pe, rs: t };
}

const bits = (t: number[][]) => {
  const pr = [t[0][0] + t[0][1], t[1][0] + t[1][1]];
  const ps = [t[0][0] + t[1][0], t[0][1] + t[1][1]];
  let mi = 0;
  for (let r = 0; r < 2; r++)
    for (let s = 0; s < 2; s++) if (t[r][s] > 0) mi += t[r][s] * Math.log2(t[r][s] / (pr[r] * ps[s]));
  return mi;
};

const NEXT: Record<string, Ev> = { n: 1, '1': 0, '0': null };
const cycle = (e: Ev): Ev => NEXT[e === null ? 'n' : String(e)];
const NAMES = { R: 'Lluvia', S: 'Aspersor', W: 'Césped' } as const;

export default function SprinklerExplainingAway() {
  const [p, setP] = useState<Params>(DEFAULT);
  const [preset, setPreset] = useState('tipico');
  const [ev, setEv] = useState<{ R: Ev; S: Ev; W: Ev }>({ R: null, S: null, W: 1 });
  const [ref, width] = useWidth<HTMLDivElement>(300, 240);

  const set = (k: keyof Params, v: number) => {
    setP({ ...p, [k]: v });
    setPreset('');
  };
  const prior = infer(p, { R: null, S: null, W: null })!;
  const post = infer(p, ev);
  const ladder = [
    { label: 'a priori', e: { R: null, S: null, W: null } as const },
    { label: '| césped mojado', e: { R: null, S: null, W: 1 } as const },
    { label: '| mojado y llueve', e: { R: 1, S: null, W: 1 } as const },
    { label: '| mojado y no llueve', e: { R: 0, S: null, W: 1 } as const },
  ].map((l) => ({ label: l.label, v: infer(p, { ...l.e })?.S ?? NaN }));

  // DAG
  const W = Math.max(width, 240);
  const H = 170;
  const R = 26;
  const pos: Record<'R' | 'S' | 'W', P2> = { R: [r2(W * 0.24), 44], S: [r2(W * 0.76), 44], W: [r2(W * 0.5), 134] };

  // barras
  const barsW = W;
  const left = 66;
  const right = 44;
  const bw = Math.max(80, barsW - left - right);
  const rowH = 28;

  // mosaico
  const cell = Math.min(86, (W - 90) / 2);
  const mo: P2 = [r2(W / 2 - cell), 32];
  const MI = post ? bits(post.rs) : NaN;
  const bothFree = ev.R === null && ev.S === null;

  return (
    <Widget
      onReset={() => {
        setP(DEFAULT);
        setPreset('tipico');
        setEv({ R: null, S: null, W: 1 });
      }}
      hint="Haz clic en un nodo para cambiar su evidencia (sin observar, sí, no). Empieza con el césped mojado y luego observa la lluvia."
      controls={
        <>
          <Segmented
            label="Tablas de ejemplo"
            value={preset}
            onChange={(k) => {
              if (PRESETS[k]) {
                setP(PRESETS[k].p);
                setPreset(k);
              }
            }}
            options={Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: v.label }))}
          />
          <Slider label="$P(R = \text{sí})$" value={p.pR} min={0.01} max={0.99} step={0.01} onChange={(v) => set('pR', v)} color={ROLE.u} />
          <Slider label="$P(S = \text{sí})$" value={p.pS} min={0.01} max={0.99} step={0.01} onChange={(v) => set('pS', v)} color={ROLE.e1} />
          <ControlGroup title="Césped mojado: $P(W = \text{sí} \mid S, R)$">
            <Slider label="$S$ no, $R$ no" value={p.w00} min={0.01} max={0.99} step={0.01} onChange={(v) => set('w00', v)} color={ROLE.w} />
            <Slider label="$S$ no, $R$ sí" value={p.w01} min={0.01} max={0.99} step={0.01} onChange={(v) => set('w01', v)} color={ROLE.w} />
            <Slider label="$S$ sí, $R$ no" value={p.w10} min={0.01} max={0.99} step={0.01} onChange={(v) => set('w10', v)} color={ROLE.w} />
            <Slider label="$S$ sí, $R$ sí" value={p.w11} min={0.01} max={0.99} step={0.01} onChange={(v) => set('w11', v)} color={ROLE.w} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$P(S = \text{sí})$ a priori" value={num(ladder[0].v, 3)} />
          <Readout label="$P(S = \text{sí} \mid W = \text{sí})$" value={num(ladder[1].v, 3)} color={ROLE.e1} emphasis />
          <Readout label="$P(S = \text{sí} \mid W = \text{sí}, R = \text{sí})$" value={num(ladder[2].v, 3)} color={ROLE.e1} emphasis />
          <Readout label="$P(S = \text{sí} \mid W = \text{sí}, R = \text{no})$" value={num(ladder[3].v, 3)} color={ROLE.e1} />
          <Readout label="$I(R;S \mid \text{evidencia actual})$ (bits)" value={post && bothFree ? num(MI, 4) : post ? 'R o S observados' : 'evidencia imposible'} color={ROLE.w} />
          {post && bothFree && MI < 1e-9 && (
            <Callout tone="good">
              <RichText text="Con esta evidencia, $R$ y $S$ siguen siendo independientes: la tabla conjunta coincide con el producto de las marginales." />
            </Callout>
          )}
          {post && bothFree && MI >= 1e-9 && (
            <Callout tone="warn">
              <RichText text="Con esta evidencia, $R$ y $S$ se han vuelto dependientes: la tabla ya no es el producto de sus marginales." />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Red lluvia, aspersor, césped mojado">
          <Edge a={pos.R} b={pos.W} ra={R} rb={R} />
          <Edge a={pos.S} b={pos.W} ra={R} rb={R} />
          {(['R', 'S', 'W'] as const).map((k) => {
            const e = ev[k];
            return (
              <g
                key={k}
                role="button"
                tabIndex={0}
                aria-label={`${NAMES[k]}: ${e === null ? 'sin observar' : e ? 'sí' : 'no'}`}
                onClick={() => setEv({ ...ev, [k]: cycle(e) })}
                onKeyDown={(x) => {
                  if (x.key === 'Enter' || x.key === ' ') {
                    x.preventDefault();
                    setEv({ ...ev, [k]: cycle(e) });
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <circle cx={pos[k][0]} cy={pos[k][1]} r={R} fill={e === null ? 'var(--surface)' : 'var(--ink-2)'} stroke={k === 'R' ? ROLE.u : k === 'S' ? ROLE.e1 : ROLE.w} strokeWidth={3} />
                <text x={pos[k][0]} y={r2(pos[k][1] - 2)} textAnchor="middle" fontSize={10.5} style={{ ...nodeFont, fill: e === null ? 'var(--ink)' : 'var(--ink-inverse)', pointerEvents: 'none' }}>
                  {NAMES[k]}
                </text>
                <text x={pos[k][0]} y={r2(pos[k][1] + 11)} textAnchor="middle" fontSize={10.5} style={{ ...nodeFont, fill: e === null ? 'var(--ink-3)' : 'var(--ink-inverse)', pointerEvents: 'none' }}>
                  {e === null ? '?' : e ? 'sí' : 'no'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.4rem', marginTop: '0.2rem' }}>
        {/* posteriores marginales */}
        <svg width={W} height={rowH * 3 + 22} viewBox={`0 0 ${W} ${rowH * 3 + 22}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Probabilidad posterior de cada variable">
          <text x={left} y={11} fontSize={11} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>
            probabilidad de «sí» dada la evidencia (marca: a priori)
          </text>
          {(['R', 'S', 'W'] as const).map((k, i) => {
            const y = 22 + i * rowH;
            const e = ev[k];
            const val = post ? (e === null ? post[k] : e) : NaN;
            const color = k === 'R' ? ROLE.u : k === 'S' ? ROLE.e1 : ROLE.w;
            return (
              <g key={k}>
                <text x={left - 8} y={y + 14} textAnchor="end" fontSize={11.5} style={{ ...nodeFont, fill: 'var(--ink-2)' }}>
                  {NAMES[k]}
                </text>
                <rect x={left} y={y + 4} width={bw} height={14} rx={3} fill="var(--surface-3)" />
                {post && <rect x={left} y={y + 4} width={r2(bw * val)} height={14} rx={3} fill={color} opacity={e === null ? 0.9 : 0.45} />}
                <line x1={r2(left + bw * prior[k])} x2={r2(left + bw * prior[k])} y1={y} y2={y + 22} stroke="var(--ink)" strokeWidth={2} />
                <text x={left + bw + 6} y={y + 15} fontSize={11.5} style={{ ...nodeFont, fill: 'var(--ink)', fontWeight: 500 }}>
                  {post ? num(val, 2) : '—'}
                </text>
              </g>
            );
          })}
        </svg>

        {/* tabla conjunta de (R, S) dada la evidencia frente al producto de marginales */}
        {post && (
          <svg width={W} height={cell * 2 + 64} viewBox={`0 0 ${W} ${cell * 2 + 64}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Tabla conjunta de lluvia y aspersor dada la evidencia">
            <text x={r2(W / 2)} y={13} textAnchor="middle" fontSize={11} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>
              conjunta de (lluvia, aspersor) dada la evidencia
            </text>
            <text x={r2(W / 2)} y={27} textAnchor="middle" fontSize={11} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>
              área = probabilidad; trazo discontinuo = producto de marginales
            </text>
            {[0, 1].map((r) =>
              [0, 1].map((s) => {
                const pj = post.rs[r][s];
                const pr = post.rs[r][0] + post.rs[r][1];
                const ps = post.rs[0][s] + post.rs[1][s];
                const cx = mo[0] + s * cell + cell / 2;
                const cy = mo[1] + 8 + r * cell + cell / 2;
                const side = Math.sqrt(pj) * (cell - 6);
                const gside = Math.sqrt(pr * ps) * (cell - 6);
                return (
                  <g key={`${r}${s}`}>
                    <rect x={r2(mo[0] + s * cell)} y={r2(mo[1] + 8 + r * cell)} width={cell} height={cell} fill="none" stroke="var(--line-strong)" />
                    <rect x={r2(cx - side / 2)} y={r2(cy - side / 2)} width={r2(side)} height={r2(side)} fill={ROLE.w} opacity={0.75} />
                    <rect x={r2(cx - gside / 2)} y={r2(cy - gside / 2)} width={r2(gside)} height={r2(gside)} fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="4 3" />
                    <text x={r2(mo[0] + s * cell + cell - 4)} y={r2(mo[1] + 8 + r * cell + 12)} textAnchor="end" fontSize={10.5} style={{ ...nodeFont, fill: 'var(--ink-2)', fontWeight: 500 }}>
                      {num(pj, 3)}
                    </text>
                  </g>
                );
              }),
            )}
            {[0, 1].map((s) => (
              <text key={`c${s}`} x={r2(mo[0] + s * cell + cell / 2)} y={r2(mo[1] + 8 + 2 * cell + 14)} textAnchor="middle" fontSize={11} style={{ ...nodeFont, fill: ROLE.e1 }}>
                Aspersor {s ? 'sí' : 'no'}
              </text>
            ))}
            {[0, 1].map((r) => (
              <text key={`r${r}`} x={r2(mo[0] - 6)} y={r2(mo[1] + 8 + r * cell + cell / 2 + 4)} textAnchor="end" fontSize={11} style={{ ...nodeFont, fill: ROLE.u }}>
                Lluvia {r ? 'sí' : 'no'}
              </text>
            ))}
          </svg>
        )}
      </div>
      <Legend
        items={[
          { label: 'posterior dada la evidencia', color: ROLE.w, kind: 'area' },
          { label: 'producto de marginales (independencia)', color: 'var(--ink)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
