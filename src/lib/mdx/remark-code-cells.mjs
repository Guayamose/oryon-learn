// Plugin remark: convierte los bloques ```python run ...``` en celdas ejecutables <CodeCell>.
//
// Sintaxis de la meta (después del lenguaje):
//   ```python run                      celda Pyodide (navegador)
//   ```python run runtime=local        celda que requiere el laboratorio local (PyTorch, GPU)
//   ```python run id=svd-basico title="SVD con NumPy"
//   ```python run hidden               código de preparación: se ejecuta pero no se muestra
//   ```python run autorun              se ejecuta sola al abrir la lección (solo pyodide)
//   ```python run norun-test           excluida de los tests automáticos (por ejemplo, entrenamientos largos)
//
// Las celdas de una misma lección comparten sesión de Python, como un notebook.

const FLAG_KEYS = new Set(['hidden', 'autorun', 'readonly', 'norun-test']);

export function parseMeta(meta) {
  const out = {};
  if (!meta) return out;
  const re = /([a-zA-Z][\w-]*)(?:=("([^"]*)"|'([^']*)'|(\S+)))?/g;
  let m;
  while ((m = re.exec(meta))) {
    const key = m[1];
    const value = m[3] ?? m[4] ?? m[5];
    out[key] = value === undefined ? true : value;
  }
  return out;
}

function attr(name, value) {
  return { type: 'mdxJsxAttribute', name, value };
}

export function remarkCodeCells() {
  return (tree, file) => {
    let index = 0;
    const walk = (node) => {
      if (!node.children) return;
      node.children = node.children.map((child) => {
        if (child.type === 'code' && child.lang === 'python' && /(^|\s)run(\s|$)/.test(child.meta ?? '')) {
          index += 1;
          const meta = parseMeta(child.meta);
          const attributes = [
            attr('code', child.value),
            attr('cellIndex', String(index)),
            attr('runtime', meta.runtime === 'local' ? 'local' : 'pyodide'),
          ];
          if (typeof meta.id === 'string') attributes.push(attr('id', meta.id));
          if (typeof meta.title === 'string') attributes.push(attr('title', meta.title));
          for (const flag of FLAG_KEYS) if (meta[flag]) attributes.push(attr(flag === 'norun-test' ? 'noTest' : flag, 'true'));
          return { type: 'mdxJsxFlowElement', name: 'CodeCell', attributes, children: [] };
        }
        walk(child);
        return child;
      });
    };
    walk(tree);
  };
}
