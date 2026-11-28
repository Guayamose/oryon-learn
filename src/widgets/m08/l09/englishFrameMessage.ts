// Translate presentation text produced by the shared tree algorithms without changing their frames.
export function englishFrameMessage(text: string): string {
  const rules: [RegExp, string][] = [
    [/^El árbol estaba vacío: (.+) \(prioridad (.+)\) es la raíz\.$/, 'The tree was empty: $1 (priority $2) is the root.'],
    [/^Se inserta (.+) como hoja, siguiendo el orden de las claves \((.+) comparaciones\)\. Su prioridad es (.+)\.$/, 'Insert $1 as a leaf, following key order ($2 comparisons). Its priority is $3.'],
    [/^(.+) tiene la menor prioridad de todas: ha subido hasta la raíz con (.+)\.$/, '$1 has the lowest priority: it rose to the root with $2.'],
    [/^Prioridad (.+) ≥ (.+) \(la del padre (.+)\): el orden de montículo se cumple y la inserción termina con (.+)\.$/, 'Priority $1 ≥ $2 (parent $3): heap order holds and insertion ends with $4.'],
    [/^Prioridad (.+) < (.+) \(la del padre (.+)\): rotación a la derecha\. (.+) sube un nivel y (.+) baja\.$/, 'Priority $1 < $2 (parent $3): rotate right. $4 rises one level and $5 moves down.'],
    [/^Prioridad (.+) < (.+) \(la del padre (.+)\): rotación a la izquierda\. (.+) sube un nivel y (.+) baja\.$/, 'Priority $1 < $2 (parent $3): rotate left. $4 rises one level and $5 moves down.'],
    [/^Borrar (.+): lo bajamos rotando con su hijo de menor prioridad hasta que sea una hoja\.$/, 'Delete $1: rotate it down with its lower-priority child until it is a leaf.'],
    [/^Sube (.+) \(prioridad (.+), la menor de los hijos\) y (.+) baja un nivel\.$/, '$1 rises (priority $2, the lower of the children), and $3 moves down one level.'],
    [/^(.+) ya es una hoja: se quita\. Total: (.+)\.$/, '$1 is now a leaf: remove it. Total: $2.'],
    [/^Acceso a (.+), a profundidad (.+): se recorren (.+) nodos\.$/, 'Access $1 at depth $2: $3 nodes are visited.'],
    [/^Rotación simple de (.+) con su padre (.+)\.$/, 'Single rotation of $1 with its parent $2.'],
    [/^zig: (.+) es hijo de la raíz (.+); una rotación lo convierte en raíz\.$/, 'zig: $1 is a child of root $2; one rotation makes it the root.'],
    [/^zig-zig \(1\/2\): (.+), su padre (.+) y su abuelo (.+) están en línea\. Primero se rota el PADRE (.+) con el abuelo\.$/, 'zig-zig (1/2): $1, parent $2 and grandparent $3 are in line. First rotate PARENT $4 with the grandparent.'],
    [/^zig-zig \(2\/2\): después se rota (.+) con (.+)\. El abuelo (.+) queda dos niveles por debajo\.$/, 'zig-zig (2/2): then rotate $1 with $2. Grandparent $3 ends two levels below.'],
    [/^zig-zag \(1\/2\): (.+) está en zigzag con (.+) y (.+)\. Se rota (.+) con su padre (.+)\.$/, 'zig-zag (1/2): $1 forms a zigzag with $2 and $3. Rotate $4 with its parent $5.'],
    [/^zig-zag \(2\/2\): y otra vez (.+), ahora con (.+)\. (.+) y (.+) quedan como sus dos hijos\.$/, 'zig-zag (2/2): rotate $1 again, now with $2. $3 and $4 become its two children.'],
  ];
  const rule = rules.find(([pattern]) => pattern.test(text));
  return rule ? text.replace(rule[0], rule[1]).replace(/\brotaciones\b/g, 'rotations').replace(/\brotación\b/g, 'rotation') : text;
}
