import { useState, type ReactNode } from 'react';
import { Widget, Select, Button, Readout, Callout, RichText } from '@/widgets/kit';
import s from './l22.module.css';

/*
  Interactivo 2 de m01-l22: explorador de estados de tácticas al estilo de Lean 4.
  Pregunta: ¿qué hace de verdad una táctica? Transforma objetivos (hipótesis ⊢ meta) y, a la vez, va rellenando un
  término de prueba con huecos ?_. El lector aplica intro, apply, exact, cases, induction, rw, simp, rfl o ring; ve el
  estado como en el panel de Lean, el guion que escribiría y el término que se genera (induction = aplicar el
  recursor Nat.rec o List.rec). Los errores reproducen los motivos por los que el asistente rechaza una táctica, y
  sorry cierra cualquier objetivo... dejando un hueco que #print axioms delata.
  El panel es una simulación guionizada: cada estado y cada mensaje se ha escrito a mano a partir de lo que hace Lean.
*/

type Tac = 'intro' | 'exact' | 'apply' | 'left' | 'right' | 'cases' | 'induction' | 'rw' | 'simp' | 'rfl' | 'ring' | 'sorry';
const PALETTE: Tac[] = ['intro', 'exact', 'apply', 'left', 'right', 'cases', 'induction', 'rw', 'simp', 'rfl', 'ring', 'sorry'];

interface MoveDef {
  tac: Tac;
  code: string;
  sub?: string[];
  /** nombres de los casos (induction, cases): el guion los escribe como | caso => */
  labels?: string[];
  term?: string;
  msg?: string;
  /** si la variante falla: el error del asistente */
  err?: string;
  needs?: 'lemma';
}
interface GoalDef {
  hyps: [string, string][];
  target: string;
  moves: MoveDef[];
  errors?: Partial<Record<Tac, string>>;
  stuck?: string;
}
interface Thm {
  id: string;
  label: string;
  decl: string;
  root: string;
  goals: Record<string, GoalDef>;
  done: string;
}

const EQ = 'Eq.mpr ⋯ {0}';

const THMS: Thm[] = [
  {
    id: 'contra',
    label: 'Contrarrecíproco',
    decl: 'theorem contra (p q : Prop) : (p → q) → ¬q → ¬p := by',
    root: 'g0',
    done: 'Tres intro y después apply, apply y exact (o un solo exact con el término entero): en ambos casos el término es fun hpq hnq hp => hnq (hpq hp), exactamente el λ-término de la sección de Curry-Howard.',
    goals: {
      g0: {
        hyps: [['p q', 'Prop']],
        target: '(p → q) → ¬q → ¬p',
        moves: [{ tac: 'intro', code: 'intro hpq', sub: ['g1'], term: 'fun hpq => {0}', msg: 'intro introduce el antecedente como hipótesis: es la regla →I, y en el término, una λ.' }],
        errors: {
          exact: 'exact falló: no hay a mano ningún término de tipo (p → q) → ¬q → ¬p. Introduce antes las hipótesis.',
          apply: 'apply falló: en el contexto solo hay p q : Prop, que no concluyen nada.',
        },
      },
      g1: {
        hyps: [['p q', 'Prop'], ['hpq', 'p → q']],
        target: '¬q → ¬p',
        moves: [{ tac: 'intro', code: 'intro hnq', sub: ['g2'], term: 'fun hnq => {0}' }],
        errors: { apply: 'apply hpq falló: hpq concluye q, y el objetivo es ¬q → ¬p.' },
      },
      g2: {
        hyps: [['p q', 'Prop'], ['hpq', 'p → q'], ['hnq', '¬q']],
        target: '¬p',
        moves: [{ tac: 'intro', code: 'intro hp', sub: ['g3'], term: 'fun hp => {0}', msg: '¬p es, por definición, p → False: intro la trata como una implicación más.' }],
        errors: { apply: 'apply hnq falló: hnq : ¬q concluye False, y el objetivo es ¬p. Introduce antes p.' },
      },
      g3: {
        hyps: [['p q', 'Prop'], ['hpq', 'p → q'], ['hnq', '¬q'], ['hp', 'p']],
        target: 'False',
        moves: [
          { tac: 'apply', code: 'apply hnq', sub: ['g4'], term: 'hnq {0}', msg: 'hnq : q → False concluye False: apply deja como objetivo su premisa, q. Es la regla →E leída hacia atrás.' },
          { tac: 'apply', code: 'apply hpq', err: 'apply hpq falló: hpq concluye q y el objetivo es False; no unifican.' },
          { tac: 'exact', code: 'exact hnq (hpq hp)', term: 'hnq (hpq hp)', msg: 'exact recibe el término entero: aplicar hpq a hp da q, y hnq a eso da False.' },
          { tac: 'exact', code: 'exact hp', err: 'exact hp falló: hp tiene tipo p, se esperaba False.' },
        ],
        errors: { intro: 'intro falló: False no es una implicación; no hay nada que introducir.' },
      },
      g4: {
        hyps: [['p q', 'Prop'], ['hpq', 'p → q'], ['hnq', '¬q'], ['hp', 'p']],
        target: 'q',
        moves: [
          { tac: 'apply', code: 'apply hpq', sub: ['g5'], term: 'hpq {0}' },
          { tac: 'exact', code: 'exact hpq hp', term: 'hpq hp' },
          { tac: 'exact', code: 'exact hp', err: 'exact hp falló: hp tiene tipo p, se esperaba q.' },
        ],
      },
      g5: {
        hyps: [['p q', 'Prop'], ['hpq', 'p → q'], ['hnq', '¬q'], ['hp', 'p']],
        target: 'p',
        moves: [{ tac: 'exact', code: 'exact hp', term: 'hp' }],
        errors: { apply: 'apply hpq falló: hpq concluye q, no p. El objetivo p está ya entre las hipótesis: usa exact.' },
      },
    },
  },
  {
    id: 'orswap',
    label: 'Conmutar una disyunción',
    decl: 'theorem or_swap (p q : Prop) : p ∨ q → q ∨ p := by',
    root: 'g0',
    done: 'cases h genera el match del término: una rama por constructor de Or. El orden importaba: primero distinguir casos, después elegir lado.',
    goals: {
      g0: { hyps: [['p q', 'Prop']], target: 'p ∨ q → q ∨ p', moves: [{ tac: 'intro', code: 'intro h', sub: ['g1'], term: 'fun h => {0}' }] },
      g1: {
        hyps: [['p q', 'Prop'], ['h', 'p ∨ q']],
        target: 'q ∨ p',
        moves: [
          { tac: 'cases', code: 'cases h with', sub: ['g2', 'g3'], labels: ['inl hp', 'inr hq'], term: 'match h with\n  | .inl hp => {0}\n  | .inr hq => {1}', msg: 'cases separa h según su constructor: Or.inl con hp : p u Or.inr con hq : q. Es la regla ∨E.' },
          { tac: 'left', code: 'left', sub: ['g1l'], term: 'Or.inl {0}' },
          { tac: 'right', code: 'right', sub: ['g1r'], term: 'Or.inr {0}' },
        ],
        errors: { exact: 'exact h falló: h tiene tipo p ∨ q, se esperaba q ∨ p.' },
      },
      g1l: {
        hyps: [['p q', 'Prop'], ['h', 'p ∨ q']],
        target: 'q',
        moves: [],
        stuck: 'Callejón sin salida: con h : p ∨ q no se puede demostrar q (si h viene de p, no hay ninguna q). Se ha elegido el lado antes de saber en qué caso se está. Deshaz y usa primero cases h.',
      },
      g1r: {
        hyps: [['p q', 'Prop'], ['h', 'p ∨ q']],
        target: 'p',
        moves: [],
        stuck: 'Callejón sin salida: con h : p ∨ q no se puede demostrar p (si h viene de q, no hay ninguna p). Deshaz y distingue antes los casos de h.',
      },
      g2: {
        hyps: [['p q', 'Prop'], ['hp', 'p']],
        target: 'q ∨ p',
        moves: [
          { tac: 'right', code: 'right', sub: ['g4'], term: 'Or.inr {0}' },
          { tac: 'left', code: 'left', sub: ['g2l'], term: 'Or.inl {0}' },
        ],
      },
      g2l: { hyps: [['p q', 'Prop'], ['hp', 'p']], target: 'q', moves: [], stuck: 'Con hp : p no hay forma de demostrar q. Deshaz y elige el otro lado.' },
      g4: { hyps: [['p q', 'Prop'], ['hp', 'p']], target: 'p', moves: [{ tac: 'exact', code: 'exact hp', term: 'hp' }] },
      g3: {
        hyps: [['p q', 'Prop'], ['hq', 'q']],
        target: 'q ∨ p',
        moves: [
          { tac: 'left', code: 'left', sub: ['g5'], term: 'Or.inl {0}' },
          { tac: 'right', code: 'right', sub: ['g3r'], term: 'Or.inr {0}' },
        ],
      },
      g3r: { hyps: [['p q', 'Prop'], ['hq', 'q']], target: 'p', moves: [], stuck: 'Con hq : q no hay forma de demostrar p. Deshaz y elige el otro lado.' },
      g5: { hyps: [['p q', 'Prop'], ['hq', 'q']], target: 'q', moves: [{ tac: 'exact', code: 'exact hq', term: 'hq' }] },
    },
  },
  {
    id: 'sum',
    label: 'Suma de 1 a n (inducción en ℕ)',
    decl: 'def S : Nat → Nat\n  | 0 => 0\n  | n + 1 => S n + (n + 1)\n\ntheorem two_mul_S (n : Nat) : 2 * S n = n * (n + 1) := by',
    root: 'g0',
    done: 'induction aplicó el recursor Nat.rec: la prueba es una función recursiva que, para cada n, construye la igualdad a partir de la de n − 1. ring hizo la parte de álgebra, y la hipótesis de inducción, la parte que ring no podía saber.',
    goals: {
      g0: {
        hyps: [['n', 'ℕ']],
        target: '2 * S n = n * (n + 1)',
        moves: [
          {
            tac: 'induction',
            code: 'induction n with',
            sub: ['gz', 'gs'],
            labels: ['zero', 'succ k ih'],
            term: 'Nat.rec (motive := fun n => 2 * S n = n * (n + 1))\n  {0}\n  (fun k ih => {1})\n  n',
            msg: 'induction aplica el recursor Nat.rec: un objetivo por constructor de ℕ, y en el caso succ la hipótesis de inducción ih.',
          },
        ],
        errors: {
          rfl: 'rfl falló: con n variable, S n no se puede desplegar (la definición distingue 0 y n + 1), así que los dos lados no se reducen al mismo término.',
          simp: 'simp only [S] no progresa: ninguna ecuación de S encaja con S n mientras n sea una variable.',
          ring: 'ring falló: para ring, S n es un átomo y 2 * S n = n * (n + 1) no es una identidad de polinomios.',
          cases: 'cases n separaría 0 y k + 1, pero sin hipótesis de inducción: en el caso k + 1 te faltaría saber algo de S k. Usa induction.',
        },
      },
      gz: {
        hyps: [],
        target: '2 * S 0 = 0 * (0 + 1)',
        moves: [
          { tac: 'rfl', code: 'rfl', term: 'rfl', msg: 'Es un cálculo: S 0 = 0, así que los dos lados valen 0 y son iguales por definición.' },
          { tac: 'simp', code: 'simp [S]', term: '⋯', msg: 'simp despliega S 0 = 0 y simplifica 2 * 0 y 0 * 1.' },
        ],
      },
      gs: {
        hyps: [['k', 'ℕ'], ['ih', '2 * S k = k * (k + 1)']],
        target: '2 * S (k + 1) = (k + 1) * (k + 1 + 1)',
        moves: [
          { tac: 'simp', code: 'simp only [S]', sub: ['gs1'], term: EQ, msg: 'Despliega la segunda ecuación de S: S (k + 1) = S k + (k + 1).' },
          { tac: 'rw', code: 'rw [ih]', err: 'rw [ih] falló: no encuentra el patrón 2 * S k; el objetivo habla de S (k + 1). Despliega antes S.' },
        ],
        errors: {
          ring: 'ring falló: S (k + 1) es un átomo para ring y no sabe relacionarlo con S k.',
          rfl: 'rfl falló: con k variable, los dos lados no se reducen al mismo término.',
        },
      },
      gs1: {
        hyps: [['k', 'ℕ'], ['ih', '2 * S k = k * (k + 1)']],
        target: '2 * (S k + (k + 1)) = (k + 1) * (k + 1 + 1)',
        moves: [
          { tac: 'rw', code: 'rw [Nat.mul_add 2, ih]', sub: ['gs2'], term: EQ, msg: 'Nat.mul_add 2 distribuye: 2 * (S k + (k + 1)) = 2 * S k + 2 * (k + 1). Después ih sustituye 2 * S k.' },
          { tac: 'rw', code: 'rw [Nat.mul_add 2]', sub: ['gs1b'], term: EQ },
          { tac: 'rw', code: 'rw [ih]', err: 'rw [ih] falló: no encuentra el patrón 2 * S k; el objetivo contiene 2 * (S k + (k + 1)). Distribuye antes con Nat.mul_add.' },
        ],
        errors: { ring: 'ring falló: sin usar ih, S k es un átomo y la igualdad no es una identidad de polinomios. ring necesita que la hipótesis de inducción haga antes su trabajo.' },
      },
      gs1b: {
        hyps: [['k', 'ℕ'], ['ih', '2 * S k = k * (k + 1)']],
        target: '2 * S k + 2 * (k + 1) = (k + 1) * (k + 1 + 1)',
        moves: [{ tac: 'rw', code: 'rw [ih]', sub: ['gs2'], term: EQ }],
        errors: { ring: 'ring falló: 2 * S k sigue ahí, y ring no sabe nada de S. Reescribe con ih.' },
      },
      gs2: {
        hyps: [['k', 'ℕ'], ['ih', '2 * S k = k * (k + 1)']],
        target: 'k * (k + 1) + 2 * (k + 1) = (k + 1) * (k + 1 + 1)',
        moves: [{ tac: 'ring', code: 'ring', term: '⋯', msg: 'ring normaliza los dos lados al mismo polinomio, k² + 3k + 2, y cierra el objetivo.' }],
        errors: { rfl: 'rfl falló: con k variable las dos expresiones no se reducen al mismo término; hace falta álgebra (ring).' },
      },
    },
  },
  {
    id: 'lemma',
    label: 'Lema auxiliar: rev (l ++ [a])',
    decl: 'def rev : List α → List α\n  | [] => []\n  | a :: as => rev as ++ [a]\n\ntheorem rev_append_single (l : List α) (a : α) :\n    rev (l ++ [a]) = a :: rev l := by',
    root: 'g0',
    done: 'Lema demostrado. Ya puedes usar rev_append_single en rev_rev.',
    goals: {
      g0: {
        hyps: [['l', 'List α'], ['a', 'α']],
        target: 'rev (l ++ [a]) = a :: rev l',
        moves: [{ tac: 'induction', code: 'induction l with', sub: ['gn', 'gc'], labels: ['nil', 'cons h t ih'], term: 'List.rec (motive := fun l => rev (l ++ [a]) = a :: rev l)\n  {0}\n  (fun h t ih => {1})\n  l', msg: 'Inducción estructural sobre la lista: caso [] y caso h :: t con la hipótesis para t.' }],
        errors: { rfl: 'rfl falló: con l variable, ni l ++ [a] ni rev l se pueden calcular.', simp: 'simp only [rev] no progresa: l no es un constructor.' },
      },
      gn: {
        hyps: [['a', 'α']],
        target: 'rev ([] ++ [a]) = a :: rev []',
        moves: [{ tac: 'rfl', code: 'rfl', term: 'rfl', msg: 'Cálculo: [] ++ [a] = [a] y rev [a] = rev [] ++ [a] = [a]; a la derecha, a :: rev [] = [a].' }],
      },
      gc: {
        hyps: [['a', 'α'], ['h', 'α'], ['t', 'List α'], ['ih', 'rev (t ++ [a]) = a :: rev t']],
        target: 'rev (h :: t ++ [a]) = a :: rev (h :: t)',
        moves: [
          { tac: 'simp', code: 'simp only [List.cons_append, rev]', sub: ['gc1'], term: EQ, msg: 'List.cons_append saca h: (h :: t) ++ [a] = h :: (t ++ [a]); después rev se despliega a los dos lados.' },
          { tac: 'rw', code: 'rw [ih]', err: 'rw [ih] falló: no encuentra rev (t ++ [a]). El objetivo tiene rev (h :: t ++ [a]), que se lee rev ((h :: t) ++ [a]).' },
        ],
      },
      gc1: {
        hyps: [['a', 'α'], ['h', 'α'], ['t', 'List α'], ['ih', 'rev (t ++ [a]) = a :: rev t']],
        target: 'rev (t ++ [a]) ++ [h] = a :: (rev t ++ [h])',
        moves: [
          { tac: 'rw', code: 'rw [ih, List.cons_append]', term: EQ.replace('{0}', 'rfl'), msg: 'ih convierte el lado izquierdo en (a :: rev t) ++ [h], y List.cons_append en a :: (rev t ++ [h]): los dos lados coinciden y rw cierra con rfl.' },
          { tac: 'simp', code: 'simp only [ih, List.cons_append]', term: '⋯', msg: 'simp hace las mismas dos reescrituras y cierra el objetivo.' },
        ],
      },
    },
  },
  {
    id: 'revrev',
    label: 'rev (rev l) = l',
    decl: 'theorem rev_rev (l : List α) : rev (rev l) = l := by',
    root: 'g0',
    done: 'El paso clave no estaba en la inducción sino en el lema: rev (rev t ++ [h]) solo se simplifica sabiendo cómo actúa rev sobre una lista que termina en [h].',
    goals: {
      g0: {
        hyps: [['l', 'List α']],
        target: 'rev (rev l) = l',
        moves: [{ tac: 'induction', code: 'induction l with', sub: ['gn', 'gc'], labels: ['nil', 'cons h t ih'], term: 'List.rec (motive := fun l => rev (rev l) = l)\n  {0}\n  (fun h t ih => {1})\n  l' }],
      },
      gn: { hyps: [], target: 'rev (rev []) = []', moves: [{ tac: 'rfl', code: 'rfl', term: 'rfl', msg: 'rev [] = [] dos veces: cálculo puro.' }] },
      gc: {
        hyps: [['h', 'α'], ['t', 'List α'], ['ih', 'rev (rev t) = t']],
        target: 'rev (rev (h :: t)) = h :: t',
        moves: [
          { tac: 'simp', code: 'simp only [rev]', sub: ['gc1'], term: EQ, msg: 'Despliega el rev interior: rev (h :: t) = rev t ++ [h]. El exterior no se puede desplegar, porque rev t ++ [h] no empieza por un constructor.' },
          { tac: 'rw', code: 'rw [ih]', err: 'rw [ih] falló: no encuentra rev (rev t); el objetivo tiene rev (rev (h :: t)).' },
        ],
      },
      gc1: {
        hyps: [['h', 'α'], ['t', 'List α'], ['ih', 'rev (rev t) = t']],
        target: 'rev (rev t ++ [h]) = h :: t',
        moves: [
          { tac: 'rw', code: 'rw [ih]', err: 'rw [ih] falló: el patrón rev (rev t) no aparece. Lo que hay es rev (rev t ++ [h]): hace falta saber qué hace rev con una lista que termina en [h].' },
          { tac: 'rw', code: 'rw [rev_append_single]', sub: ['gc2'], term: EQ, needs: 'lemma', msg: 'El lema auxiliar con l := rev t y a := h: rev (rev t ++ [h]) = h :: rev (rev t).' },
          { tac: 'rw', code: 'rw [rev_append_single, ih]', term: EQ.replace('{0}', 'rfl'), needs: 'lemma', msg: 'El lema y después ih: queda h :: t = h :: t, que rw cierra con rfl.' },
        ],
        errors: {
          simp: 'simp only [rev, ih] no progresa: ninguna ecuación de rev encaja con rev (rev t ++ [h]), y el patrón de ih no aparece.',
          induction: 'Una inducción nueva sobre t no arregla nada: el obstáculo es rev (_ ++ [h]), que necesita su propio lema, demostrado aparte por inducción.',
        },
      },
      gc2: {
        hyps: [['h', 'α'], ['t', 'List α'], ['ih', 'rev (rev t) = t']],
        target: 'h :: rev (rev t) = h :: t',
        moves: [{ tac: 'rw', code: 'rw [ih]', term: EQ.replace('{0}', 'rfl'), msg: 'Tras reescribir queda h :: t = h :: t, y rw lo cierra con rfl.' }],
      },
    },
  },
];

const GENERIC: Record<Tac, string> = {
  intro: 'intro falló: el objetivo no es una implicación, una negación ni un ∀.',
  exact: 'exact falló: no hay a mano ningún término con exactamente el tipo del objetivo.',
  apply: 'apply falló: ninguna hipótesis tiene una conclusión que unifique con el objetivo.',
  left: 'left falló: el objetivo no es una disyunción.',
  right: 'right falló: el objetivo no es una disyunción.',
  cases: 'cases: no hay ninguna hipótesis disyuntiva que merezca la pena separar aquí.',
  induction: 'induction: aquí no hay ninguna variable de un tipo inductivo sobre la que convenga hacer inducción.',
  rw: 'rw falló: ninguna igualdad disponible tiene un lado izquierdo que aparezca en el objetivo.',
  simp: 'simp no progresa: ninguna regla de reescritura se aplica al objetivo.',
  rfl: 'rfl falló: los dos lados no son iguales por definición (o el objetivo no es una igualdad).',
  ring: 'ring falló: el objetivo no es una identidad entre polinomios.',
  sorry: '',
};

type Closure = { mi: number } | 'sorry';
interface PS {
  open: string[];
  closed: Record<string, Closure>;
  fresh: string | null;
}
const init = (t: Thm): PS => ({ open: [t.root], closed: {}, fresh: null });

/** Historia inicial: rev_rev arranca en el punto donde la inducción sola se atasca (tras induction, rfl y simp). */
function startHist(t: Thm): PS[] {
  const s0 = init(t);
  if (t.id !== 'revrev') return [s0];
  const s1: PS = { open: ['gn', 'gc'], closed: { g0: { mi: 0 } }, fresh: 'g0' };
  const s2: PS = { open: ['gc'], closed: { ...s1.closed, gn: { mi: 0 } }, fresh: 'gn' };
  const s3: PS = { open: ['gc1'], closed: { ...s2.closed, gc: { mi: 0 } }, fresh: 'gc' };
  return [s0, s1, s2, s3];
}
const START_MSG = 'Estado tras induction l, rfl en el caso nil y simp only [rev] en el caso cons. Prueba rw [ih]: ¿por qué no encaja? Deshaz para ver los pasos anteriores.';

function scriptLines(t: Thm, ps: PS, gid: string, ind: string): { text: string; kind?: 'open' | 'sorry' }[] {
  const c = ps.closed[gid];
  if (!c) return [{ text: `${ind}-- objetivo abierto`, kind: 'open' }];
  if (c === 'sorry') return [{ text: `${ind}sorry`, kind: 'sorry' }];
  const m = t.goals[gid].moves[c.mi];
  const out: { text: string; kind?: 'open' | 'sorry' }[] = [{ text: ind + m.code }];
  const subs = m.sub ?? [];
  if (m.labels) {
    subs.forEach((sg, i) => {
      out.push({ text: `${ind}| ${m.labels![i]} =>` });
      out.push(...scriptLines(t, ps, sg, ind + '  '));
    });
  } else if (subs.length === 1) out.push(...scriptLines(t, ps, subs[0], ind));
  return out;
}

function termOf(t: Thm, ps: PS, gid: string): string {
  const c = ps.closed[gid];
  if (!c) return '?_';
  if (c === 'sorry') return 'sorry';
  const m = t.goals[gid].moves[c.mi];
  let out = m.term ?? '⋯';
  (m.sub ?? []).forEach((sg, i) => {
    out = out.replace(`{${i}}`, termOf(t, ps, sg));
  });
  return out;
}

function usesLemma(t: Thm, ps: PS): boolean {
  return Object.entries(ps.closed).some(([g, c]) => c !== 'sorry' && t.goals[g].moves[c.mi].needs === 'lemma');
}

function Highlighted({ text }: { text: string }) {
  const parts = text.split(/(\?_|sorry)/g);
  return (
    <>
      {parts.map((p, i) =>
        p === '?_' ? (
          <span key={i} className={s.open}>
            ?_
          </span>
        ) : p === 'sorry' ? (
          <span key={i} className={s.sorry}>
            sorry
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export default function TacticStateExplorer() {
  const [tid, setTid] = useState('revrev');
  const [hist, setHist] = useState<PS[]>(() => startHist(THMS[4]));
  const [variants, setVariants] = useState<{ tac: Tac; list: number[] } | null>(null);
  const [msg, setMsg] = useState<{ tone: 'info' | 'warn'; text: string } | null>({ tone: 'info', text: START_MSG });
  const [lemmaDone, setLemmaDone] = useState(false);

  const thm = THMS.find((t) => t.id === tid)!;
  const ps = hist[hist.length - 1];
  const curId = ps.open[0];
  const cur = curId ? thm.goals[curId] : null;
  const done = ps.open.length === 0;
  const usedSorry = Object.values(ps.closed).some((c) => c === 'sorry');
  const needLemma = usesLemma(thm, ps);

  const pick = (id: string) => {
    const t = THMS.find((x) => x.id === id)!;
    setTid(id);
    setHist(startHist(t));
    setVariants(null);
    setMsg(id === 'revrev' ? { tone: 'info', text: START_MSG } : null);
  };

  const commit = (mi: number) => {
    if (!cur || !curId) return;
    const m = cur.moves[mi];
    setVariants(null);
    if (m.err) {
      setMsg({ tone: 'warn', text: m.err });
      return;
    }
    const next: PS = { open: [...(m.sub ?? []), ...ps.open.slice(1)], closed: { ...ps.closed, [curId]: { mi } }, fresh: curId };
    setHist([...hist, next]);
    const extra = m.needs === 'lemma' && !lemmaDone ? ' Ojo: rev_append_single aún no está demostrado en esta sesión (elige «Lema auxiliar» en el selector de teorema).' : '';
    setMsg(m.msg || extra ? { tone: 'info', text: (m.msg ?? '') + extra } : null);
    if (next.open.length === 0 && thm.id === 'lemma' && !Object.values(next.closed).some((c) => c === 'sorry')) setLemmaDone(true);
  };

  const press = (tac: Tac) => {
    if (!cur || !curId) return;
    if (tac === 'sorry') {
      setVariants(null);
      setHist([...hist, { open: ps.open.slice(1), closed: { ...ps.closed, [curId]: 'sorry' }, fresh: curId }]);
      setMsg({ tone: 'warn', text: 'sorry cierra el objetivo sin demostrarlo. Lean acepta el archivo con un aviso («declaration uses sorry»), y #print axioms del teorema muestra sorryAx.' });
      return;
    }
    const list = cur.moves.map((m, i) => (m.tac === tac ? i : -1)).filter((i) => i >= 0);
    if (!list.length) {
      setVariants(null);
      setMsg({ tone: 'warn', text: cur.errors?.[tac] ?? GENERIC[tac] });
      return;
    }
    if (list.length === 1) {
      commit(list[0]);
      return;
    }
    setMsg(null);
    setVariants({ tac, list });
  };

  // hipótesis nuevas respecto al objetivo del que procede el actual
  const parentHyps = (() => {
    if (!ps.fresh || !curId) return null;
    const parent = thm.goals[ps.fresh];
    return new Set(parent.hyps.map((h) => h.join(':')));
  })();

  const script = scriptLines(thm, ps, thm.root, '  ');
  const term = termOf(thm, ps, thm.root);

  const renderGoal = (gid: string, i: number): ReactNode => {
    const g = thm.goals[gid];
    // nombre del caso: si el objetivo viene de un movimiento con etiquetas
    let caseName = '';
    for (const [pg, c] of Object.entries(ps.closed)) {
      if (c === 'sorry') continue;
      const m = thm.goals[pg].moves[c.mi];
      const k = (m.sub ?? []).indexOf(gid);
      if (k >= 0 && m.labels) caseName = m.labels[k].split(' ')[0];
    }
    return (
      <div key={gid + i} className={s.goal} data-focus={i === 0 || undefined}>
        <div className={s.goalHead}>
          <span>
            {caseName ? (
              <>
                case <code>{caseName}</code>
              </>
            ) : (
              `objetivo ${i + 1}`
            )}
          </span>
          <span>{i === 0 ? 'en curso' : 'pendiente'}</span>
        </div>
        <div className={s.goalBody}>
          {g.hyps.map(([n, ty]) => (
            <div key={n} className={s.hypLine} data-fresh={(i === 0 && parentHyps && !parentHyps.has(`${n}:${ty}`)) || undefined}>
              <span className={s.hypName}>{n}</span> : {ty}
            </div>
          ))}
          <div className={s.target}>
            <span className={s.turn}>⊢</span>
            {g.target}
          </div>
        </div>
      </div>
    );
  };

  return (
    <Widget
      onReset={() => pick(tid)}
      hint="Pulsa una táctica: si tiene varias formas, elige una. El panel muestra el estado como el de Lean; debajo, el guion y el término de prueba que se va rellenando."
      controls={
        <>
          <Select label="Teorema" value={tid} onChange={pick} options={THMS.map((t) => ({ value: t.id, label: t.label }))} />
          <div>
            <span className={s.label}>Tácticas</span>
            <div className={s.palette}>
              {PALETTE.map((t) => (
                <button key={t} type="button" className={s.tac} data-sorry={t === 'sorry' || undefined} disabled={done} onClick={() => press(t)}>
                  {t}
                </button>
              ))}
            </div>
            {variants && (
              <div className={s.variants}>
                <span className={s.label}>Formas de {variants.tac}</span>
                {variants.list.map((mi) => (
                  <button key={mi} type="button" className={s.variant} onClick={() => commit(mi)}>
                    {cur!.moves[mi].code}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Button
            onClick={() => {
              if (hist.length > 1) setHist(hist.slice(0, -1));
              setMsg(null);
              setVariants(null);
            }}
            disabled={hist.length <= 1}
          >
            Deshacer
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="Objetivos abiertos" value={String(ps.open.length)} emphasis />
          <Readout label="Tácticas aplicadas" value={String(hist.length - 1)} />
          <Readout label="#print axioms" value={usedSorry ? 'sorryAx' : 'sin sorryAx'} color={usedSorry ? 'var(--danger-ink)' : 'var(--success-ink)'} />
          {thm.id === 'revrev' && <Readout label="Lema auxiliar" value={lemmaDone ? 'demostrado' : 'pendiente'} color={lemmaDone ? 'var(--success-ink)' : 'var(--viz-2)'} />}
        </>
      }
    >
      <div className={s.cq}>
        <pre className={`${s.code} ${s.decl}`}>{thm.decl}</pre>
        <div className={s.cols} data-even>
          <div className={s.card}>
            <div className={s.cardTitle}>
              <span>Estado de la prueba</span>
              <span>{done ? 'sin objetivos' : ps.open.length === 1 ? '1 objetivo' : `${ps.open.length} objetivos`}</span>
            </div>
            {done ? (
              <div className={s.closed} data-warn={usedSorry || (needLemma && !lemmaDone) || undefined}>
                {usedSorry ? 'Sin objetivos, pero con sorry: hay huecos' : needLemma && !lemmaDone ? 'Sin objetivos, pendiente del lema' : 'Sin objetivos ∎'}
              </div>
            ) : (
              ps.open.map((g, i) => renderGoal(g, i))
            )}
            {cur?.stuck && (
              <div className={s.msg}>
                <Callout tone="warn">
                  <RichText text={cur.stuck} />
                </Callout>
              </div>
            )}
            {msg && (
              <div className={s.msg}>
                <Callout tone={msg.tone}>
                  <span className={msg.tone === 'warn' ? s.errBox : undefined}>{msg.text}</span>
                </Callout>
              </div>
            )}
            {done && (
              <div className={s.msg}>
                <Callout tone={usedSorry || (needLemma && !lemmaDone) ? 'warn' : 'good'}>
                  {usedSorry
                    ? 'Lean compila el archivo, pero avisa: «declaration uses sorry». El teorema depende de sorryAx: no está demostrado.'
                    : needLemma && !lemmaDone
                      ? 'La prueba es correcta si rev_append_single lo es, pero ese lema aún no está demostrado aquí. Demuéstralo en «Lema auxiliar»; si lo dejaras con sorry, rev_rev heredaría sorryAx.'
                      : thm.done}
                </Callout>
              </div>
            )}
          </div>
          <div className={s.card}>
            <div className={s.cardTitle}>
              <span>Guion</span>
              <span>lo que escribirías en Lean</span>
            </div>
            <pre className={s.code}>
              {script.map((l, i) => (
                <div key={i} className={l.kind === 'open' ? s.cm : undefined}>
                  {l.kind === 'sorry' ? <Highlighted text={l.text} /> : l.text}
                </div>
              ))}
            </pre>
            <div className={s.cardTitle} style={{ marginTop: 'var(--s-3)' }}>
              <span>Término de prueba</span>
              <span>?_ = hueco, ⋯ = oculto</span>
            </div>
            <pre className={s.code} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              <Highlighted text={term} />
            </pre>
          </div>
        </div>
      </div>
    </Widget>
  );
}
