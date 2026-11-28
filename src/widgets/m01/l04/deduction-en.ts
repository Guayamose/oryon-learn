import { RULES, type Rule, type RuleInfo } from './lib';

type R = Exclude<Rule, 'premisa'>;
const descriptions: Record<R, { what: string; needsFormula?: string; label?: string; tex?: string }> = {
  sup: { what: 'Open a box with an assumption. Anything derived inside depends on it.', needsFormula: 'Formula to assume' },
  copia: { label: 'copy', tex: String.raw`\text{copy}`, what: 'Repeat an accessible line (for example, from an outer box).' },
  andI: { what: 'From two lines, obtain their conjunction.' },
  andE1: { what: 'From a conjunction, obtain its left member.' },
  andE2: { what: 'From a conjunction, obtain its right member.' },
  orI1: { needsFormula: String.raw`Right member $\psi$`, what: String.raw`From $\varphi$, obtain the disjunction $\varphi \lor \psi$ with any $\psi$.` },
  orI2: { needsFormula: String.raw`Left member $\varphi$`, what: String.raw`From $\psi$, obtain the disjunction $\varphi \lor \psi$ with any $\varphi$.` },
  orE: { what: String.raw`By cases: if each member of the disjunction leads to $\chi$, then $\chi$.` },
  impI: { what: String.raw`Close the innermost box: from assumption $\varphi$ and its last line $\psi$, obtain $\varphi \to \psi$.` },
  impE: { what: String.raw`Modus ponens: from $\varphi$ and $\varphi \to \psi$, obtain $\psi$.` },
  notI: { what: String.raw`Close the innermost box if it ends in $\bot$: obtain the negation of its assumption.` },
  notE: { what: String.raw`A formula and its negation yield a contradiction, $\bot$.` },
  botE: { needsFormula: 'Formula to conclude', what: 'Any formula follows from a contradiction (ex falso).' },
  dne: { what: String.raw`The classical rule: from $\lnot\lnot\varphi$, obtain $\varphi$. Without it, $p \lor \lnot p$ cannot be proved.` },
};

export function localizedRule(rule: R, en: boolean): RuleInfo {
  return en ? { ...RULES[rule], ...descriptions[rule] } : RULES[rule];
}

/** Translate the parser and proof checker explanations without changing their logic. */
export function deductionError(message: string, en: boolean): string {
  if (!en) return message;
  const exact: Record<string, string> = {
    'La fórmula está incompleta': 'The formula is incomplete',
    'Escribe una fórmula': 'Enter a formula',
    'Falta la fórmula.': 'A formula is required.',
    'Escribe «premisas ⊢ objetivo» (con ⊢ o |-), por ejemplo: p -> q, q -> r |- p -> r': 'Enter “premises ⊢ goal” (using ⊢ or |-), for example: p -> q, q -> r |- p -> r',
    'Las otras dos líneas deben ser condicionales, uno para cada miembro de la disyunción: $\\varphi \\to \\chi$ y $\\psi \\to \\chi$.': String.raw`The other two lines must be conditionals, one for each member of the disjunction: $\varphi \to \chi$ and $\psi \to \chi$.`,
    'Ninguna de las dos líneas es un condicional: →E necesita $\\varphi$ y $\\varphi \\to \\psi$.': String.raw`Neither line is a conditional: →E needs $\varphi$ and $\varphi \to \psi$.`,
  };
  if (exact[message]) return exact[message];
  const patterns: [RegExp, string][] = [
    [/^No entiendo «(.+)»$/, 'I do not understand “$1”'],
    [/^Falta «(.+)»$/, 'Missing “$1”'],
    [/^Esperaba «(.+)» y hay «(.+)»$/, 'Expected “$1” but found “$2”'],
    [/^Usa variables cortas \(p, q, r\.\.\.\), no «(.+)»$/, 'Use short variables (p, q, r...), not “$1”'],
    [/^«(.+)» no puede ir ahí$/, '“$1” cannot go there'],
    [/^Sobra «(.+)»$/, 'Unexpected “$1”'],
    [/^La línea (\d+) no existe\.$/, 'Line $1 does not exist.'],
    [/^La línea (\d+) está dentro de la caja de las líneas (\d+) a (\d+), que se cerró en la línea (\d+): su suposición ya está descargada y nada de lo que hay dentro se puede usar fuera\.$/, 'Line $1 is inside the box from lines $2 to $3, which was closed on line $4: its assumption has been discharged and nothing inside may be used outside.'],
    [/^Faltan líneas: (.+) cita (\d+)\.$/, 'Lines are missing: $1 cites $2.'],
    [/^La línea (\d+) no es una conjunción: es (.+)\. ∧E solo separa fórmulas de la forma (.+)\.$/, 'Line $1 is not a conjunction: it is $2. ∧E only separates formulas of the form $3.'],
    [/^La primera línea debe ser una disyunción (.+), y la (\d+) es (.+)\.$/, 'The first line must be a disjunction $1, but line $2 is $3.'],
    [/^Los antecedentes deben ser los dos miembros de (.+): (.+) y (.+)\. Has citado (.+) y (.+)\.$/, 'The antecedents must be the two members of $1: $2 and $3. You cited $4 and $5.'],
    [/^Los dos casos deben llegar a la misma conclusión, y llegan a (.+) y a (.+)\.$/, 'Both cases must reach the same conclusion, but they reach $1 and $2.'],
    [/^Eso es afirmar el consecuente: de (.+) y (.+) no se sigue (.+)\. →E necesita el antecedente, (.+), no el consecuente\.$/, 'That affirms the consequent: $3 does not follow from $1 and $2. →E needs the antecedent, $4, not the consequent.'],
    [/^El antecedente de (.+) es (.+), pero la otra línea es (.+)\.$/, 'The antecedent of $1 is $2, but the other line is $3.'],
    [/^(.+) y (.+) no son una fórmula y su negación\.$/, '$1 and $2 are not a formula and its negation.'],
    [/^⊥E parte de una contradicción, (.+), y la línea (\d+) es (.+)\.$/, '⊥E starts from a contradiction, $1, but line $2 is $3.'],
    [/^¬¬E necesita una doble negación (.+), y la línea (\d+) es (.+)\.$/, '¬¬E needs a double negation $1, but line $2 is $3.'],
    [/^No hay ninguna caja abierta: (.+) cierra una caja descargando su suposición, así que antes hay que suponer algo\.$/, 'No box is open: $1 closes a box and discharges its assumption, so first assume something.'],
    [/^¬I solo cierra una caja que termina en (.+), y la caja de la línea (\d+) termina en (.+)\. Busca primero una contradicción \(¬E\) dentro de ella\.$/, '¬I only closes a box ending in $1, but the box on line $2 ends in $3. First find a contradiction (¬E) inside it.'],
  ];
  for (const [pattern, replacement] of patterns) if (pattern.test(message)) return message.replace(pattern, replacement);
  return message;
}
