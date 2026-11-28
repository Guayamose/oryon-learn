// Localize the explanations emitted by the range-query algorithms without modifying their state.
export function englishRangeMessage(text: string): string {
  const replacements: [RegExp, string][] = [
    [/^Suma prefija hasta (.+): se empieza en (.+) con acumulador 0\.$/, 'Prefix sum through $1: start at $2 with accumulator 0.'],
    [/^(.+) cubre (.+) y suma (.+)\. Se quita el bit más bajo: (.+), fin\.$/, '$1 covers $2 and adds $3. Clear the lowest bit: $4, done.'],
    [/^(.+) cubre (.+) y suma (.+)\. Se quita el bit más bajo: (.+)\.$/, '$1 covers $2 and adds $3. Clear the lowest bit: $4.'],
    [/^Sumar (.+) en la posición (.+): hay que corregir todos los (.+) cuyo bloque contiene (.+)\.$/, 'Add $1 at position $2: update every $3 whose block contains $4.'],
    [/^(.+) cubre (.+), que contiene (.+): pasa a (.+)\. Se suma el bit más bajo: (.+), fin\.$/, '$1 covers $2, which contains $3: it becomes $4. Add the lowest bit: $5, done.'],
    [/^(.+) cubre (.+), que contiene (.+): pasa a (.+)\. Se suma el bit más bajo: (.+)\.$/, '$1 covers $2, which contains $3: it becomes $4. Add the lowest bit: $5.'],
    [/^Buscar el menor índice con suma prefija (.+): se baja por potencias de dos desde (.+), con posición 0 y resto (.+)\.$/, 'Find the smallest index with prefix sum $1: descend by powers of two from $2, with position 0 and remainder $3.'],
    [/^(.+): el k-ésimo está más a la derecha\. Avanza a (.+) y el resto baja a (.+)\.$/, '$1: the kth element is farther right. Advance to $2 and reduce the remainder to $3.'],
    [/^(.+): el k-ésimo está dentro de (.+)\. No se avanza; se prueba un bloque la mitad de largo\.$/, '$1: the kth element lies in $2. Do not advance; try a block half as long.'],
    [/^El total es menor que (.+): no existe\.$/, 'The total is less than $1: no such element exists.'],
    [/^Respuesta: índice (.+)\. Es la búsqueda binaria de la lección 2 hecha con los bloques del árbol: (.+) accesos\.$/, 'Answer: index $1. This is the binary search from lesson 2 using tree blocks: $2 accesses.'],
    [/^Operación: sumar (.+) en (.+)\. Se baja desde la raíz\.$/, 'Operation: add $1 in $2. Descend from the root.'],
    [/^Operación: asignar (.+) en (.+)\. Se baja desde la raíz\.$/, 'Operation: assign $1 in $2. Descend from the root.'],
    [/^Operación: mínimo en (.+)\. Se baja desde la raíz\.$/, 'Operation: minimum in $1. Descend from the root.'],
    [/^Nodo (.+) cubierto solo en parte: antes de bajar, su etiqueta (.+) se empuja a los dos hijos \(se compone con lo que ya tenían\)\.$/, 'Node $1 is only partly covered: before descending, push its tag $2 to both children (compose it with their existing tags).'],
    [/^Nodo (.+): disjunto de (.+), se descarta\.$/, 'Node $1: disjoint from $2, so discard it.'],
    [/^Nodo (.+): cubierto entero\. Se actualiza su mínimo a (.+) y se apunta la etiqueta (.+) para sus descendientes, sin visitarlos\.$/, 'Node $1: fully covered. Update its minimum to $2 and record tag $3 for its descendants without visiting them.'],
    [/^Nodo (.+): cubierto entero\. Se actualiza su mínimo a (.+)\.$/, 'Node $1: fully covered. Update its minimum to $2.'],
    [/^Nodo (.+): cubierto entero\. Su mínimo, (.+), ya es correcto: se usa sin bajar\.$/, 'Node $1: fully covered. Its minimum, $2, is already correct: use it without descending.'],
    [/^Nodo (.+): se recalcula con los hijos, (.+)\.$/, 'Node $1: recompute from the children, $2.'],
    [/^Resultado: mínimo en (.+) = (.+)\. Nodos visitados: (.+)\.$/, 'Result: minimum in $1 = $2. Nodes visited: $3.'],
    [/^Hecho: (.+) nodos visitados de 31\.$/, 'Done: $1 of 31 nodes visited.'],
  ];
  const rule = replacements.find(([pattern]) => pattern.test(text));
  return rule ? text.replace(rule[0], rule[1]) : text;
}
