import { useState } from 'react';
import { Widget, Select, Button, Callout, Readout, Tex, RichText } from '@/widgets/kit';
import s from './l04.module.css';
import { goalEnglish } from './goal-en';

type Strategy = 'directa' | 'contra' | 'absurdo' | 'casos';
type Kind = Strategy | 'paso';

interface Hyp {
  name: string;
  tex: string;
}
interface Goal {
  tag?: string;
  hyps: Hyp[];
  target: string;
}
interface Move {
  kind: Kind;
  label: string;
  to?: string;
  /** si el movimiento no sirve: por qué */
  reject?: string;
  prose?: string;
}
interface Node {
  goals: Goal[];
  moves?: Move[];
  blocked?: Partial<Record<Strategy, string>>;
  /** el camino no lleva a ningún sitio: por qué */
  stuck?: string;
  /** comentario final cuando todos los objetivos están cerrados */
  note?: string;
}
interface Theorem {
  id: string;
  label: string;
  statement: string;
  start: string;
  nodes: Record<string, Node>;
}

const STRATS: { kind: Strategy; label: string; color: string }[] = [
  { kind: 'directa', label: 'Directa', color: 'var(--viz-1)' },
  { kind: 'contra', label: 'Contrarrecíproco', color: 'var(--viz-2)' },
  { kind: 'absurdo', label: 'Absurdo', color: 'var(--viz-8)' },
  { kind: 'casos', label: 'Casos', color: 'var(--viz-7)' },
];
const KIND_LABEL: Record<Kind, string> = { directa: 'directa', contra: 'contrarrecíproco', absurdo: 'absurdo', casos: 'casos', paso: 'paso' };
const KIND_COLOR: Record<Kind, string> = { directa: 'var(--viz-1)', contra: 'var(--viz-2)', absurdo: 'var(--viz-8)', casos: 'var(--viz-7)', paso: 'var(--ink-3)' };

const GENERIC: Record<Strategy, string> = {
  directa: 'La estrategia directa supone el antecedente de un condicional, y el objetivo actual no es un condicional.',
  contra: 'El contrarrecíproco solo se aplica a un objetivo de la forma $P \\to Q$, y el actual no lo es.',
  absurdo: 'Aquí suponer la negación del objetivo no aporta nada aprovechable: sigue con los pasos.',
  casos: 'No hay ninguna disyunción útil sobre la que dividir en casos en este punto.',
};

const R = String.raw;
const N: Hyp = { name: 'n', tex: R`n \in \Z` };
const PAR = R`n^2 \text{ par} \to n \text{ par}`;

const THEOREMS: Theorem[] = [
  {
    id: 'par',
    label: 'Si n² es par, n es par',
    statement: 'Para todo entero $n$: si $n^2$ es par, entonces $n$ es par.',
    start: 'a0',
    nodes: {
      a0: {
        goals: [{ hyps: [], target: R`\forall n \in \Z\;\big(n^2 \text{ par} \to n \text{ par}\big)` }],
        moves: [{ kind: 'paso', label: 'Fijar un $n$ arbitrario (introducir $\\forall$)', to: 'a1', prose: 'Sea $n$ un entero arbitrario.' }],
        blocked: {
          directa: 'El objetivo empieza por $\\forall$: antes de suponer nada hay que fijar un $n$ arbitrario (mira los pasos).',
          contra: 'Todavía no hay condicional: el objetivo empieza por $\\forall$. Fija primero un $n$ arbitrario.',
          absurdo: 'Podrías, pero suponer que algún $n$ falla te obliga igualmente a trabajar con un $n$ concreto. Fija primero $n$.',
          casos: 'Para dividir en casos necesitas un objeto sobre el que razonar: fija primero $n$.',
        },
      },
      a1: {
        goals: [{ hyps: [N], target: PAR }],
        moves: [
          { kind: 'directa', label: '', to: 'a2d', prose: 'Supongamos que $n^2$ es par; hay que ver que $n$ es par.' },
          { kind: 'contra', label: '', to: 'a2c', prose: 'Probamos el contrarrecíproco: supongamos que $n$ es impar y veamos que $n^2$ es impar.' },
          { kind: 'absurdo', label: '', to: 'a2a', prose: 'Supongamos, para llegar a una contradicción, que $n^2$ es par y que $n$ no lo es, es decir, que es impar.' },
          { kind: 'casos', label: '', to: 'a2k', prose: 'Todo entero es par o impar: distinguimos los dos casos.' },
        ],
      },
      a2d: {
        goals: [{ hyps: [N, { name: 'h', tex: R`n^2 \text{ par}` }], target: R`n \text{ par}` }],
        moves: [{ kind: 'paso', label: 'Desplegar la definición de par en $h$', to: 'a3d', prose: 'Por definición, $n^2 = 2k$ para algún entero $k$.' }],
      },
      a3d: {
        goals: [{ hyps: [N, { name: 'k', tex: R`k \in \Z` }, { name: 'h', tex: R`n^2 = 2k` }], target: R`\exists j \in \Z,\; n = 2j` }],
        moves: [
          {
            kind: 'paso',
            label: 'Testigo $j = \\sqrt{2k}/2$',
            reject: 'Para valer como testigo, $\\sqrt{2k}/2$ tendría que ser un entero, y eso es exactamente lo que quieres demostrar: sería razonar en círculo.',
          },
        ],
        stuck: 'Atasco. La hipótesis habla de $n^2$ y el objetivo de $n$, y no hay álgebra que lleve de una a otro sin usar lo que se quiere probar. Deshaz hasta el condicional y prueba el contrarrecíproco: ahí la información va en la dirección fácil, de $n$ a $n^2$.',
      },
      a2c: {
        goals: [{ hyps: [N, { name: 'h', tex: R`n \text{ impar}` }], target: R`n^2 \text{ impar}` }],
        moves: [{ kind: 'paso', label: 'Desplegar la definición de impar en $h$', to: 'a3c', prose: 'Entonces $n = 2k + 1$ para algún entero $k$.' }],
      },
      a3c: {
        goals: [{ hyps: [N, { name: 'k', tex: R`k \in \Z` }, { name: 'h', tex: R`n = 2k + 1` }], target: R`\exists j \in \Z,\; n^2 = 2j + 1` }],
        moves: [
          { kind: 'paso', label: 'Testigo $j = 2k^2 + 2k$', to: 'a4c', prose: 'Tomamos $j = 2k^2 + 2k$.' },
          {
            kind: 'paso',
            label: 'Testigo $j = k^2$',
            reject: 'No funciona: $(2k+1)^2 = 4k^2 + 4k + 1$, que no es $2k^2 + 1$ (con $k = 1$, $9 \\neq 3$). El testigo se lee desarrollando el cuadrado.',
          },
        ],
      },
      a4c: {
        goals: [{ hyps: [N, { name: 'k', tex: R`k \in \Z` }, { name: 'h', tex: R`n = 2k + 1` }], target: R`(2k+1)^2 = 2(2k^2 + 2k) + 1` }],
        moves: [{ kind: 'paso', label: 'Desarrollar el cuadrado', to: 'a5c', prose: 'En efecto, $n^2 = (2k+1)^2 = 4k^2 + 4k + 1 = 2(2k^2 + 2k) + 1$, que es impar.' }],
      },
      a5c: {
        goals: [],
        note: 'Contrarrecíproco. La forma del enunciado decidió la estrategia: partiendo de $n$ impar se puede calcular $n^2$; partiendo de $n^2$ par no hay manera de calcular $n$.',
      },
      a2a: {
        goals: [{ hyps: [N, { name: 'h_1', tex: R`n^2 \text{ par}` }, { name: 'h_2', tex: R`n \text{ impar}` }], target: R`\bot` }],
        moves: [{ kind: 'paso', label: 'Desplegar $h_2$ y calcular $n^2$', to: 'a3a', prose: 'Como $n = 2k + 1$, se tiene $n^2 = 2(2k^2 + 2k) + 1$, que es impar.' }],
      },
      a3a: {
        goals: [
          {
            hyps: [N, { name: 'h_1', tex: R`n^2 \text{ par}` }, { name: 'h_2', tex: R`n = 2k + 1` }, { name: 'h_3', tex: R`n^2 \text{ impar}` }],
            target: R`\bot`,
          },
        ],
        moves: [{ kind: 'paso', label: '$h_1$ y $h_3$ se contradicen ($\\lnot$E)', to: 'a4a', prose: 'Pero $n^2$ es par por $h_1$: contradicción.' }],
      },
      a4a: {
        goals: [],
        note: 'Cierra, pero mira lo que has hecho: $h_3$ salió solo de $h_2$, y $h_1$ se usó únicamente al final para chocar con ella. Es un contrarrecíproco disfrazado de absurdo; escrito como contrarrecíproco, la contradicción sobra.',
      },
      a2k: {
        goals: [
          { tag: 'caso 1: $n$ par', hyps: [N, { name: 'h_p', tex: R`n \text{ par}` }], target: PAR },
          { tag: 'caso 2: $n$ impar', hyps: [N, { name: 'h_i', tex: R`n \text{ impar}` }], target: PAR },
        ],
        moves: [{ kind: 'paso', label: 'Caso 1: el consecuente ya es la hipótesis $h_p$', to: 'a3k', prose: 'Si $n$ es par, la implicación se cumple porque su consecuente es cierto.' }],
      },
      a3k: {
        goals: [{ tag: 'caso 2: $n$ impar', hyps: [N, { name: 'h_i', tex: R`n \text{ impar}` }], target: PAR }],
        moves: [{ kind: 'directa', label: '', to: 'a4k', prose: 'Si $n$ es impar, supongamos que $n^2$ es par.' }],
      },
      a4k: {
        goals: [{ tag: 'caso 2: $n$ impar', hyps: [N, { name: 'h_i', tex: R`n \text{ impar}` }, { name: 'h', tex: R`n^2 \text{ par}` }], target: R`n \text{ par}` }],
        moves: [{ kind: 'paso', label: 'Calcular $n^2$ a partir de $h_i$', to: 'a5k', prose: 'Como $n = 2k + 1$, $n^2$ es impar.' }],
      },
      a5k: {
        goals: [
          {
            tag: 'caso 2: $n$ impar',
            hyps: [N, { name: 'h_i', tex: R`n \text{ impar}` }, { name: 'h', tex: R`n^2 \text{ par}` }, { name: "h'", tex: R`n^2 \text{ impar}` }],
            target: R`n \text{ par}`,
          },
        ],
        moves: [
          {
            kind: 'paso',
            label: "$h$ y $h'$ se contradicen: de $\\bot$, cualquier cosa",
            to: 'a6k',
            prose: 'Eso contradice que $n^2$ sea par, y de una contradicción se sigue cualquier cosa; en particular, que $n$ es par.',
          },
        ],
      },
      a6k: {
        goals: [],
        note: 'Válida, pero el caso 1 es trivial y el caso 2 es el contrarrecíproco con otro nombre. Dividir en casos según la conclusión rara vez aclara nada.',
      },
    },
  },
  {
    id: 'raiz',
    label: '√2 es irracional',
    statement: '$\\sqrt 2$ no es un número racional.',
    start: 'b0',
    nodes: {
      b0: {
        goals: [{ hyps: [], target: R`\sqrt{2} \notin \Q` }],
        moves: [{ kind: 'absurdo', label: '', to: 'b1', prose: 'Supongamos, para llegar a una contradicción, que $\\sqrt 2$ es racional.' }],
        blocked: {
          directa: 'El objetivo es una negación, $\\lnot(\\sqrt 2 \\in \\Q)$: no hay antecedente que suponer. Para probar $\\lnot P$ se supone $P$ y se busca una contradicción.',
          contra: 'No es un condicional: no hay contrarrecíproco que tomar.',
          casos: '¿En qué casos? Todavía no hay ninguna disyunción sobre la mesa.',
        },
      },
      b1: {
        goals: [{ hyps: [{ name: 'h', tex: R`\sqrt{2} \in \Q` }], target: R`\bot` }],
        moves: [
          { kind: 'paso', label: 'Desplegar con una fracción irreducible', to: 'b2', prose: 'Entonces $\\sqrt 2 = p/q$ con $p, q$ enteros, $q > 0$ y la fracción irreducible.' },
          {
            kind: 'paso',
            label: 'Desplegar con una fracción cualquiera',
            reject: 'Puedes, pero al final llegarás a que $p$ y $q$ son pares, y eso no contradice nada: $4/2$ tiene numerador y denominador pares. Pide la fracción irreducible desde el principio; existe, porque basta dividir por el máximo común divisor.',
          },
        ],
      },
      b2: {
        goals: [{ hyps: [{ name: 'p, q', tex: R`p, q \in \Z,\ q > 0` }, { name: 'h_1', tex: R`\sqrt{2} = p/q` }, { name: 'h_2', tex: R`\gcd(p, q) = 1` }], target: R`\bot` }],
        moves: [{ kind: 'paso', label: 'Elevar $h_1$ al cuadrado', to: 'b3', prose: 'Elevando al cuadrado, $p^2 = 2q^2$, así que $p^2$ es par.' }],
      },
      b3: {
        goals: [
          {
            hyps: [{ name: 'p, q', tex: R`p, q \in \Z,\ q > 0` }, { name: 'h_1', tex: R`\sqrt{2} = p/q` }, { name: 'h_2', tex: R`\gcd(p, q) = 1` }, { name: 'h_3', tex: R`p^2 = 2q^2` }],
            target: R`\bot`,
          },
        ],
        moves: [{ kind: 'paso', label: 'Lema: $p^2$ par implica $p$ par', to: 'b4', prose: 'Por el teorema anterior, $p$ es par: $p = 2r$ para algún entero $r$.' }],
      },
      b4: {
        goals: [
          {
            hyps: [{ name: 'p, q', tex: R`p, q \in \Z,\ q > 0` }, { name: 'h_2', tex: R`\gcd(p, q) = 1` }, { name: 'h_3', tex: R`p^2 = 2q^2` }, { name: 'h_4', tex: R`p = 2r` }],
            target: R`\bot`,
          },
        ],
        moves: [{ kind: 'paso', label: 'Sustituir $h_4$ en $h_3$', to: 'b5', prose: 'Sustituyendo, $4r^2 = 2q^2$, es decir, $q^2 = 2r^2$, y por el mismo lema $q$ es par.' }],
      },
      b5: {
        goals: [
          {
            hyps: [{ name: 'p, q', tex: R`p, q \in \Z,\ q > 0` }, { name: 'h_2', tex: R`\gcd(p, q) = 1` }, { name: 'h_4', tex: R`p = 2r` }, { name: 'h_5', tex: R`q \text{ par}` }],
            target: R`\bot`,
          },
        ],
        moves: [{ kind: 'paso', label: '$h_2$, $h_4$ y $h_5$ se contradicen', to: 'b6', prose: 'Así que $2$ divide a $p$ y a $q$, en contra de que la fracción sea irreducible.' }],
      },
      b6: {
        goals: [],
        note: 'Formalmente es una introducción de la negación ($\\lnot$I): supones $\\sqrt 2 \\in \\Q$, llegas a $\\bot$ y concluyes $\\lnot(\\sqrt 2 \\in \\Q)$. No necesita la regla clásica: vale también en lógica intuicionista.',
      },
    },
  },
  {
    id: 'div',
    label: 'La divisibilidad es transitiva',
    statement: 'Para todos los enteros $a, b, c$: si $a \\mid b$ y $b \\mid c$, entonces $a \\mid c$.',
    start: 'c0',
    nodes: {
      c0: {
        goals: [{ hyps: [], target: R`\forall a, b, c \in \Z\;\big(a \mid b \land b \mid c \to a \mid c\big)` }],
        moves: [{ kind: 'paso', label: 'Fijar $a, b, c$ arbitrarios', to: 'c1', prose: 'Sean $a, b, c$ enteros arbitrarios.' }],
        blocked: { directa: 'Primero el $\\forall$: fija $a, b, c$ arbitrarios.', contra: 'Primero el $\\forall$: fija $a, b, c$ arbitrarios.' },
      },
      c1: {
        goals: [{ hyps: [{ name: 'a, b, c', tex: R`a, b, c \in \Z` }], target: R`a \mid b \land b \mid c \to a \mid c` }],
        moves: [
          { kind: 'directa', label: '', to: 'c2', prose: 'Supongamos que $a \\mid b$ y $b \\mid c$.' },
          { kind: 'contra', label: '', to: 'c2x', prose: 'Por el contrarrecíproco: supongamos que $a \\nmid c$.' },
          { kind: 'absurdo', label: '', to: 'c2y', prose: 'Supongamos que $a \\mid b$, que $b \\mid c$ y, para llegar a una contradicción, que $a \\nmid c$.' },
        ],
        blocked: { casos: 'No hay ninguna disyunción natural aquí: los casos no aportan nada.' },
      },
      c2: {
        goals: [{ hyps: [{ name: 'a, b, c', tex: R`a, b, c \in \Z` }, { name: 'h_1', tex: R`a \mid b` }, { name: 'h_2', tex: R`b \mid c` }], target: R`a \mid c` }],
        moves: [{ kind: 'paso', label: 'Desplegar $h_1$ y $h_2$ (tomar testigos de $\\exists$)', to: 'c3', prose: 'Entonces $b = ak$ y $c = bm$ para ciertos enteros $k$ y $m$.' }],
      },
      c3: {
        goals: [
          {
            hyps: [{ name: 'a, b, c', tex: R`a, b, c \in \Z` }, { name: 'k, m', tex: R`k, m \in \Z` }, { name: 'h_1', tex: R`b = ak` }, { name: 'h_2', tex: R`c = bm` }],
            target: R`\exists j \in \Z,\; c = aj`,
          },
        ],
        moves: [
          { kind: 'paso', label: 'Testigo $j = km$', to: 'c4', prose: 'Tomamos $j = km$.' },
          { kind: 'paso', label: 'Testigo $j = k + m$', reject: '$a(k + m) = ak + am = b + am$, que no es $c$ en general: con $a = 2$ y $k = m = 3$ sale $c = 18$, pero $a(k + m) = 12$.' },
        ],
      },
      c4: {
        goals: [
          {
            hyps: [{ name: 'a, b, c', tex: R`a, b, c \in \Z` }, { name: 'k, m', tex: R`k, m \in \Z` }, { name: 'h_1', tex: R`b = ak` }, { name: 'h_2', tex: R`c = bm` }],
            target: R`c = a(km)`,
          },
        ],
        moves: [{ kind: 'paso', label: 'Sustituir $h_1$ en $h_2$', to: 'c5', prose: 'En efecto, $c = bm = (ak)m = a(km)$, así que $a \\mid c$.' }],
      },
      c5: {
        goals: [],
        note: 'Directa de principio a fin: las hipótesis con $\\exists$ dan testigos ($k$ y $m$) y el objetivo con $\\exists$ pide uno ($km$). Es el patrón más frecuente en teoría de números.',
      },
      c2x: {
        goals: [{ hyps: [{ name: 'a, b, c', tex: R`a, b, c \in \Z` }, { name: 'h', tex: R`a \nmid c` }], target: R`a \nmid b \lor b \nmid c` }],
        stuck: 'Atasco. $a \\nmid c$ dice que no existe ningún $j$ con $c = aj$: es un $\\lnot\\exists$, una hipótesis que no da ningún objeto con el que calcular, y el objetivo es una disyunción de inexistencias. Aquí el contrarrecíproco cambia hipótesis fuertes (testigos) por débiles. Deshaz y usa la directa.',
      },
      c2y: {
        goals: [
          {
            hyps: [{ name: 'a, b, c', tex: R`a, b, c \in \Z` }, { name: 'h_1', tex: R`a \mid b` }, { name: 'h_2', tex: R`b \mid c` }, { name: 'h_3', tex: R`a \nmid c` }],
            target: R`\bot`,
          },
        ],
        moves: [{ kind: 'paso', label: 'Desplegar $h_1$ y $h_2$', to: 'c3y', prose: 'Entonces $b = ak$ y $c = bm$ para ciertos enteros $k$ y $m$.' }],
      },
      c3y: {
        goals: [
          {
            hyps: [{ name: 'a, b, c', tex: R`a, b, c \in \Z` }, { name: 'k, m', tex: R`k, m \in \Z` }, { name: 'h_1', tex: R`b = ak` }, { name: 'h_2', tex: R`c = bm` }, { name: 'h_3', tex: R`a \nmid c` }],
            target: R`\bot`,
          },
        ],
        moves: [{ kind: 'paso', label: '$c = a(km)$ contradice $h_3$', to: 'c4y', prose: 'Pero entonces $c = a(km)$, luego $a \\mid c$, en contra de $h_3$.' }],
      },
      c4y: {
        goals: [],
        note: 'Correcta, pero $h_3$ solo se usó para chocar con la última línea. Quita $h_3$ y esa contradicción y queda la demostración directa: un absurdo innecesario.',
      },
    },
  },
  {
    id: 'tres',
    label: '3 divide a n³ − n',
    statement: 'Para todo entero $n$, $3$ divide a $n^3 - n$.',
    start: 'd0',
    nodes: {
      d0: {
        goals: [{ hyps: [], target: R`\forall n \in \Z,\; 3 \mid n^3 - n` }],
        moves: [{ kind: 'paso', label: 'Fijar un $n$ arbitrario', to: 'd1', prose: 'Sea $n$ un entero arbitrario.' }],
        blocked: { casos: 'Primero fija un $n$ arbitrario: los casos serán sobre él.' },
      },
      d1: {
        goals: [{ hyps: [N], target: R`3 \mid n^3 - n` }],
        moves: [
          {
            kind: 'casos',
            label: '',
            to: 'd2',
            prose: 'Al dividir $n$ entre $3$ el resto es $0$, $1$ o $2$: $n = 3k$, $n = 3k + 1$ o $n = 3k + 2$. Lo comprobamos en cada caso.',
          },
          { kind: 'absurdo', label: '', to: 'd1a', prose: 'Supongamos que $3 \\nmid n^3 - n$.' },
          { kind: 'paso', label: 'Factorizar: $n^3 - n = (n-1)\\,n\\,(n+1)$', to: 'd1f', prose: 'Factorizamos: $n^3 - n = (n-1)\\,n\\,(n+1)$, el producto de tres enteros consecutivos.' },
          { kind: 'paso', label: 'Casos según la paridad de $n$', reject: 'Dividir en par e impar no dice nada sobre la divisibilidad por $3$. Los casos tienen que hablar del divisor: los restos módulo $3$.' },
        ],
        blocked: {
          directa: 'No hay ningún condicional en el objetivo: nada que suponer. Reescribe el objetivo (factoriza) o divide en casos.',
          contra: 'No es un condicional: no hay contrarrecíproco.',
        },
      },
      d1a: {
        goals: [{ hyps: [N, { name: 'h', tex: R`3 \nmid n^3 - n` }], target: R`\bot` }],
        stuck: 'Atasco. Suponer que $3$ no divide da una hipótesis negativa con la que no se puede calcular nada. La reducción al absurdo no es una varita mágica: si no sabes qué contradicción buscar, rara vez ayuda.',
      },
      d1f: {
        goals: [{ hyps: [N], target: R`3 \mid (n-1)\,n\,(n+1)` }],
        moves: [
          {
            kind: 'paso',
            label: 'Entre tres enteros consecutivos hay un múltiplo de $3$',
            to: 'd2f',
            prose: 'Entre tres enteros consecutivos siempre hay un múltiplo de $3$, así que $3$ divide al producto.',
          },
        ],
      },
      d2f: {
        goals: [],
        note: 'Correcta, pero ese «hecho conocido» es otra vez una demostración por casos sobre el resto de $n$ módulo $3$. La factorización organiza el cálculo; no evita los casos.',
      },
      d2: {
        goals: [
          { tag: 'caso $n = 3k$', hyps: [N, { name: 'h', tex: R`n = 3k` }], target: R`3 \mid n^3 - n` },
          { tag: 'caso $n = 3k + 1$', hyps: [N, { name: 'h', tex: R`n = 3k + 1` }], target: R`3 \mid n^3 - n` },
          { tag: 'caso $n = 3k + 2$', hyps: [N, { name: 'h', tex: R`n = 3k + 2` }], target: R`3 \mid n^3 - n` },
        ],
        moves: [{ kind: 'paso', label: 'Caso $n = 3k$: desarrollar', to: 'd3', prose: 'Si $n = 3k$: $n^3 - n = 27k^3 - 3k = 3(9k^3 - k)$.' }],
      },
      d3: {
        goals: [
          { tag: 'caso $n = 3k + 1$', hyps: [N, { name: 'h', tex: R`n = 3k + 1` }], target: R`3 \mid n^3 - n` },
          { tag: 'caso $n = 3k + 2$', hyps: [N, { name: 'h', tex: R`n = 3k + 2` }], target: R`3 \mid n^3 - n` },
        ],
        moves: [{ kind: 'paso', label: 'Caso $n = 3k + 1$: desarrollar', to: 'd4', prose: 'Si $n = 3k + 1$: $n^3 - n = 27k^3 + 27k^2 + 6k = 3(9k^3 + 9k^2 + 2k)$.' }],
      },
      d4: {
        goals: [{ tag: 'caso $n = 3k + 2$', hyps: [N, { name: 'h', tex: R`n = 3k + 2` }], target: R`3 \mid n^3 - n` }],
        moves: [{ kind: 'paso', label: 'Caso $n = 3k + 2$: desarrollar', to: 'd5', prose: 'Si $n = 3k + 2$: $n^3 - n = 27k^3 + 54k^2 + 33k + 6 = 3(9k^3 + 18k^2 + 11k + 2)$.' }],
      },
      d5: {
        goals: [],
        note: 'Por casos: es la eliminación de la disyunción $n \\equiv 0 \\lor n \\equiv 1 \\lor n \\equiv 2 \\pmod 3$. Los casos tienen que ser exhaustivos, y eso lo garantiza la división con resto.',
      },
    },
  },
  {
    id: 'exist',
    label: 'Irracionales con potencia racional',
    statement: 'Existen números irracionales $a$ y $b$ tales que $a^b$ es racional.',
    start: 'e0',
    nodes: {
      e0: {
        goals: [{ hyps: [], target: R`\exists a, b \notin \Q,\; a^b \in \Q` }],
        moves: [
          { kind: 'casos', label: '', to: 'e1', prose: 'O bien $\\sqrt2^{\\sqrt2}$ es racional, o bien no lo es (tercero excluido). Distinguimos los dos casos.' },
          { kind: 'absurdo', label: '', to: 'ea', prose: 'Supongamos que $a^b$ es irracional para todos los irracionales $a$ y $b$.' },
          { kind: 'paso', label: 'Testigo $a = b = \\sqrt 2$', to: 'et', prose: 'Probamos con $a = b = \\sqrt 2$.' },
        ],
        blocked: {
          directa: 'El objetivo es un $\\exists$: la vía directa es proponer un testigo (mira los pasos).',
          contra: 'No es un condicional: no hay contrarrecíproco.',
        },
      },
      et: {
        goals: [{ hyps: [], target: R`\sqrt2^{\sqrt2} \in \Q` }],
        stuck: 'Atasco: nada de lo que sabes decide si $\\sqrt2^{\\sqrt2}$ es racional. (No lo es: es incluso trascendente, por el teorema de Gelfond y Schneider de 1934, pero eso es un resultado profundo.) Deshaz y divide en casos.',
      },
      e1: {
        goals: [
          { tag: 'caso 1', hyps: [{ name: 'h', tex: R`\sqrt2^{\sqrt2} \in \Q` }], target: R`\exists a, b \notin \Q,\; a^b \in \Q` },
          { tag: 'caso 2', hyps: [{ name: 'h', tex: R`\sqrt2^{\sqrt2} \notin \Q` }], target: R`\exists a, b \notin \Q,\; a^b \in \Q` },
        ],
        moves: [{ kind: 'paso', label: 'Caso 1: testigos $a = b = \\sqrt 2$', to: 'e2', prose: 'Si $\\sqrt2^{\\sqrt2}$ es racional, sirven $a = b = \\sqrt 2$.' }],
      },
      e2: {
        goals: [{ tag: 'caso 2', hyps: [{ name: 'h', tex: R`\sqrt2^{\sqrt2} \notin \Q` }], target: R`\exists a, b \notin \Q,\; a^b \in \Q` }],
        moves: [
          {
            kind: 'paso',
            label: 'Caso 2: testigos $a = \\sqrt2^{\\sqrt2}$ y $b = \\sqrt 2$',
            to: 'e3',
            prose: 'Si no lo es, tomamos $a = \\sqrt2^{\\sqrt2}$, irracional por hipótesis, y $b = \\sqrt 2$: $a^b = \\sqrt2^{\\sqrt2 \\cdot \\sqrt2} = \\sqrt2^{\\,2} = 2$.',
          },
          { kind: 'paso', label: 'Caso 2: testigos $a = b = \\sqrt 2$', reject: 'En este caso $\\sqrt2^{\\sqrt2}$ es irracional por hipótesis: ese par no sirve.' },
        ],
      },
      e3: {
        goals: [],
        note: 'No constructiva: has probado que uno de los dos pares funciona sin saber cuál. Una prueba constructiva da el testigo: $a = \\sqrt 2$ y $b = \\log_2 9$, irracional porque $2^m = 9^n$ es imposible con $m, n$ enteros positivos, y $a^b = 3$.',
      },
      ea: {
        goals: [{ hyps: [{ name: 'h', tex: R`\forall a, b \notin \Q,\; a^b \notin \Q` }], target: R`\bot` }],
        moves: [
          {
            kind: 'paso',
            label: 'Aplicar $h$ dos veces',
            to: 'ea2',
            prose: 'Por $h$, $\\sqrt2^{\\sqrt2}$ es irracional; aplicando $h$ otra vez a $\\sqrt2^{\\sqrt2}$ y $\\sqrt 2$, también lo sería $(\\sqrt2^{\\sqrt2})^{\\sqrt2} = 2$, que es racional.',
          },
        ],
      },
      ea2: {
        goals: [],
        note: 'También vale, y tampoco dice cuál es el par. Concluir un $\\exists$ por reducción al absurdo es no constructivo por naturaleza: pasa de $\\lnot\\lnot\\exists$ a $\\exists$ con la regla clásica.',
      },
    },
  },
];

interface Entry {
  node: string;
  kind?: Kind;
  prose?: string;
}

/**
 * Interactivo 1 de m01-l04: panel de hipótesis y objetivo, al estilo de un asistente de prueba.
 * Para cada enunciado, el lector elige estrategias (directa, contrarrecíproco, absurdo, casos) y pasos concretos; el
 * panel muestra en vivo qué hipótesis se ganan (resaltadas) y qué objetivos quedan. Hay caminos que se atascan y
 * pasos que se rechazan con su porqué (razonamiento circular, testigo equivocado, casos que no hablan del divisor), y
 * al cerrar todos los objetivos aparece la demostración escrita en prosa y un comentario sobre la estrategia elegida.
 */
export default function GoalHypothesisPanel({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = (value: string) => en ? (goalEnglish[value] ?? value) : value;
  const tex = (value: string) => en ? value.replace(/\\text\{ impar\}/g, '\\text{ odd}').replace(/\\text\{ par\}/g, '\\text{ even}') : value;
  const [tid, setTid] = useState('par');
  const thm = THEOREMS.find((t) => t.id === tid)!;
  const [hist, setHist] = useState<Entry[]>([{ node: 'a0' }, { node: 'a1', kind: 'paso', prose: 'Sea $n$ un entero arbitrario.' }]);
  const [msg, setMsg] = useState<string | null>(null);

  const cur = hist[hist.length - 1];
  const node = thm.nodes[cur.node];
  const prev = hist.length > 1 ? thm.nodes[hist[hist.length - 2].node] : null;
  const prevHyps = new Set((prev?.goals[0]?.hyps ?? []).map((h) => `${h.name}|${h.tex}`));
  const done = node.goals.length === 0;
  const steps = hist.filter((e) => e.prose);
  const mainStrategy = hist.find((e) => e.kind && e.kind !== 'paso')?.kind;

  const go = (m: Move) => {
    if (m.reject) {
      setMsg(m.reject);
      return;
    }
    if (!m.to) return;
    setHist([...hist, { node: m.to, kind: m.kind, prose: m.prose }]);
    setMsg(null);
  };

  const strategy = (k: Strategy) => {
    if (done) return;
    const m = node.moves?.find((x) => x.kind === k);
    if (m) go(m);
    else setMsg(node.blocked?.[k] ?? GENERIC[k]);
  };

  const pick = (id: string) => {
    const t = THEOREMS.find((x) => x.id === id)!;
    setTid(id);
    setHist([{ node: t.start }]);
    setMsg(null);
  };

  const steps2 = node.moves?.filter((m) => m.kind === 'paso') ?? [];

  return (
    <Widget
      locale={locale}
      hint={en ? "Choose a strategy or a step for the framed goal. If you get stuck, undo and try another." : "Elige una estrategia o un paso para el objetivo enmarcado. Si te atascas, deshaz y prueba otra."}
      onReset={() => {
        setTid('par');
        setHist([{ node: 'a0' }, { node: 'a1', kind: 'paso', prose: 'Sea $n$ un entero arbitrario.' }]);
        setMsg(null);
      }}
      controls={
        <>
          <Select label={en ? "Statement" : "Enunciado"} value={tid} onChange={pick} options={THEOREMS.map((theorem) => ({ value: theorem.id, label: t(theorem.label) }))} />
          <div>
            <span className={s.statementLabel}>{en ? "Strategies" : "Estrategias"}</span>
            <div className={s.moves}>
              {STRATS.map((st) => {
                const has = !!node.moves?.some((x) => x.kind === st.kind);
                return (
                  <button key={st.kind} type="button" className={s.strategy} data-dim={!has || undefined} disabled={done} onClick={() => strategy(st.kind)}>
                    <span className={s.dot} style={{ background: st.color }} aria-hidden="true" />
                    {t(st.label)}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <span className={s.statementLabel}>{en ? "Available steps" : "Pasos disponibles"}</span>
            <div className={s.moves} style={{ flexDirection: 'column' }}>
              {steps2.length ? (
                steps2.map((m) => (
                  <button key={m.label} type="button" className={`${s.strategy} ${s.stepBtn}`} onClick={() => go(m)}>
                    <RichText text={t(m.label)} />
                  </button>
                ))
              ) : (
                <span className={s.empty}>{done ? (en ? 'None: no goals remain.' : 'Ninguno: no quedan objetivos.') : (en ? 'None: choose a strategy here.' : 'Ninguno: aquí toca elegir estrategia.') }</span>
              )}
            </div>
          </div>
          <Button
            onClick={() => {
              if (hist.length > 1) setHist(hist.slice(0, -1));
              setMsg(null);
            }}
            disabled={hist.length <= 1}
          >
            {en ? "Undo" : "Deshacer"}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Open goals" : "Objetivos abiertos"} value={String(node.goals.length)} emphasis />
          <Readout label={en ? "Steps taken" : "Pasos dados"} value={String(steps.length)} />
          <Readout label={en ? 'Main strategy' : 'Estrategia principal'} value={mainStrategy ? t(KIND_LABEL[mainStrategy]) : (en ? 'none yet' : 'ninguna aún')} color={mainStrategy ? KIND_COLOR[mainStrategy] : undefined} />
        </>
      }
    >
      <div className={s.cq}>
      <div className={s.statement}>
        <span className={s.statementLabel}>{en ? "Statement" : "Enunciado"}</span>
        <RichText text={t(thm.statement)} />
      </div>

      <div className={s.cols} style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <div className={s.card}>
          <div className={s.cardTitle}>
            <span>{en ? "Proof state" : "Estado de la prueba"}</span>
            <span>{done ? (en ? 'no goals' : 'sin objetivos') : node.goals.length === 1 ? (en ? '1 goal' : '1 objetivo') : (en ? `${node.goals.length} goals` : `${node.goals.length} objetivos`)}</span>
          </div>
          {done ? (
            <div className={s.closed}>{en ? "All goals closed ∎" : "Todos los objetivos cerrados ∎"}</div>
          ) : (
            node.goals.map((g, gi) => (
              <div key={gi} className={s.goal} data-focus={gi === 0 || undefined}>
                <div className={s.goalHead}>
                  <span>
                    {en ? "Goal" : "Objetivo"} {gi + 1}
                    {g.tag ? (
                      <>
                        {' · '}
                        <RichText text={t(g.tag)} />
                      </>
                    ) : null}
                  </span>
                  <span>{gi === 0 ? (en ? 'in progress' : 'en curso') : (en ? 'pending' : 'pendiente')}</span>
                </div>
                {g.hyps.length > 0 && (
                  <ul className={s.hyps}>
                    {g.hyps.map((h) => {
                      const fresh = gi === 0 && prev !== null && !prevHyps.has(`${h.name}|${h.tex}`);
                      return (
                        <li key={h.name + h.tex} className={s.hyp} data-fresh={fresh || undefined}>
                          <span className={s.hypName}>
                            <Tex>{h.name}</Tex>
                          </span>
                          <Tex>{tex(h.tex)}</Tex>
                          <span className={s.freshTag}>{fresh ? (en ? 'new' : 'nueva') : ''}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className={s.turnstile}>
                  <Tex>{'\\vdash'}</Tex>
                  <Tex>{tex(g.target)}</Tex>
                </div>
              </div>
            ))
          )}
          {node.stuck && (
            <div style={{ marginTop: 'var(--s-2)' }}>
              <Callout tone="warn">
                <RichText text={t(node.stuck)} />
              </Callout>
            </div>
          )}
          {msg && (
            <div style={{ marginTop: 'var(--s-2)' }}>
              <Callout tone="info">
                <RichText text={t(msg)} />
              </Callout>
            </div>
          )}
        </div>

        <div className={s.card}>
          <div className={s.cardTitle}>
            <span>{en ? "Written proof" : "Demostración escrita"}</span>
          </div>
          {steps.length ? (
            <ol className={s.prose}>
              {steps.map((e, i) => (
                <li key={i}>
                  {e.kind && e.kind !== 'paso' && (
                    <span className={s.proseKind} style={{ color: KIND_COLOR[e.kind] }}>
                      {t(KIND_LABEL[e.kind])}
                    </span>
                  )}
                  <RichText text={t(e.prose!)} />
                </li>
              ))}
            </ol>
          ) : (
            <span className={s.empty}>{en ? "Each strategy and step adds a sentence to the proof here." : "Cada estrategia y cada paso añaden aquí una frase de la demostración."}</span>
          )}
          {done && (
            <>
              <div className={s.qed}>∎</div>
              {node.note && (
                <div style={{ marginTop: 'var(--s-2)' }}>
                  <Callout tone="good">
                    <RichText text={t(node.note)} />
                  </Callout>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      </div>
    </Widget>
  );
}
