import { useState } from 'react';
import { Widget, Select, Toggle, Slider, Readout, Callout, RichText, ControlGroup, LiveTex, Legend, useWidth, r2, ROLE } from '@/widgets/kit';

/*
  Interactivo 2 de m06-l04: la escalera LP, QP, SOCP, SDP.
  Pregunta: ¿en qué peldaño mínimo cabe un problema y qué le hace un solver cónico al canonicalizarlo?
  El lector elige un problema de la galería o enciende y apaga términos del objetivo y de las restricciones. La
  escalera marca el peldaño mínimo (el máximo de los rangos de los términos), la canonicalización cuenta las variables
  auxiliares y los conos que aparecen para tamaños m, n y k ajustables, y una tabla dice qué solvers lo aceptan.
*/

type Rank = -1 | 0 | 1 | 2 | 3 | 4;
const LADDER = ['LP', 'QP', 'SOCP', 'SDP'] as const;

interface Term {
  id: string;
  kind: 'obj' | 'con';
  label: string; // para el interruptor
  short: string; // para la etiqueta dentro de la escalera
  rank: Rank;
}

const TERMS: Term[] = [
  { id: 'l1', kind: 'obj', label: '$\\norm{\\mat{A}\\vb{x}-\\vb{b}}_1$', short: 'ℓ1', rank: 0 },
  { id: 'linf', kind: 'obj', label: '$\\norm{\\mat{A}\\vb{x}-\\vb{b}}_\\infty$', short: 'ℓ∞', rank: 0 },
  { id: 'l1pen', kind: 'obj', label: '$\\lambda\\norm{\\vb{x}}_1$', short: 'λ‖x‖1', rank: 0 },
  { id: 'ls', kind: 'obj', label: '$\\norm{\\mat{A}\\vb{x}-\\vb{b}}_2^2$', short: '‖·‖₂²', rank: 1 },
  { id: 'quad', kind: 'obj', label: '$\\vb{x}\\T\\mat{P}\\vb{x}$, $\\mat{P}\\succeq 0$', short: 'xᵀPx', rank: 1 },
  { id: 'l2', kind: 'obj', label: '$\\norm{\\mat{A}\\vb{x}-\\vb{b}}_2$ (sin cuadrado)', short: '‖·‖₂', rank: 2 },
  { id: 'lmax', kind: 'obj', label: '$\\lambda_{\\max}(\\mat{A}_0+\\sum_i x_i\\mat{A}_i)$', short: 'λmax', rank: 3 },
  { id: 'nuc', kind: 'obj', label: '$\\norm{\\mat{X}}_*$ (norma nuclear)', short: '‖X‖*', rank: 3 },
  { id: 'lse', kind: 'obj', label: '$\\log\\sum_i e^{x_i}$', short: 'lse', rank: 4 },
  { id: 'lin', kind: 'con', label: '$\\mat{G}\\vb{x}\\le\\vb{h}$', short: 'Gx≤h', rank: 0 },
  { id: 'box', kind: 'con', label: '$\\norm{\\vb{x}}_\\infty\\le 1$', short: '‖x‖∞≤1', rank: 0 },
  { id: 'ball', kind: 'con', label: '$\\norm{\\vb{x}}_2\\le 1$', short: '‖x‖₂≤1', rank: 2 },
  { id: 'lmi', kind: 'con', label: '$\\sum_i x_i\\mat{F}_i\\preceq\\mat{G}$ (LMI)', short: 'LMI', rank: 3 },
  { id: 'out', kind: 'con', label: '$\\norm{\\vb{x}}_2\\ge 1$ (norma por encima)', short: '‖x‖₂≥1', rank: -1 },
];

interface Preset {
  label: string;
  terms: string[];
}

const GALLERY: Record<string, Preset> = {
  l1: { label: 'Regresión con norma ℓ1', terms: ['l1'] },
  cheb: { label: 'Ajuste minimax (ℓ∞) con cotas', terms: ['linf', 'box'] },
  lasso: { label: 'Lasso (ℓ2² más ℓ1)', terms: ['ls', 'l1pen'] },
  port: { label: 'Cartera media-varianza', terms: ['quad', 'lin'] },
  ball: { label: 'Mínimos cuadrados en una bola', terms: ['ls', 'ball'] },
  robust: { label: 'Mínimos cuadrados robustos', terms: ['l2', 'ball'] },
  eig: { label: 'Minimizar el autovalor máximo', terms: ['lmax'] },
  comp: { label: 'Completado de matrices (nuclear)', terms: ['nuc', 'lin'] },
  maxcut: { label: 'Relajación de MAXCUT', terms: ['lmi'] },
  soft: { label: 'Log-suma-exponencial con restricciones', terms: ['lse', 'lin'] },
  bad: { label: 'Una trampa: norma por encima', terms: ['ls', 'out'] },
};

const SOLVERS: { name: string; max: Rank; note: string }[] = [
  { name: 'HiGHS', max: 1, note: 'LP y QP' },
  { name: 'OSQP', max: 1, note: 'LP y QP' },
  { name: 'Clarabel', max: 4, note: 'LP a SDP y exponencial' },
  { name: 'SCS', max: 4, note: 'LP a SDP y exponencial' },
];

interface Canon {
  vars: number;
  lin: number;
  soc: number[];
  psd: number[];
  exp: number;
}

function canon(active: Term[], m: number, n: number, k: number): Canon {
  const c: Canon = { vars: 0, lin: 0, soc: [], psd: [], exp: 0 };
  for (const t of active) {
    switch (t.id) {
      case 'l1':
        c.vars += m;
        c.lin += 2 * m;
        break;
      case 'linf':
        c.vars += 1;
        c.lin += 2 * m;
        break;
      case 'l1pen':
        c.vars += n;
        c.lin += 2 * n;
        break;
      case 'l2':
        c.vars += 1;
        c.soc.push(m + 1);
        break;
      case 'lmax':
        c.vars += 1;
        c.psd.push(k);
        break;
      case 'nuc':
        c.vars += k * (k + 1) + 1;
        c.lin += 1;
        c.psd.push(2 * k);
        break;
      case 'lse':
        c.vars += n + 1;
        c.lin += 1;
        c.exp += n;
        break;
      case 'lin':
        c.lin += n;
        break;
      case 'box':
        c.lin += 2 * n;
        break;
      case 'ball':
        c.soc.push(n + 1);
        break;
      case 'lmi':
        c.psd.push(k);
        break;
      default:
        break;
    }
  }
  return c;
}

function coneTex(c: Canon): string {
  const parts: string[] = [];
  if (c.lin > 0) parts.push(`\\R_+^{${c.lin}}`);
  for (const d of c.soc) parts.push(`\\mathcal{Q}^{${d}}`);
  for (const d of c.psd) parts.push(`\\mathcal{S}_+^{${d}}`);
  if (c.exp > 0) parts.push(`\\mathcal{K}_{\\exp}^{${c.exp}}`);
  return parts.length ? `\\mathcal{K} = ${parts.join(' \\times ')}` : '\\mathcal{K} = \\text{ninguno: forma cuadrática pura}';
}

export default function ProblemHierarchyMap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const galleryEn: Record<string, string> = { l1: 'ℓ1 regression', cheb: 'Minimax fit (ℓ∞) with bounds', lasso: 'Lasso (ℓ2² plus ℓ1)', port: 'Mean–variance portfolio', ball: 'Least squares in a ball', robust: 'Robust least squares', eig: 'Minimize the largest eigenvalue', comp: 'Matrix completion (nuclear)', maxcut: 'MAXCUT relaxation', soft: 'Log-sum-exp with constraints', bad: 'A trap: norm above a bound' };
  const termLabel = (t: Term) => en ? t.label.replace('(sin cuadrado)', '(unsquared)').replace('(norma nuclear)', '(nuclear norm)').replace('(norma por encima)', '(norm above bound)') : t.label;
  const [preset, setPreset] = useState<string>('lasso');
  const [on, setOn] = useState<string[]>(GALLERY.lasso.terms);
  const [m, setM] = useState(100);
  const [n, setN] = useState(20);
  const [k, setK] = useState(10);
  const [ref, W] = useWidth<HTMLDivElement>(560, 280);

  const active = TERMS.filter((t) => on.includes(t.id));
  const nonconvex = active.some((t) => t.rank === -1);
  const rank: Rank = nonconvex ? -1 : (active.reduce<number>((r, t) => Math.max(r, t.rank), 0) as Rank);
  const c = canon(active, m, n, k);
  const narrow = W < 420;

  const choose = (key: string) => {
    setPreset(key);
    setOn(GALLERY[key].terms);
  };
  const toggle = (id: string, v: boolean) => {
    setPreset('custom');
    setOn((prev) => (v ? [...prev, id] : prev.filter((x) => x !== id)));
  };

  /* geometría de la escalera */
  const H = narrow ? 270 : 262;
  const band = narrow ? 42 : 44;
  const ringX = (i: number) => 4 + i * 10; // i = 0 (SDP, exterior) .. 3 (LP, interior)
  const box = (i: number) => {
    const x = ringX(i);
    const top = 4 + i * band;
    return { x, y: top, w: W - 2 * x, h: H - 4 - 8 * i - top };
  };
  const stairs = [3, 2, 1, 0]; // rango de cada anillo, de fuera hacia dentro

  const styleFor = (r: number) => {
    if (rank === -1) return { fill: 'var(--surface-2)', stroke: 'var(--line-strong)', sw: 1.25 };
    if (r === rank) return { fill: 'var(--accent-soft)', stroke: 'var(--accent)', sw: 2.75 };
    if (r > rank) return { fill: 'var(--accent-softer)', stroke: 'var(--accent)', sw: 1.25 };
    return { fill: 'var(--surface-2)', stroke: 'var(--line-strong)', sw: 1.25 };
  };

  const pills = (r: number) => active.filter((t) => t.rank === r);
  const pillRow = (r: number, x0: number) => {
    let x = x0;
    return pills(r).map((t) => {
      const w = Math.max(34, t.short.length * 6.6 + 14);
      const el = (
        <g key={t.id}>
          <rect x={r2(x)} y={0} width={r2(w)} height={20} rx={10} fill="var(--viz-surface)" stroke={ROLE.e1} strokeWidth={1.25} />
          <text x={r2(x + w / 2)} y={10.5} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fontWeight: 600, fill: 'var(--ink)' }}>
            {t.short}
          </text>
        </g>
      );
      x += w + 6;
      return el;
    });
  };

  const accepted = SOLVERS.map((s) => ({ ...s, ok: rank >= 0 && rank <= s.max }));
  const className = rank === -1 ? (en ? 'nonconvex' : 'no convexo') : rank === 4 ? (en ? 'exponential cone' : 'cono exponencial') : LADDER[rank];

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        choose('lasso');
        setM(100);
        setN(20);
        setK(10);
      }}
      hint={en ? 'Choose a problem or enable terms: the ladder marks the minimum class, and canonicalization counts what it adds.' : 'Elige un problema o enciende términos: la escalera marca el peldaño mínimo, y la canonicalización cuenta lo que añade.'}
      controls={
        <>
          <Select
            label={en ? 'Problem gallery' : 'Problema de la galería'}
            value={preset in GALLERY ? preset : Object.keys(GALLERY)[0]}
            options={Object.entries(GALLERY).map(([key, p]) => ({ value: key, label: en ? galleryEn[key] : p.label }))}
            onChange={choose}
          />
          <ControlGroup title={en ? 'Objective terms (summed)' : 'Términos del objetivo (se suman)'}>
            {TERMS.filter((t) => t.kind === 'obj').map((t) => (
              <Toggle key={t.id} label={termLabel(t)} checked={on.includes(t.id)} onChange={(v) => toggle(t.id, v)} />
            ))}
          </ControlGroup>
          <ControlGroup title={en ? 'Constraints' : 'Restricciones'}>
            {TERMS.filter((t) => t.kind === 'con').map((t) => (
              <Toggle key={t.id} label={termLabel(t)} checked={on.includes(t.id)} onChange={(v) => toggle(t.id, v)} />
            ))}
          </ControlGroup>
          <ControlGroup title={en ? 'Sizes' : 'Tamaños'}>
            <Slider label={en ? String.raw`Rows of $\mat{A}$: $m$` : String.raw`Filas de $\mat{A}$: $m$`} value={m} min={10} max={1000} step={10} onChange={setM} format={(v) => String(v)} />
            <Slider label={en ? 'Unknowns: $n$' : 'Incógnitas: $n$'} value={n} min={5} max={200} step={5} onChange={setN} format={(v) => String(v)} />
            <Slider label={en ? 'Matrix order: $k$' : 'Orden de las matrices: $k$'} value={k} min={3} max={50} step={1} onChange={setK} format={(v) => String(v)} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Minimum class' : 'Peldaño mínimo'} value={className} emphasis />
          <Readout label={en ? 'Auxiliary variables' : 'Variables auxiliares'} value={String(c.vars)} />
          <Readout label={en ? 'Linear inequalities' : 'Desigualdades lineales'} value={String(c.lin)} />
          <Readout label={en ? 'Second-order cones' : 'Conos de segundo orden'} value={c.soc.length ? c.soc.map((d) => `Q${d}`).join(', ') : en ? 'none' : 'ninguno'} />
          <Readout label={en ? 'Semidefinite cones' : 'Conos semidefinidos'} value={c.psd.length ? c.psd.map((d) => `S${d}`).join(', ') : en ? 'none' : 'ninguno'} />
          <Readout label={en ? 'Exponential cones' : 'Conos exponenciales'} value={String(c.exp)} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Ladder of convex problem classes: LP inside QP, inside SOCP, inside SDP' : 'Escalera de clases de problemas convexos: LP dentro de QP, dentro de SOCP, dentro de SDP'} style={{ display: 'block', maxWidth: '100%' }}>
          {stairs.map((r, i) => {
            const b = box(i);
            const s = styleFor(r);
            return (
              <g key={r}>
                <rect x={r2(b.x)} y={r2(b.y)} width={r2(b.w)} height={r2(b.h)} rx={14} fill={s.fill} stroke={s.stroke} strokeWidth={s.sw} />
                <text x={r2(b.x + 14)} y={r2(b.y + 21)} style={{ fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 700, fill: r === rank ? 'var(--accent-strong)' : 'var(--ink-2)' }}>
                  {LADDER[r]}
                </text>
                <g transform={`translate(${r2(b.x + 14 + (narrow ? 38 : 46))}, ${r2(b.y + 10)})`}>{pillRow(r, 0)}</g>
              </g>
            );
          })}
          {rank === -1 && (
            <g>
              <rect x={r2(W / 2 - 128)} y={H / 2 - 22} width={256} height={44} rx={10} fill="var(--viz-surface)" stroke={ROLE.v} strokeWidth={2} />
              <text x={r2(W / 2)} y={H / 2 - 5} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 700, fill: 'var(--ink)' }}>
                {en ? 'Outside the ladder' : 'Fuera de la escalera'}
              </text>
              <text x={r2(W / 2)} y={H / 2 + 12} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fill: 'var(--ink-2)' }}>
                {en ? 'a nonconvex constraint' : 'una restricción no convexa'}
              </text>
            </g>
          )}
        </svg>
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.5rem 0.75rem',
            borderRadius: 10,
            border: rank === 4 ? '2px solid var(--accent)' : '1px solid var(--line-strong)',
            background: rank === 4 ? 'var(--accent-soft)' : 'var(--surface-2)',
            fontSize: 'var(--text-sm)',
            color: 'var(--ink)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.4rem 0.75rem',
          }}
        >
          <strong>{en ? 'Exponential cone' : 'Cono exponencial'}</strong>
          <span style={{ color: 'var(--ink-2)' }}>{en ? 'outside the linear, quadratic and semidefinite ladder: accepted by Clarabel and SCS.' : 'fuera de la escalera lineal, cuadrática y semidefinida: lo aceptan Clarabel y SCS.'}</span>
          {pills(4).length > 0 && <span style={{ color: ROLE.e1, fontWeight: 700 }}>{en ? 'lse active' : 'lse activo'}</span>}
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'minimum class' : 'peldaño mínimo', color: 'var(--accent)', kind: 'area' },
            { label: en ? 'classes also containing it' : 'peldaños que también lo contienen', color: 'var(--accent-softer)', kind: 'area' },
            { label: en ? 'active term' : 'término activo', color: ROLE.e1, kind: 'dot' },
          ]}
        />
      </div>
      <LiveTex tex={en ? coneTex(c).replace('ninguno: forma cuadrática pura', 'none: pure quadratic form') : coneTex(c)} caption={en ? 'Standard-form cone after canonicalization' : 'Cono de la forma estándar tras canonicalizar'} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.6rem', margin: '0.25rem 0 0.5rem' }}>
        {accepted.map((s) => (
          <span
            key={s.name}
            title={en ? (s.max === 1 ? 'LP and QP' : 'LP through SDP and exponential') : s.note}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.2rem 0.65rem',
              borderRadius: 999,
              border: `1.5px solid ${s.ok ? 'var(--accent)' : 'var(--line-strong)'}`,
              background: s.ok ? 'var(--accent-soft)' : 'transparent',
              color: s.ok ? 'var(--ink)' : 'var(--ink-3)',
              textDecoration: s.ok ? 'none' : 'line-through',
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
            }}
          >
            {s.name}
            <span style={{ fontWeight: 400, color: 'var(--ink-2)', textDecoration: 'none' }}>{s.ok ? (en ? 'accepts' : 'acepta') : (en ? 'rejects' : 'rechaza')}</span>
          </span>
        ))}
      </div>
      {rank === -1 && (
        <Callout tone="warn">
          <RichText text={en ? String.raw`The constraint $\norm{\vb{x}}_2 \ge 1$ removes a ball from a convex set: the feasible set is no longer convex, and no solver on this ladder (nor DCP) accepts it.` : String.raw`La restricción $\norm{\vb{x}}_2 \ge 1$ saca de un convexo una bola: el conjunto factible deja de ser convexo y ningún solver de esta escalera (ni DCP) lo acepta.`} />
        </Callout>
      )}
      {rank === 1 && on.includes('ls') && on.includes('l1pen') && (
        <Callout tone="info">
          <RichText text={en ? String.raw`Each $\abs{x_i}$ in $\ell_1$ adds a variable $t_i$ with $-t_i \le x_i \le t_i$: new variables and linear constraints, but no higher class. The quadratic part fixes it at QP.` : String.raw`Cada $\abs{x_i}$ del $\ell_1$ añade una variable $t_i$ con $-t_i \le x_i \le t_i$: variables y restricciones lineales nuevas, pero el peldaño no sube. La parte cuadrática lo fija en QP.`} />
        </Callout>
      )}
    </Widget>
  );
}
