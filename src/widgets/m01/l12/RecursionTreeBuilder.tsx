import { useMemo, useState, type ReactElement } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Select, Readout, LiveTex, Callout, RichText, Player, useStepper, useWidth, ROLE } from '@/widgets/kit';
import { px, svgText, bigFmt, bigTex, tn } from './lib';

/*
  Interactivo 2 de m01-l12: árbol de recursión por niveles.
  Pregunta: en T(n) = a·T(n/b) + n^c, ¿qué niveles del árbol pagan la factura?
  El árbol se dibuja nivel a nivel (el nivel j tiene a^j subproblemas de tamaño n/b^j, con n = b^L) y a la derecha una
  barra con el coste del nivel, a^j (n/b^j)^c = n^c r^j con r = a/b^c. Las hojas (nivel L) cuestan 1 cada una.
  El usuario descubre los tres regímenes: r < 1 manda la raíz, r = 1 todos los niveles pesan igual (factor log n),
  r > 1 mandan las hojas, n^{log_b a}. Lecturas: r, log_b a frente a c, total exacto, peso de la raíz y de las hojas.
*/

type Preset = 'mergesort' | 'binaria' | 'karatsuba' | 'strassen' | 'raiz' | 'hojas' | 'libre';
const PRESETS: Record<Exclude<Preset, 'libre'>, { a: number; b: number; c: number; L: number; label: string }> = {
  mergesort: { a: 2, b: 2, c: 1, L: 5, label: 'Mergesort: 2T(n/2) + n' },
  binaria: { a: 1, b: 2, c: 0, L: 6, label: 'Búsqueda binaria: T(n/2) + 1' },
  karatsuba: { a: 3, b: 2, c: 1, L: 5, label: 'Karatsuba: 3T(n/2) + n' },
  strassen: { a: 7, b: 2, c: 2, L: 4, label: 'Strassen: 7T(n/2) + n²' },
  raiz: { a: 2, b: 2, c: 2, L: 5, label: 'Manda la raíz: 2T(n/2) + n²' },
  hojas: { a: 4, b: 2, c: 1, L: 4, label: 'Mandan las hojas: 4T(n/2) + n' },
};

const INNER = ROLE.u;
const LEAF = ROLE.e1;

export default function RecursionTreeBuilder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [a, setA] = useState(2);
  const [b, setB] = useState(2);
  const [c, setC] = useState(1);
  const [L, setL] = useState(5);
  const [preset, setPreset] = useState<Preset>('mergesort');
  const stepper = useStepper(L + 1, { interval: 700, startAtEnd: true });
  const shown = Math.min(stepper.step, L);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);

  const n = b ** L;
  const r = a / b ** c;
  const logba = Math.log(a) / Math.log(b);
  const levels = useMemo(() => Array.from({ length: L + 1 }, (_, j) => ({ j, count: a ** j, size: n / b ** j, cost: a ** j * (n / b ** j) ** c })), [a, b, c, L, n]);
  const total = levels.reduce((s, l) => s + l.cost, 0);
  const partial = levels.slice(0, shown + 1).reduce((s, l) => s + l.cost, 0);
  const maxCost = Math.max(...levels.map((l) => l.cost));
  const regime = Math.abs(r - 1) < 1e-9 ? 'equal' : r < 1 ? 'root' : 'leaves';

  const apply = (p: Preset) => {
    setPreset(p);
    if (p === 'libre') return;
    const q = PRESETS[p];
    setA(q.a);
    setB(q.b);
    setC(q.c);
    setL(q.L);
    stepper.setPlaying(false);
    stepper.setStep(q.L);
  };
  const free = (f: () => void) => {
    f();
    setPreset('libre');
  };

  // --- geometría ---
  const narrow = w < 520;
  const leftPad = 30;
  const treeW = Math.round((w - leftPad) * (narrow ? 0.5 : 0.56));
  const gap = 14;
  const barX = leftPad + treeW + gap;
  const labelW = narrow ? 56 : 70;
  const barMax = Math.max(30, w - barX - labelW - 4);
  const rowH = narrow ? 30 : 34;
  const top = 24;
  const H = top + (L + 1) * rowH + 6;
  const rowY = (j: number) => top + j * rowH + rowH / 2;
  const maxNodes = Math.floor(treeW / 6);
  const drawn = (j: number) => levels[j].count <= maxNodes;
  const nodeX = (j: number, i: number) => leftPad + ((i + 0.5) / levels[j].count) * treeW;
  const nc = c === 0 ? '1' : Math.abs(c - 1) < 1e-9 ? 'n' : `n^{${tn(c)}}`;

  const theta =
    regime === 'equal' ? (c === 0 ? '\\log n' : `${nc}\\log n`) : regime === 'root' ? nc : `n^{\\log_{${b}} ${a}} = n^{${tn(logba, 3)}}`;
  const rootShare = levels[0].cost / total;
  const leafShare = levels[L].cost / total;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => apply('mergesort')}
      hint={en ? 'Choose a case or adjust $a$, $b$ and $c$, and play the tree level by level: which bars dominate?' : 'Elige un caso o mueve $a$, $b$ y $c$, y reproduce el árbol nivel a nivel: ¿qué barras dominan?'}
      controls={
        <>
          <Select label={en ? 'Case' : 'Caso'} value={preset} onChange={apply} options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k as Preset, label: en ? v.label.replace('Búsqueda binaria', 'Binary search').replace('Manda la raíz', 'Root dominates').replace('Mandan las hojas', 'Leaves dominate') : v.label })), { value: 'libre', label: en ? 'Custom' : 'Libre' }]} />
          <Slider label={en ? 'Subproblems $a$' : 'Subproblemas $a$'} value={a} min={1} max={8} step={1} onChange={(v) => free(() => setA(v))} format={(v) => String(v)} />
          <Slider label={en ? 'Reduction factor $b$' : 'Factor de reducción $b$'} value={b} min={2} max={4} step={1} onChange={(v) => free(() => { setB(v); setL((l) => Math.min(l, v === 2 ? 7 : v === 3 ? 5 : 4)); })} format={(v) => String(v)} />
          <Slider label={en ? 'Exponent $c$ of work $n^c$' : 'Exponente $c$ del trabajo $n^c$'} value={c} min={0} max={3} step={0.05} onChange={(v) => free(() => setC(v))} format={(v) => v.toFixed(2)} />
          <Slider label={en ? 'Depth $L$ ($n = b^L$)' : 'Profundidad $L$ ($n = b^L$)'} value={L} min={1} max={b === 2 ? 7 : b === 3 ? 5 : 4} step={1} onChange={(v) => { setL(v); stepper.setStep(v); }} format={(v) => String(v)} />
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'level' : 'nivel'} ${Math.min(s, L)}`} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`T(n) = ${a === 1 ? '' : a}\\,T(n/${b}) + ${nc},\\quad r = \\frac{a}{b^{c}} = \\frac{${a}}{${b}^{${tn(c)}}} = ${tn(r, 3)}`} />
          <Readout label={en ? '$\\log_b a$ versus $c$' : '$\\log_b a$ frente a $c$'} value={`${logba.toFixed(3)} ${Math.abs(logba - c) < 1e-9 ? '=' : logba > c ? '>' : '<'} ${c.toFixed(2)}`} emphasis />
          <Readout label={`$T(n)$ ${en ? 'with' : 'con'} $n = ${b}^{${L}} = ${bigTex(n)}$`} value={bigFmt(total)} />
          <Readout label={en ? `Sum of levels 0 to ${shown}` : `Suma de los niveles 0 a ${shown}`} value={bigFmt(partial)} />
          <Readout label={en ? 'Root / leaf share' : 'Peso de la raíz / de las hojas'} value={`${(100 * rootShare).toFixed(1)} % / ${(100 * leafShare).toFixed(1)} %`} />
          <LiveTex tex={`T(n) = \\Theta\\big(${theta}\\big)`} />
          <Callout tone="info">
            <RichText
              text={
                en ? (regime === 'root'
                  ? '$r < 1$: cost per level decreases geometrically and the root takes a fixed fraction of the total.'
                  : regime === 'equal' ? '$r = 1$: all levels cost the same and the total is one level’s cost times the number of levels, $\\log_b n + 1$.'
                    : '$r > 1$: cost increases downward and the leaves dominate, $a^L = n^{\\log_b a}$.') : regime === 'root'
                  ? '$r < 1$: el coste por nivel decrece geométricamente y la raíz se lleva una fracción fija del total.'
                  : regime === 'equal'
                    ? '$r = 1$: todos los niveles cuestan lo mismo y el total es el coste de uno por el número de niveles, $\\log_b n + 1$.'
                    : '$r > 1$: el coste crece hacia abajo y mandan las hojas, $a^L = n^{\\log_b a}$.'
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={en ? 'Recursion tree with cost at each level' : 'Árbol de recursión con el coste de cada nivel'} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={px(leftPad)} y={12} style={{ ...svgText, fontSize: 11.5 }} dominantBaseline="middle">
            {en ? (narrow ? 'tree' : 'tree: aʲ subproblems of size n/bʲ') : narrow ? 'árbol' : 'árbol: aʲ subproblemas de tamaño n/bʲ'}
          </text>
          <text x={px(barX)} y={12} style={{ ...svgText, fontSize: 11.5 }} dominantBaseline="middle">
            {en ? (narrow ? 'level cost' : 'level cost: aʲ (n/bʲ)ᶜ') : narrow ? 'coste del nivel' : 'coste del nivel: aʲ (n/bʲ)ᶜ'}
          </text>
          {levels.map((lv) => {
            const j = lv.j;
            const vis = j <= shown;
            const y = rowY(j);
            const isLeaf = j === L;
            const col = isLeaf ? LEAF : INNER;
            const op = vis ? 1 : 0.12;
            const nodes: ReactElement[] = [];
            if (drawn(j)) {
              const spacing = treeW / lv.count;
              const rad = Math.max(1.6, Math.min(8, spacing * 0.32));
              for (let i = 0; i < lv.count; i++) {
                const x = nodeX(j, i);
                if (j > 0 && drawn(j - 1)) {
                  const parent = Math.floor(i / a);
                  nodes.push(<line key={`e${i}`} x1={px(nodeX(j - 1, parent))} y1={px(rowY(j - 1))} x2={px(x)} y2={px(y)} stroke="var(--ink-3)" strokeWidth={spacing > 10 ? 1 : 0.6} opacity={0.6} />);
                }
                nodes.push(<circle key={`n${i}`} cx={px(x)} cy={px(y)} r={px(rad)} fill={col} />);
              }
              if (spacing >= 34 && j <= 2) {
                for (let i = 0; i < lv.count; i++)
                  nodes.push(
                    <text key={`t${i}`} x={px(nodeX(j, i))} y={px(y - rad - 7)} textAnchor="middle" dominantBaseline="middle" style={{ ...svgText, fontSize: 10.5, fontWeight: 500 }}>
                      {bigFmt(lv.size)}
                    </text>,
                  );
              }
            } else {
              nodes.push(<rect key="strip" x={px(leftPad)} y={px(y - 6)} width={px(treeW)} height={12} rx={6} fill={col} opacity={0.35} />);
              if (j > 0 && drawn(j - 1)) {
                const pc = levels[j - 1].count;
                for (let i = 0; i < pc; i++) nodes.push(<line key={`f${i}`} x1={px(nodeX(j - 1, i))} y1={px(rowY(j - 1))} x2={px(nodeX(j - 1, i))} y2={px(y - 6)} stroke="var(--ink-3)" strokeWidth={0.6} opacity={0.6} />);
              }
              nodes.push(
                <text key="lbl" x={px(leftPad + treeW / 2)} y={px(y)} textAnchor="middle" dominantBaseline="middle" style={{ ...svgText, fontSize: 10.5, fill: 'var(--ink)' }}>
                  {`${bigFmt(lv.count)} ${en ? 'nodes' : 'nodos'}`}
                </text>,
              );
            }
            const bw = (lv.cost / maxCost) * barMax;
            return (
              <g key={j} opacity={op} style={{ transition: 'opacity 0.3s' }}>
                <text x={4} y={px(y)} dominantBaseline="middle" style={{ ...svgText, fontSize: 11, fontWeight: 500 }}>
                  {`j=${j}`}
                </text>
                {nodes}
                <rect x={px(barX)} y={px(y - rowH * 0.3)} width={px(Math.max(1, bw))} height={px(rowH * 0.6)} rx={2} fill={col} opacity={0.85} />
                <text x={px(barX + Math.max(1, bw) + 5)} y={px(y)} dominantBaseline="middle" style={{ ...svgText, fontSize: 11 }}>
                  {bigFmt(lv.cost)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </Widget>
  );
}
