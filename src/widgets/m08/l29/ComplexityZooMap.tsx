import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, Callout, RichText, useWidth, useNarrow, VIZ, r2 } from '@/widgets/kit';

/*
  Interactivo 1 de m08-l29: el mapa de las clases de complejidad.
  Pregunta: ¿qué se sabe de verdad sobre cómo se relacionan las clases y qué depende de conjeturas?
  Diagrama de inclusiones demostradas (de abajo arriba). Al pulsar una clase se iluminan las que la contienen y las que
  contiene, y se muestra un problema completo, lo demostrado y lo abierto. El selector «Supuesto» fusiona clases con una
  animación: con P = NP colapsa la jerarquía polinómica entera, pero EXP sigue separada por la jerarquía de tiempo.
*/

type Id = 'L' | 'NL' | 'P' | 'ZPP' | 'RP' | 'coRP' | 'BPP' | 'NP' | 'coNP' | 'S2' | 'P2' | 'PH' | 'PSP' | 'PSPACE' | 'EXP';
type Assume = 'none' | 'bpp' | 'npconp' | 'pnp' | 'ppspace';

interface NodeInfo {
  label: string;
  sup?: string;
  x: number; // posición horizontal normalizada
  row: number; // fila desde arriba
  name: string;
  what: string;
  complete: string;
  known: string;
  open: string;
}

const NODES: Record<Id, NodeInfo> = {
  EXP: {
    label: 'EXP',
    x: 0.5,
    row: 0,
    name: 'Tiempo exponencial',
    what: 'Problemas decidibles en tiempo $2^{p(n)}$ para algún polinomio $p$.',
    complete: 'Ajedrez $n \\times n$ generalizado (Fraenkel y Lichtenstein, 1981) y go con la regla japonesa del ko (Robson, 1983): partidas que pueden durar un número exponencial de jugadas.',
    known: '$\\mathsf{P} \\subsetneq \\mathsf{EXP}$ por el teorema de jerarquía de tiempo: es una de las pocas separaciones demostradas del mapa.',
    open: '¿Es $\\mathsf{PSPACE} = \\mathsf{EXP}$? ¿Y $\\mathsf{NP} = \\mathsf{EXP}$? Ninguna de las dos se ha descartado.',
  },
  PSPACE: {
    label: 'PSPACE',
    x: 0.5,
    row: 1,
    name: 'Espacio polinómico',
    what: 'Problemas decidibles con memoria polinómica, sin límite de tiempo (que en la práctica es como mucho exponencial).',
    complete: 'TQBF (fórmulas booleanas cuantificadas), geografía generalizada, Hex generalizado y, en general, juegos de dos jugadores con partidas de longitud polinómica.',
    known: '$\\mathsf{PSPACE} = \\mathsf{NPSPACE}$ (Savitch). $\\mathsf{NL} \\subsetneq \\mathsf{PSPACE}$ por la jerarquía de espacio. $\\mathsf{PSPACE} \\subseteq \\mathsf{EXP}$ por el grafo de configuraciones.',
    open: '¿Es $\\mathsf{P} = \\mathsf{PSPACE}$? No se sabe, aunque se cree que no.',
  },
  PSP: {
    label: 'P',
    sup: '#P',
    x: 0.5,
    row: 2,
    name: 'Tiempo polinómico con oráculo de conteo',
    what: 'Lo que se decide en tiempo polinómico si se puede preguntar gratis cuántos testigos tiene una instancia de NP.',
    complete: 'Calcular la permanente de una matriz 0/1 (Valiant, 1979), contar asignaciones de una fórmula (#SAT) o contar emparejamientos perfectos: con cualquiera de ellos como oráculo se obtiene la clase.',
    known: '$\\mathsf{PH} \\subseteq \\mathsf{P}^{\\#\\mathsf{P}}$ (teorema de Toda, 1991): contar es al menos tan potente como cualquier número fijo de alternancias. $\\mathsf{P}^{\\#\\mathsf{P}} \\subseteq \\mathsf{PSPACE}$ porque se puede contar recorriendo los testigos uno a uno.',
    open: '¿Es $\\mathsf{P}^{\\#\\mathsf{P}} = \\mathsf{PSPACE}$? ¿Es estricta la inclusión de PH?',
  },
  PH: {
    label: 'PH',
    x: 0.5,
    row: 3,
    name: 'Jerarquía polinómica',
    what: 'La unión de todos los niveles $\\Sigma_k^p$ y $\\Pi_k^p$: fórmulas con un número fijo $k$ de alternancias de cuantificadores sobre testigos polinómicos.',
    complete: 'No se le conoce ninguno, y si lo tuviera colapsaría: un problema PH-completo estaría en algún $\\Sigma_k^p$, y entonces $\\mathsf{PH} = \\Sigma_k^p$.',
    known: '$\\mathsf{PH} \\subseteq \\mathsf{PSPACE}$ (TQBF con $k$ alternancias). Si $\\Sigma_k^p = \\Pi_k^p$ para algún $k$, colapsa a ese nivel.',
    open: '¿Es infinita? Se cree que sí: cada nivel sería estrictamente mayor que el anterior.',
  },
  S2: {
    label: 'Σ₂',
    sup: 'p',
    x: 0.31,
    row: 4,
    name: 'Segundo nivel existencial',
    what: '$x \\in L \\iff \\exists y\\, \\forall z\\; V(x, y, z)$ con $y, z$ de longitud polinómica y $V$ polinómico. Equivale a $\\mathsf{NP}^{\\mathsf{NP}}$.',
    complete: '$\\exists\\forall$-SAT. Entre los naturales, MIN-DNF: ¿tiene esta DNF una equivalente con $\\le k$ términos? (Umans, 2001).',
    known: '$\\mathsf{NP} \\cup \\mathsf{coNP} \\subseteq \\Sigma_2^p$. $\\mathsf{BPP} \\subseteq \\Sigma_2^p \\cap \\Pi_2^p$ (Sipser, Gács y Lautemann, 1983).',
    open: '¿Es $\\Sigma_2^p = \\mathsf{NP}$? Si $\\mathsf{NP} \\subseteq \\mathsf{P/poly}$, la jerarquía entera colapsa a $\\Sigma_2^p$ (Karp y Lipton).',
  },
  P2: {
    label: 'Π₂',
    sup: 'p',
    x: 0.69,
    row: 4,
    name: 'Segundo nivel universal',
    what: '$x \\in L \\iff \\forall y\\, \\exists z\\; V(x, y, z)$: el complemento de $\\Sigma_2^p$, equivale a $\\mathsf{coNP}^{\\mathsf{NP}}$.',
    complete: '$\\forall\\exists$-SAT: para toda asignación de unas variables, ¿existe una de las otras que satisface la fórmula?',
    known: '$\\mathsf{NP} \\cup \\mathsf{coNP} \\cup \\mathsf{BPP} \\subseteq \\Pi_2^p$.',
    open: '¿Es $\\Sigma_2^p = \\Pi_2^p$? Equivaldría a que PH colapsa al segundo nivel.',
  },
  NP: {
    label: 'NP',
    x: 0.13,
    row: 5,
    name: 'Tiempo polinómico no determinista',
    what: 'Problemas cuyos «sí» tienen un certificado corto que se verifica en tiempo polinómico.',
    complete: 'SAT y los miles de problemas que se reducen a él: clique, 3-coloración, ciclo hamiltoniano, suma de subconjuntos.',
    known: '$\\mathsf{RP} \\subseteq \\mathsf{NP}$: una semilla aleatoria que lleva a aceptar es un certificado.',
    open: '¿Es $\\mathsf{P} = \\mathsf{NP}$? ¿Es $\\mathsf{NP} = \\mathsf{coNP}$? ¿Está BPP dentro de NP? Tampoco se sabe.',
  },
  BPP: {
    label: 'BPP',
    x: 0.5,
    row: 5,
    name: 'Aleatorio con error acotado',
    what: 'Algoritmos aleatorios polinómicos que aciertan con probabilidad $\\ge 2/3$ en cada entrada (error bilateral).',
    complete: 'No se le conoce ninguno: es una clase «semántica» (la promesa de error acotado no se puede comprobar mirando la máquina).',
    known: '$\\mathsf{BPP} \\subseteq \\Sigma_2^p \\cap \\Pi_2^p$ y $\\mathsf{BPP} \\subseteq \\mathsf{P/poly}$ (Adleman). Es cerrada por complemento.',
    open: 'Se conjetura $\\mathsf{BPP} = \\mathsf{P}$: lo implican cotas inferiores exponenciales de circuitos (Impagliazzo y Wigderson, 1997). Ni siquiera se sabe si $\\mathsf{BPP} \\subseteq \\mathsf{NP}$.',
  },
  coNP: {
    label: 'coNP',
    x: 0.87,
    row: 5,
    name: 'Complementos de NP',
    what: 'Problemas cuyos «no» tienen certificado corto: los «sí» son afirmaciones universales.',
    complete: 'TAUT: ¿es esta fórmula una tautología? Equivalente: ¿es insatisfacible su negación?',
    known: '$\\mathsf{coRP} \\subseteq \\mathsf{coNP}$.',
    open: '¿Es $\\mathsf{NP} = \\mathsf{coNP}$? Si lo fuera, PH colapsaría a NP.',
  },
  RP: {
    label: 'RP',
    x: 0.31,
    row: 6,
    name: 'Aleatorio con error unilateral',
    what: 'Si la respuesta es «no», el algoritmo nunca acepta; si es «sí», acepta con probabilidad $\\ge 1/2$.',
    complete: 'Ninguno conocido. Ejemplo: ¿es no nulo el polinomio que calcula este circuito aritmético? (Schwartz-Zippel).',
    known: '$\\mathsf{RP} \\subseteq \\mathsf{NP} \\cap \\mathsf{BPP}$.',
    open: '¿Es $\\mathsf{RP} = \\mathsf{P}$? Desaleatorizar el test de identidad polinómica daría cotas inferiores de circuitos (Kabanets e Impagliazzo, 2004).',
  },
  coRP: {
    label: 'coRP',
    x: 0.69,
    row: 6,
    name: 'Complementos de RP',
    what: 'Si la respuesta es «sí», el algoritmo siempre acepta; si es «no», rechaza con probabilidad $\\ge 1/2$.',
    complete: 'Ninguno conocido. Ejemplos: el test de identidad polinómica (¿es nulo este polinomio?) y, hasta 2002, la primalidad con Miller-Rabin.',
    known: '$\\mathsf{coRP} \\subseteq \\mathsf{coNP} \\cap \\mathsf{BPP}$.',
    open: '¿Es $\\mathsf{coRP} = \\mathsf{P}$? La primalidad resultó estar en P (Agrawal, Kayal y Saxena, 2002).',
  },
  ZPP: {
    label: 'ZPP',
    x: 0.5,
    row: 7,
    name: 'Las Vegas en tiempo esperado polinómico',
    what: 'Algoritmos aleatorios que nunca se equivocan y cuyo tiempo esperado es polinómico en cada entrada.',
    complete: 'Ninguno conocido. La primalidad estuvo aquí (Adleman y Huang, 1992) antes de que se demostrara que está en P.',
    known: '$\\mathsf{ZPP} = \\mathsf{RP} \\cap \\mathsf{coRP}$: lo demostrarás en los ejercicios.',
    open: '¿Es $\\mathsf{ZPP} = \\mathsf{P}$?',
  },
  P: {
    label: 'P',
    x: 0.5,
    row: 8,
    name: 'Tiempo polinómico',
    what: 'Problemas decidibles en tiempo $\\bigO(n^c)$ por una máquina determinista.',
    complete: 'Bajo reducciones en espacio logarítmico: evaluar un circuito booleano (CVP) y la programación lineal. Son los problemas «inherentemente secuenciales».',
    known: '$\\mathsf{NL} \\subseteq \\mathsf{P}$ por el grafo de configuraciones. $\\mathsf{P} \\subsetneq \\mathsf{EXP}$ por la jerarquía de tiempo.',
    open: '¿$\\mathsf{P} = \\mathsf{NP}$? ¿$\\mathsf{P} = \\mathsf{PSPACE}$? ¿$\\mathsf{L} = \\mathsf{P}$? Ninguna resuelta.',
  },
  NL: {
    label: 'NL',
    x: 0.5,
    row: 9,
    name: 'Espacio logarítmico no determinista',
    what: 'Problemas decidibles por una máquina no determinista con $\\bigO(\\log n)$ celdas de trabajo (la entrada es de solo lectura).',
    complete: 'Alcanzabilidad en grafos dirigidos (PATH) y 2-SAT, bajo reducciones en espacio logarítmico.',
    known: '$\\mathsf{NL} \\subseteq \\mathsf{SPACE}(\\log^2 n)$ (Savitch) y $\\mathsf{NL} = \\mathsf{coNL}$ (Immerman y Szelepcsényi).',
    open: '¿Es $\\mathsf{L} = \\mathsf{NL}$? Equivale a resolver la alcanzabilidad dirigida en espacio logarítmico determinista.',
  },
  L: {
    label: 'L',
    x: 0.5,
    row: 10,
    name: 'Espacio logarítmico',
    what: 'Problemas decidibles con un número constante de punteros a la entrada: $\\bigO(\\log n)$ bits de memoria de trabajo.',
    complete: 'Ejemplo célebre: alcanzabilidad en grafos no dirigidos (Reingold, 2005), que antes solo se sabía resolver con aleatoriedad.',
    known: '$\\mathsf{L} \\subseteq \\mathsf{NL}$. $\\mathsf{L} \\subsetneq \\mathsf{PSPACE}$ por la jerarquía de espacio.',
    open: '¿$\\mathsf{L} = \\mathsf{NL}$? ¿$\\mathsf{L} = \\mathsf{P}$?',
  },
};

const NODES_EN: Record<Id, Pick<NodeInfo, 'name' | 'what' | 'complete' | 'known' | 'open'>> = {
  EXP: {
    name: 'Exponential time',
    what: String.raw`Problems decidable in time $2^{p(n)}$ for some polynomial $p$.`,
    complete: 'Generalized $n \\times n$ chess (Fraenkel and Lichtenstein, 1981) and go with the Japanese ko rule (Robson, 1983): games that can last exponentially many moves.',
    known: String.raw`$\mathsf{P} \subsetneq \mathsf{EXP}$ by the time hierarchy theorem: one of the few proven separations on the map.`,
    open: String.raw`Is $\mathsf{PSPACE} = \mathsf{EXP}$? What about $\mathsf{NP} = \mathsf{EXP}$? Neither equality has been ruled out.`,
  },
  PSPACE: {
    name: 'Polynomial space',
    what: 'Problems decidable using polynomial memory, without a time limit (which is in fact at most exponential).',
    complete: 'TQBF (quantified Boolean formulas), generalized geography, generalized Hex and, more generally, two-player games of polynomial length.',
    known: String.raw`$\mathsf{PSPACE} = \mathsf{NPSPACE}$ (Savitch). $\mathsf{NL} \subsetneq \mathsf{PSPACE}$ by the space hierarchy. $\mathsf{PSPACE} \subseteq \mathsf{EXP}$ via the configuration graph.`,
    open: String.raw`Is $\mathsf{P} = \mathsf{PSPACE}$? It is unknown, although the expected answer is no.`,
  },
  PSP: {
    name: 'Polynomial time with a counting oracle',
    what: 'What can be decided in polynomial time with free queries for the number of witnesses of an NP instance.',
    complete: 'Computing the permanent of a 0/1 matrix (Valiant, 1979), counting satisfying assignments (#SAT), or counting perfect matchings: using any one as an oracle yields the class.',
    known: String.raw`$\mathsf{PH} \subseteq \mathsf{P}^{\#\mathsf{P}}$ (Toda's theorem, 1991): counting is at least as powerful as any fixed number of alternations. $\mathsf{P}^{\#\mathsf{P}} \subseteq \mathsf{PSPACE}$ because witnesses can be counted one by one.`,
    open: String.raw`Is $\mathsf{P}^{\#\mathsf{P}} = \mathsf{PSPACE}$? Is the inclusion of PH strict?`,
  },
  PH: {
    name: 'Polynomial hierarchy',
    what: String.raw`The union of all levels $\Sigma_k^p$ and $\Pi_k^p$: formulas with a fixed number $k$ of quantifier alternations over polynomial-length witnesses.`,
    complete: String.raw`None is known, and if one existed the hierarchy would collapse: a PH-complete problem would lie in some $\Sigma_k^p$, so $\mathsf{PH} = \Sigma_k^p$.`,
    known: String.raw`$\mathsf{PH} \subseteq \mathsf{PSPACE}$ (TQBF with $k$ alternations). If $\Sigma_k^p = \Pi_k^p$ for some $k$, the hierarchy collapses to that level.`,
    open: 'Is it infinite? It is believed to be: each level would be strictly larger than the preceding one.',
  },
  S2: {
    name: 'Second existential level',
    what: String.raw`$x \in L \iff \exists y\, \forall z\; V(x, y, z)$, with polynomial-length $y, z$ and polynomial-time $V$. It equals $\mathsf{NP}^{\mathsf{NP}}$.`,
    complete: String.raw`$\exists\forall$-SAT. A natural example is MIN-DNF: does this DNF have an equivalent DNF with $\le k$ terms? (Umans, 2001).`,
    known: String.raw`$\mathsf{NP} \cup \mathsf{coNP} \subseteq \Sigma_2^p$. $\mathsf{BPP} \subseteq \Sigma_2^p \cap \Pi_2^p$ (Sipser, Gács and Lautemann, 1983).`,
    open: String.raw`Is $\Sigma_2^p = \mathsf{NP}$? If $\mathsf{NP} \subseteq \mathsf{P/poly}$, the whole hierarchy collapses to $\Sigma_2^p$ (Karp and Lipton).`,
  },
  P2: {
    name: 'Second universal level',
    what: String.raw`$x \in L \iff \forall y\, \exists z\; V(x, y, z)$: the complement of $\Sigma_2^p$, equal to $\mathsf{coNP}^{\mathsf{NP}}$.`,
    complete: String.raw`$\forall\exists$-SAT: for every assignment of some variables, is there an assignment of the others that satisfies the formula?`,
    known: String.raw`$\mathsf{NP} \cup \mathsf{coNP} \cup \mathsf{BPP} \subseteq \Pi_2^p$.`,
    open: String.raw`Is $\Sigma_2^p = \Pi_2^p$? This would be equivalent to PH collapsing to its second level.`,
  },
  NP: {
    name: 'Nondeterministic polynomial time',
    what: 'Problems whose yes instances have a short certificate verifiable in polynomial time.',
    complete: 'SAT and the thousands of problems reducible to it: clique, 3-coloring, Hamiltonian cycle and subset sum.',
    known: String.raw`$\mathsf{RP} \subseteq \mathsf{NP}$: a random seed leading to acceptance is a certificate.`,
    open: String.raw`Is $\mathsf{P} = \mathsf{NP}$? Is $\mathsf{NP} = \mathsf{coNP}$? Is BPP contained in NP? These remain unknown.`,
  },
  BPP: {
    name: 'Randomized with bounded error',
    what: String.raw`Randomized polynomial-time algorithms correct with probability $\ge 2/3$ on every input (two-sided error).`,
    complete: 'None is known: it is a semantic class (the bounded-error promise cannot be checked by inspecting the machine).',
    known: String.raw`$\mathsf{BPP} \subseteq \Sigma_2^p \cap \Pi_2^p$ and $\mathsf{BPP} \subseteq \mathsf{P/poly}$ (Adleman). It is closed under complement.`,
    open: String.raw`$\mathsf{BPP} = \mathsf{P}$ is conjectured; exponential circuit lower bounds imply it (Impagliazzo and Wigderson, 1997). Even $\mathsf{BPP} \subseteq \mathsf{NP}$ is unknown.`,
  },
  coNP: {
    name: 'Complements of NP',
    what: 'Problems whose no instances have short certificates: their yes instances are universal statements.',
    complete: 'TAUT: is this formula a tautology? Equivalently, is its negation unsatisfiable?',
    known: String.raw`$\mathsf{coRP} \subseteq \mathsf{coNP}$.`,
    open: String.raw`Is $\mathsf{NP} = \mathsf{coNP}$? If so, PH would collapse to NP.`,
  },
  RP: {
    name: 'Randomized with one-sided error',
    what: String.raw`For a no instance the algorithm never accepts; for a yes instance it accepts with probability $\ge 1/2$.`,
    complete: 'None is known. Example: is the polynomial computed by this arithmetic circuit nonzero? (Schwartz-Zippel).',
    known: String.raw`$\mathsf{RP} \subseteq \mathsf{NP} \cap \mathsf{BPP}$.`,
    open: String.raw`Is $\mathsf{RP} = \mathsf{P}$? Derandomizing polynomial identity testing would imply circuit lower bounds (Kabanets and Impagliazzo, 2004).`,
  },
  coRP: {
    name: 'Complements of RP',
    what: String.raw`For a yes instance the algorithm always accepts; for a no instance it rejects with probability $\ge 1/2$.`,
    complete: 'None is known. Examples include polynomial identity testing (is this polynomial zero?) and, until 2002, primality with Miller-Rabin.',
    known: String.raw`$\mathsf{coRP} \subseteq \mathsf{coNP} \cap \mathsf{BPP}$.`,
    open: String.raw`Is $\mathsf{coRP} = \mathsf{P}$? Primality turned out to lie in P (Agrawal, Kayal and Saxena, 2002).`,
  },
  ZPP: {
    name: 'Las Vegas in expected polynomial time',
    what: 'Randomized algorithms that never err and have polynomial expected running time on every input.',
    complete: 'None is known. Primality was in this class (Adleman and Huang, 1992) before it was shown to be in P.',
    known: String.raw`$\mathsf{ZPP} = \mathsf{RP} \cap \mathsf{coRP}$: you will prove this in the exercises.`,
    open: String.raw`Is $\mathsf{ZPP} = \mathsf{P}$?`,
  },
  P: {
    name: 'Polynomial time',
    what: String.raw`Problems decidable in time $\bigO(n^c)$ by a deterministic machine.`,
    complete: 'Under logarithmic-space reductions: Boolean circuit evaluation (CVP) and linear programming. These are “inherently sequential” problems.',
    known: String.raw`$\mathsf{NL} \subseteq \mathsf{P}$ via the configuration graph. $\mathsf{P} \subsetneq \mathsf{EXP}$ by the time hierarchy.`,
    open: String.raw`Is $\mathsf{P} = \mathsf{NP}$? Is $\mathsf{P} = \mathsf{PSPACE}$? Is $\mathsf{L} = \mathsf{P}$? None is settled.`,
  },
  NL: {
    name: 'Nondeterministic logarithmic space',
    what: String.raw`Problems decidable by a nondeterministic machine with $\bigO(\log n)$ work cells (the input is read-only).`,
    complete: 'Directed graph reachability (PATH) and 2-SAT, under logarithmic-space reductions.',
    known: String.raw`$\mathsf{NL} \subseteq \mathsf{SPACE}(\log^2 n)$ (Savitch) and $\mathsf{NL} = \mathsf{coNL}$ (Immerman and Szelepcsényi).`,
    open: String.raw`Is $\mathsf{L} = \mathsf{NL}$? This is equivalent to solving directed reachability in deterministic logarithmic space.`,
  },
  L: {
    name: 'Logarithmic space',
    what: String.raw`Problems decidable with a constant number of pointers into the input: $\bigO(\log n)$ bits of working memory.`,
    complete: 'A celebrated example is undirected graph reachability (Reingold, 2005), previously known to be solvable only with randomness.',
    known: String.raw`$\mathsf{L} \subseteq \mathsf{NL}$. $\mathsf{L} \subsetneq \mathsf{PSPACE}$ by the space hierarchy.`,
    open: String.raw`Is $\mathsf{L} = \mathsf{NL}$? Is $\mathsf{L} = \mathsf{P}$?`,
  },
};

// arista [a, b]: a ⊆ b (demostrado)
const EDGES: Array<[Id, Id]> = [
  ['L', 'NL'],
  ['NL', 'P'],
  ['P', 'ZPP'],
  ['ZPP', 'RP'],
  ['ZPP', 'coRP'],
  ['RP', 'NP'],
  ['RP', 'BPP'],
  ['coRP', 'BPP'],
  ['coRP', 'coNP'],
  ['NP', 'S2'],
  ['NP', 'P2'],
  ['coNP', 'P2'],
  ['coNP', 'S2'],
  ['BPP', 'S2'],
  ['BPP', 'P2'],
  ['S2', 'PH'],
  ['P2', 'PH'],
  ['PH', 'PSP'],
  ['PSP', 'PSPACE'],
  ['PSPACE', 'EXP'],
];

const GROUPS: Record<Assume, { members: Id[]; label: string; text: string } | null> = {
  none: null,
  bpp: {
    members: ['P', 'ZPP', 'RP', 'coRP', 'BPP'],
    label: 'P = BPP',
    text: 'Conjetura muy creída: se sigue de que algún problema de $\\mathsf{E} = \\mathsf{TIME}(2^{\\bigO(n)})$ necesite circuitos de tamaño $2^{\\Omega(n)}$. Toda la aleatoriedad con error acotado se podría eliminar con un coste polinómico. NP y coNP no se mueven.',
  },
  npconp: {
    members: ['NP', 'coNP', 'S2', 'P2', 'PH'],
    label: 'NP = coNP = PH',
    text: 'Si los «sí» y los «no» tuvieran certificados cortos a la vez, el segundo cuantificador se absorbería en el primero: $\\Sigma_2^p = \\mathsf{NP}$ y, por inducción, toda la jerarquía cae a su primer nivel.',
  },
  pnp: {
    members: ['P', 'ZPP', 'RP', 'coRP', 'BPP', 'NP', 'coNP', 'S2', 'P2', 'PH'],
    label: 'P = NP = PH',
    text: 'Si $\\mathsf{P} = \\mathsf{NP}$, cada cuantificador se elimina con el algoritmo polinómico: $\\Sigma_2^p = \\mathsf{NP}^{\\mathsf{NP}} = \\mathsf{NP}^{\\mathsf{P}} = \\mathsf{P}$, y así nivel a nivel. BPP cae también, porque está dentro de $\\Sigma_2^p$. Pero EXP sigue separada: $\\mathsf{P} \\neq \\mathsf{EXP}$ está demostrado.',
  },
  ppspace: {
    members: ['P', 'ZPP', 'RP', 'coRP', 'BPP', 'NP', 'coNP', 'S2', 'P2', 'PH', 'PSP', 'PSPACE'],
    label: 'P = PSPACE',
    text: 'Colapsaría todo lo que hay entre P y PSPACE, contar incluido. Y obligaría a que $\\mathsf{L} \\neq \\mathsf{P}$, porque $\\mathsf{L} \\subsetneq \\mathsf{PSPACE}$: alguna de las dos inclusiones de abajo tendría que ser estricta.',
  },
};

const GROUP_TEXT_EN: Record<Exclude<Assume, 'none'>, string> = {
  bpp: String.raw`A widely believed conjecture: it follows if some problem in $\mathsf{E} = \mathsf{TIME}(2^{\bigO(n)})$ requires circuits of size $2^{\Omega(n)}$. All bounded-error randomness could be removed at polynomial cost. NP and coNP do not move.`,
  npconp: String.raw`If both yes and no instances had short certificates, the second quantifier could be absorbed into the first: $\Sigma_2^p = \mathsf{NP}$ and, by induction, the whole hierarchy collapses to its first level.`,
  pnp: String.raw`If $\mathsf{P} = \mathsf{NP}$, each quantifier can be eliminated by the polynomial algorithm: $\Sigma_2^p = \mathsf{NP}^{\mathsf{NP}} = \mathsf{NP}^{\mathsf{P}} = \mathsf{P}$, and so on at every level. BPP also collapses, because it lies in $\Sigma_2^p$. EXP remains separate: $\mathsf{P} \neq \mathsf{EXP}$ is proven.`,
  ppspace: String.raw`Everything between P and PSPACE would collapse, including counting. It would also imply $\mathsf{L} \neq \mathsf{P}$, because $\mathsf{L} \subsetneq \mathsf{PSPACE}$: at least one of the two inclusions below would have to be strict.`,
};

const IDS = Object.keys(NODES) as Id[];
const ROWS = 11;

/** Clases por encima (dir = 'up') o por debajo de `sel`, con las del grupo fusionado tratadas como una sola. */
function closure(sel: Id, dir: 'up' | 'down', members: Id[]): Set<Id> {
  const rep = (id: Id) => (members.includes(id) ? '*' : id);
  const start = rep(sel);
  const seen = new Set<string>();
  const stack = [start];
  while (stack.length) {
    const a = stack.pop()!;
    for (const [lo, hi] of EDGES) {
      const l = rep(lo);
      const h = rep(hi);
      if (l === h) continue;
      const nxt = dir === 'up' && l === a ? h : dir === 'down' && h === a ? l : null;
      if (nxt && nxt !== start && !seen.has(nxt)) {
        seen.add(nxt);
        stack.push(nxt);
      }
    }
  }
  return new Set(IDS.filter((id) => seen.has(rep(id))));
}

/** Nombre en texto plano (lecturas). */
const PLAIN: Partial<Record<Id, string>> = { S2: 'Σ₂ᵖ', P2: 'Π₂ᵖ', PSP: 'P^#P' };
/** Nombre en TeX (cabecera del panel). */
const TEXNAME: Partial<Record<Id, string>> = { S2: '$\\Sigma_2^p$', P2: '$\\Pi_2^p$', PSP: '$\\mathsf{P}^{\\#\\mathsf{P}}$' };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function reducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Interpola posiciones de nodos cuando cambia el objetivo. */
function useMorph(target: Record<Id, [number, number]>, key: string): Record<Id, [number, number]> {
  const [disp, setDisp] = useState(target);
  const ref = useRef(target);
  useEffect(() => {
    const from = ref.current;
    if (reducedMotion()) {
      ref.current = target;
      setDisp(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = ease(Math.min(1, (now - t0) / 700));
      const cur = {} as Record<Id, [number, number]>;
      for (const id of IDS) cur[id] = [from[id][0] + (target[id][0] - from[id][0]) * t, from[id][1] + (target[id][1] - from[id][1]) * t];
      ref.current = cur;
      setDisp(cur);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return disp;
}

export default function ComplexityZooMap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [assume, setAssume] = useState<Assume>('none');
  const [sel, setSel] = useState<Id>('NP');
  const [seps, setSeps] = useState(true);
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const rowH = narrow ? 40 : 44;
  const top = 26;
  const H = top + (ROWS - 1) * rowH + 30;
  const group = GROUPS[assume];
  const inGroup = (id: Id) => !!group && group.members.includes(id);

  const basePos = useMemo(() => {
    const m = narrow ? 30 : 64;
    const out = {} as Record<Id, [number, number]>;
    for (const id of IDS) out[id] = [m + NODES[id].x * (W - 2 * m), top + NODES[id].row * rowH];
    return out;
  }, [W, narrow, rowH]);

  const groupPos = useMemo((): [number, number] | null => {
    if (!group) return null;
    const ys = group.members.map((id) => basePos[id][1]);
    return [W / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  }, [group, basePos, W]);

  const target = useMemo(() => {
    const out = {} as Record<Id, [number, number]>;
    for (const id of IDS) out[id] = inGroup(id) && groupPos ? groupPos : basePos[id];
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePos, groupPos, assume]);

  const pos = useMorph(target, `${assume}|${W}|${narrow}`);
  const settled = IDS.every((id) => Math.abs(pos[id][0] - target[id][0]) < 0.5 && Math.abs(pos[id][1] - target[id][1]) < 0.5);

  // selección: con un supuesto activo, la clase fusionada actúa como un único nodo
  const members = group ? group.members : [];
  const selSet: Id[] = inGroup(sel) ? members : [sel];
  const up = closure(sel, 'up', members);
  const down = closure(sel, 'down', members);

  const pillH = narrow ? 24 : 27;
  const font = narrow ? 12.5 : 14;
  const pillW = (id: Id) => {
    const n = NODES[id];
    const chars = n.label.length + (n.sup ? n.sup.length * 0.62 : 0);
    return r2(Math.max(narrow ? 30 : 36, chars * font * 0.66 + (narrow ? 14 : 20)));
  };

  const colorOf = (id: Id) => (selSet.includes(id) ? VIZ(5) : up.has(id) ? VIZ(1) : down.has(id) ? VIZ(3) : 'var(--ink-3)');

  const edges: ReactElement[] = [];
  EDGES.forEach(([a, b], i) => {
    if (inGroup(a) && inGroup(b)) return;
    const pa = pos[a];
    const pb = pos[b];
    const hiUp = (selSet.includes(a) || up.has(a)) && up.has(b);
    const hiDown = down.has(a) && (down.has(b) || selSet.includes(b));
    const col = hiUp ? VIZ(1) : hiDown ? VIZ(3) : 'var(--ink-3)';
    const op = hiUp || hiDown ? 0.85 : 0.35;
    edges.push(
      <line key={`e${i}`} x1={r2(pa[0])} y1={r2(pa[1] - pillH / 2)} x2={r2(pb[0])} y2={r2(pb[1] + pillH / 2)} stroke={col} strokeWidth={hiUp || hiDown ? 2 : 1.3} strokeOpacity={op} />,
    );
  });

  // separaciones demostradas: arcos laterales
  const sepArcs: ReactElement[] = [];
  if (seps) {
    const arc = (a: Id, b: Id, side: 1 | -1, label: string, t: number, key: string) => {
      const pa = pos[a];
      const pb = pos[b];
      const xa = pa[0] + side * (pillW(a) / 2 + 4);
      const xb = pb[0] + side * (pillW(b) / 2 + 4);
      const xc = side > 0 ? W - (narrow ? 6 : 14) : narrow ? 6 : 14;
      const d = `M ${r2(xa)} ${r2(pa[1])} C ${r2(xc)} ${r2(pa[1])}, ${r2(xc)} ${r2(pb[1])}, ${r2(xb)} ${r2(pb[1])}`;
      // la insignia ≠ va sobre la curva, en el parámetro t (elegido para no tapar ninguna clase)
      const s = 1 - t;
      const bx = r2(xa * s ** 3 + 3 * xc * s * s * t + 3 * xc * s * t * t + xb * t ** 3);
      const by = r2(pa[1] * s ** 3 + 3 * pa[1] * s * s * t + 3 * pb[1] * s * t * t + pb[1] * t ** 3);
      sepArcs.push(
        <g key={key}>
          <path d={d} fill="none" stroke={VIZ(8)} strokeWidth={1.6} strokeDasharray="5 4" strokeOpacity={0.75} />
          <rect x={r2(bx - 11)} y={r2(by - 11)} width={22} height={22} rx={11} fill="var(--viz-surface)" stroke={VIZ(8)} strokeWidth={1.2} />
          <text x={bx} y={by} textAnchor="middle" dominantBaseline="central" style={{ font: `700 13px var(--font-sans)`, fill: VIZ(8) }}>
            ≠
          </text>
          {!narrow && (
            <text x={bx} y={r2(by - 20)} textAnchor="middle" style={{ font: '500 11px var(--font-sans)', fill: 'var(--ink-3)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 5, strokeLinejoin: 'round' }}>
              {label}
            </text>
          )}
        </g>,
      );
    };
    arc('P', 'EXP', 1, en ? 'time hierarchy' : 'jerarquía de tiempo', 0.5, 'pexp');
    arc('NL', 'PSPACE', -1, en ? 'space hierarchy' : 'jerarquía de espacio', 0.3, 'nlpspace');
  }

  const nodeEl = (id: Id) => {
    const p = pos[id];
    const n = NODES[id];
    const w = pillW(id);
    const c = colorOf(id);
    const isSel = selSet.includes(id);
    const hidden = inGroup(id) && settled;
    const tint = isSel ? 30 : up.has(id) || down.has(id) ? 16 : 0;
    return (
      <g
        key={id}
        transform={`translate(${r2(p[0])}, ${r2(p[1])})`}
        opacity={hidden ? 0 : 1}
        style={{ cursor: 'pointer' }}
        role="button"
        tabIndex={hidden ? -1 : 0}
        aria-label={`${en ? 'Class' : 'Clase'} ${n.label}${n.sup ? (en ? ' with ' : ' con ') + n.sup : ''}: ${en ? NODES_EN[id].name : n.name}`}
        aria-pressed={isSel}
        onClick={() => setSel(id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSel(id);
          }
        }}
      >
        <rect
          x={r2(-w / 2)}
          y={r2(-pillH / 2)}
          width={w}
          height={pillH}
          rx={pillH / 2}
          fill={tint ? `color-mix(in srgb, ${c} ${tint}%, var(--viz-surface))` : 'var(--viz-surface)'}
          stroke={c}
          strokeWidth={isSel ? 2.6 : 1.6}
        />
        <text textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${font}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
          {n.label}
          {n.sup && (
            <tspan dy={-5} style={{ fontSize: font * 0.66 }}>
              {n.sup}
            </tspan>
          )}
        </text>
      </g>
    );
  };

  const groupEl = () => {
    if (!group || !groupPos) return null;
    const p = groupPos;
    const label = group.label;
    const w = r2(label.length * font * 0.6 + 26);
    const isSel = inGroup(sel);
    return (
      <g
        transform={`translate(${r2(p[0])}, ${r2(p[1])})`}
        opacity={settled ? 1 : 0}
        style={{ cursor: 'pointer', transition: 'opacity 250ms' }}
        role="button"
        tabIndex={settled ? 0 : -1}
        aria-label={`${en ? 'Merged classes' : 'Clases fusionadas'}: ${label}`}
        onClick={() => setSel(group.members[0])}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSel(group.members[0]);
          }
        }}
      >
        <rect x={r2(-w / 2)} y={r2(-pillH / 2 - 3)} width={w} height={pillH + 6} rx={(pillH + 6) / 2} fill={`color-mix(in srgb, ${VIZ(5)} ${isSel ? 30 : 16}%, var(--viz-surface))`} stroke={VIZ(5)} strokeWidth={2.4} />
        <text textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${font}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
          {label}
        </text>
      </g>
    );
  };

  const info = en ? { ...NODES[sel], ...NODES_EN[sel] } : NODES[sel];
  const distinct = IDS.length - (group ? group.members.length - 1 : 0);
  const nameOf = (id: Id) => PLAIN[id] ?? NODES[id].label;
  const texOf = (id: Id) => TEXNAME[id] ?? NODES[id].label;
  const itemsOf = (s: Set<Id>) => {
    const ids = IDS.filter((id) => s.has(id)).reverse();
    const shown: string[] = [];
    let groupShown = false;
    for (const id of ids) {
      if (group && inGroup(id)) {
        if (!groupShown) shown.push(group.label);
        groupShown = true;
      } else shown.push(texOf(id));
    }
    return shown;
  };
  const upItems = itemsOf(up);
  const downItems = itemsOf(down);
  const listOf = (items: string[]) => (items.length ? items.join(', ') : en ? 'none on the map' : 'ninguna en el mapa');
  const selTitle = inGroup(sel) && group ? group.label : nameOf(sel);
  const selTex = !(inGroup(sel) && group) && TEXNAME[sel] ? TEXNAME[sel]!.slice(1, -1) : null;

  const reset = () => {
    setAssume('none');
    setSel('NP');
    setSeps(true);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Select a class to see what contains it, what it contains, and what remains unknown. Change the assumption to see what collapses.' : 'Pulsa una clase para ver qué la contiene, qué contiene y qué falta por saber. Cambia el supuesto para ver qué colapsa.'}
      controls={
        <>
          <Segmented<Assume>
            label={en ? 'Assumption' : 'Supuesto'}
            value={assume}
            onChange={setAssume}
            options={[
              { value: 'none', label: en ? 'Only proven results' : 'Solo lo demostrado' },
              { value: 'bpp', label: 'BPP = P' },
              { value: 'npconp', label: 'NP = coNP' },
              { value: 'pnp', label: 'P = NP' },
              { value: 'ppspace', label: 'P = PSPACE' },
            ]}
          />
          <Toggle label={en ? 'Proven separations' : 'Separaciones demostradas'} checked={seps} onChange={setSeps} color={VIZ(8)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Selected class' : 'Clase seleccionada'} value={selTex ?? selTitle} tex={!!selTex} color={VIZ(5)} emphasis />
          <Readout label={en ? 'Classes containing it' : 'Clases que la contienen'} value={String(upItems.length)} color={VIZ(1)} />
          <Readout label={en ? 'Classes it contains' : 'Clases que contiene'} value={String(downItems.length)} color={VIZ(3)} />
          <Readout label={en ? 'Distinct classes on the map' : 'Clases distintas en el mapa'} value={`${distinct} ${en ? 'of' : 'de'} ${IDS.length}`} />
          {group && (
            <Callout tone="warn">
              <RichText text={en && assume !== 'none' ? GROUP_TEXT_EN[assume] : group.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? 'Diagram of complexity-class inclusions, from smallest at the bottom to largest at the top' : 'Diagrama de inclusiones entre clases de complejidad, de las más pequeñas (abajo) a las más grandes (arriba)'} style={{ display: 'block', maxWidth: '100%' }}>
          {sepArcs}
          {edges}
          {IDS.map(nodeEl)}
          {groupEl()}
        </svg>
        <Legend
          items={[
            { label: en ? 'selected class' : 'clase seleccionada', color: VIZ(5), kind: 'dot' },
            { label: en ? 'contain it' : 'la contienen', color: VIZ(1), kind: 'line' },
            { label: en ? 'contained in it' : 'contenidas en ella', color: VIZ(3), kind: 'line' },
            { label: en ? 'proven strict inclusion' : 'inclusión estricta demostrada', color: VIZ(8), kind: 'dash' },
          ]}
        />
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.6rem 0.75rem',
            border: '1px solid var(--line)',
            borderRadius: 8,
            font: '0.86rem/1.45 var(--font-sans)',
            color: 'var(--ink-2)',
            minHeight: '11.5em',
          }}
          aria-live="polite"
        >
          <div style={{ font: '650 0.92rem var(--font-sans)', color: 'var(--ink)', marginBottom: '0.25rem' }}>
            <RichText text={`${TEXNAME[sel] ?? info.label}: ${info.name}`} />
          </div>
          <div>
            <RichText text={info.what} />
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <span style={{ fontWeight: 650, color: VIZ(1) }}>{en ? 'Contained in: ' : 'La contienen: '}</span>
            <RichText text={listOf(upItems)} />
            <span style={{ fontWeight: 650, color: VIZ(3) }}>{en ? ' · Contains: ' : ' · Contiene a: '}</span>
            <RichText text={listOf(downItems)} />
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <span style={{ fontWeight: 650, color: 'var(--ink)' }}>{en ? 'Representative problem. ' : 'Problema representativo. '}</span>
            <RichText text={info.complete} />
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <span style={{ fontWeight: 650, color: 'var(--ink)' }}>{en ? 'Proven. ' : 'Demostrado. '}</span>
            <RichText text={info.known} />
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <span style={{ fontWeight: 650, color: 'var(--ink)' }}>{en ? 'Open. ' : 'Abierto. '}</span>
            <RichText text={info.open} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
