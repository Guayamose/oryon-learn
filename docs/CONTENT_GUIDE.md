# Guía de contenido: cómo se escribe una lección de Atlas

Lee también: [CURRICULUM_GUIDE.md](CURRICULUM_GUIDE.md) (quién es el lector y qué se espera), [NOTATION.md](NOTATION.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) y [WIDGET_KIT.md](WIDGET_KIT.md). La guía viva de componentes está en `/guia/componentes/` (fuente: `src/content/guide/componentes.mdx`) y la del kit en `/guia/kit/`.

## 1. Dónde va cada cosa

| Qué | Ruta |
|---|---|
| Diseño de la lección (temario, objetivos, conceptos, interactivos previstos...) | `src/content/modules/<mNN>-<slug>.json` (no se toca al escribir, salvo errores evidentes) |
| Texto de la lección | `src/content/lessons/<mNN>/l<NN>-<slug>.mdx` |
| Interactivos de la lección | `src/widgets/<mNN>/<lNN>/<NombreEnPascal>.tsx` (una carpeta por lección: varias lecciones se escriben en paralelo) |
| Utilidades de los widgets de la lección | `src/widgets/<mNN>/<lNN>/lib.ts` |
| Datos pequeños (< 1 MB) | `public/data/<mNN>/...` |

Frontmatter obligatorio de la lección:

```mdx
---
lesson: m02-l09
status: revision
---
```

`status`: `borrador` (incompleta), `revision` (completa, pendiente de revisión), `completa` (revisada y aprobada). El título, resumen, objetivos, prerrequisitos, conceptos, conexiones y fuentes **los pone la página automáticamente** desde el JSON del módulo: no los repitas en el MDX. El MDX empieza directamente por el primer `##`.

## 2. Arco de la lección

Sigue la anatomía de la guía curricular. Una estructura típica de secciones `##` (adáptala al tema, no la copies mecánicamente):

1. Motivación (el problema, por qué importa para construir algo real).
2. Intuición (con el primer interactivo lo antes posible).
3. Definiciones y resultados formales.
4. Demostraciones o derivaciones.
5. Más interactivos donde el lector descubre las propiedades.
6. Implementación desde cero (celdas Python).
7. La versión profesional con librerías y su correspondencia con lo anterior.
8. Errores típicos.
9. Ejercicios.
10. Resumen: las 3 a 6 ideas que deben quedar (con `<KeyIdea>` para la principal).

Extensión orientativa: 3000 a 6000 palabras de texto, más interactivos, código y ejercicios. Profundidad de especialista: nada de relleno ni de vaguedades; cada párrafo enseña algo.

## 3. Estilo

- Español claro y preciso, tuteando al lector. Terminología técnica con el término inglés entre paréntesis la primera vez: "descenso por gradiente (gradient descent)".
- **Prohibido el guion largo y el semilargo (— –).** Usa comas, dos puntos, paréntesis o punto.
- Frases cortas. Párrafos de 2 a 5 frases. Una idea por párrafo.
- Rigor: definiciones exactas, hipótesis de los teoremas explícitas, nada de "es fácil ver que" sin mostrarlo.
- Intuición antes que formalismo, pero siempre llega el formalismo.
- Ejemplos concretos con números antes de la generalización.
- Conecta con los objetivos del lector (GPT, AlphaZero, quant, robots, investigación) cuando sea natural, no a la fuerza.
- No inventes datos, cifras, historias ni citas. Las afirmaciones históricas o empíricas deben ser correctas; si no estás seguro, no las hagas.

## 4. Matemáticas

- `$...$` en línea y `$$...$$` en bloque (bloque en líneas propias).
- Usa siempre las macros de [NOTATION.md](NOTATION.md): `\vb{x}`, `\mat{A}`, `\T`, `\R`, `\norm{}`, `\E`, `\Pr`, `\grad`, `\argmin`...
- Ecuaciones alineadas: `\begin{aligned} ... \end{aligned}` dentro de `$$`.

### Regla crítica: edita el LaTeX solo con las herramientas de edición

Nunca escribas ni modifiques MDX o widgets con LaTeX mediante `sed`, heredocs de la shell o `echo`: la shell puede convertir `\\` en `\` y romper fórmulas sin avisar. Usa siempre las herramientas de edición y escritura de ficheros.

### Regla crítica: barras invertidas dentro de `{...}`

Dentro de expresiones JavaScript en atributos MDX (`options={[...]}`, `steps={[...]}`), las cadenas normales pierden las barras invertidas. **Toda cadena con LaTeX dentro de `{...}` se escribe con `String.raw`**:

```mdx
<Quiz id="q1" question="¿Cuál es $\det \mat{A}$?" options={[String.raw`$\lambda_1 \lambda_2$`, String.raw`$\tr \mat{A}$`]} answer={0} />
```

- Atributos con comillas normales (`question="... $\mat{A}$ ..."`) **sí** conservan las barras: úsalos para textos simples.
- Dentro de `{...}`: `String.raw` siempre que haya `\`. El comprobador de lecciones rechaza cadenas con `\` sin `String.raw` en expresiones.
- En los widgets (TSX normal) se aplican las reglas normales de JavaScript: `'\\mat{A}'` o `String.raw`.

## 5. Componentes disponibles en MDX (sin importar)

### Bloques de texto

```mdx
<Definition title="Espacio vectorial">...</Definition>          numerada automáticamente
<Theorem title="Teorema espectral">...</Theorem>                 label="Lema" | "Proposición" | "Corolario"
<Proof>...</Proof>                                                collapsed para empezar plegada
<Intuition>...</Intuition>
<Warning>...</Warning>                                            errores típicos y trampas
<Example title="...">...</Example>
<Connection>...</Connection>                                      vínculo con otro módulo
<Note>...</Note>
<KeyIdea>La frase que hay que llevarse.</KeyIdea>
<MarginNote label="Historia">Nota breve al margen.</MarginNote>   máx. 3 o 4 frases
```

### Conceptos y referencias

- `<Concept id="m02.svd">valores singulares</Concept>`: **obligatorio** marcar cada concepto de la lección (los de `concepts` en el JSON) exactamente una vez, en el lugar donde se define. Crea el ancla a la que enlazan el buscador, el grafo y otras lecciones.
- `<Ref to="m03.chain-rule">regla de la cadena</Ref>`: enlace a un concepto (o a una lección con `to="m03-l05"`). Úsalo cada vez que menciones un prerrequisito de otra lección. Un id inexistente aparece en rojo y lo detecta el comprobador.

### Figuras e interactivos

```mdx
import SvdCircle from '@/widgets/m02/l15/SvdCircle';

<Figure title="La SVD como rotación, estiramiento y rotación" interactive caption="Arrastra... Observa que...">
  <SvdCircle client:visible />
</Figure>
```

- `size`: `wide` (por defecto, texto + margen), `text`, `full`.
- `title` y `caption` admiten `$...$`. El pie dice qué hacer y qué observar.
- Los imports van justo después del frontmatter.
- Cada interactivo del diseño de la lección se implementa (puedes fusionar o mejorar ideas si el resultado enseña más; nunca recortar por comodidad).

### Celdas de código ejecutables

````mdx
```python run title="SVD desde cero"
import numpy as np
...
```
````

- `run`: celda ejecutable (Pyodide, en el navegador). Paquetes: numpy, scipy, pandas, scikit-learn, matplotlib, sympy, networkx, statsmodels.
- `run runtime=local`: necesita el laboratorio local (PyTorch con CUDA, gymnasium, mujoco, transformers...). Úsalo solo cuando haga falta.
- `run hidden`: preparación que se ejecuta pero no se muestra.
- `run autorun`: se ejecuta al abrir (solo para celdas rápidas que generan una figura clave).
- `run norun-test`: excluida de los tests automáticos (entrenamientos largos; justifícalo en el texto).
- Las celdas de una lección comparten sesión, como un notebook, en orden. Cada celda debe funcionar si se ejecutan todas en orden desde cero.
- Aleatoriedad con semilla (`rng = np.random.default_rng(0)`).
- En Pyodide, cada celda debe tardar menos de ~5 s. Nada de descargas de red.
- `plt.show()` muestra las figuras (estilo de Atlas aplicado automáticamente). Última expresión de la celda: se muestra como en Jupyter.
- Bloques ```` ```python ```` sin `run` son código estático (para fragmentos que no se ejecutan).

### Ejercicios

Todos llevan `id` único en la lección (kebab-case) y opcionalmente `title` y `difficulty={1|2|3}`. Se numeran solos.

```mdx
<Quiz id="rango-1" question="..." options={["...", "..."]} answer={1}
  explanation="Por qué la correcta lo es." optionNotes={["Por qué A no.", "Por qué B sí."]} hints={["Pista"]} />
```
`answer` puede ser un array de índices si hay varias correctas. `optionNotes` es muy recomendable: el feedback específico por opción es lo que enseña.

```mdx
<NumericExercise id="norma-1" question="Calcula ..." answer={5} rtol={1e-3}
  hints={["..."]} solution="Desarrollo completo con $...$." commonMistakes={{ "7": "Has sumado en vez de ..." }} />
```
El usuario puede escribir expresiones (`3/4`, `sqrt(2)`, `2pi`). Verifica numéricamente la respuesta (calcúlala con Python) antes de escribirla.

```mdx
<CodeExercise id="svd-rank-k" prompt="Implementa `rank_k(A, k)` que ..." starter={`def rank_k(A, k):
    # tu código
    ...`} tests={`import numpy as np
def test_forma():
    "Devuelve una matriz de la misma forma"
    ...
`} solution={`def rank_k(A, k):
    ...`} hints={["..."]} />
```
- `tests`: funciones `test_*` con `assert`; el docstring es el nombre visible del test (en español). Mensajes de `assert` útiles (`assert x == y, f"esperaba {y}, obtuve {x}"`).
- La solución **debe pasar** todos los tests y el código inicial **no** debe pasarlos. El comprobador lo verifica.
- `runtime="local"` si necesita PyTorch.
- Dentro de las plantillas `` `...` `` no uses `${` ni comillas invertidas. Si el código Python contiene una barra invertida (por ejemplo `"\n"` en un print), escribe la plantilla con `String.raw` delante: `` tests={String.raw`...`} ``.

```mdx
<ProofExercise id="sv-eig" statement="..." setup="Sea ..." steps={[
  { prompt: "¿Qué hacemos primero?", options: [String.raw`...`, String.raw`...`], answer: 0, optionNotes: ["...", "..."] },
  ...
]} conclusion="Por tanto ..." />
```
Demostración guiada: en cada paso, una opción correcta y 2 o 3 distractores plausibles (errores reales que comete la gente), con nota explicativa en cada opción.

```mdx
<Derivation steps={[
  { tex: String.raw`\norm{\vb{x}}^2 = \vb{x}\T\vb{x}`, note: "Definición." },
  { tex: String.raw`= \sum_i x_i^2`, note: "Producto componente a componente." }
]} />
```
Derivación que se revela paso a paso: para derivaciones largas donde conviene que el lector prediga el siguiente paso.

## 6. Interactivos: listón de calidad

Lee [WIDGET_KIT.md](WIDGET_KIT.md) y los ejemplos de `src/widgets/demo/`. Además:

- Cada interactivo responde a una pregunta concreta ("¿por qué el determinante es un área?") y el pie de figura la plantea.
- El estado inicial ya enseña algo. Todo lo manipulable tiene lectura en vivo de las cantidades relevantes.
- Hace visible lo invisible: invariantes, cantidades conservadas, el error, la comparación con la teoría.
- Calidad visual de publicación: proporciones cuidadas, sin solapes, etiquetas legibles, colores con significado y coherentes con el texto.
- Pruébalo en claro, oscuro y a 390px de ancho (el comprobador hace las capturas; míralas).

## 7. Fuentes

Las fuentes de la lección salen del JSON del módulo. En el texto, si citas un resultado o paper concreto, enlázalo con su URL verificada (`[Vaswani et al., 2017](https://arxiv.org/abs/1706.03762)`). Nunca inventes una referencia ni una URL.

## 8. Comprobación obligatoria antes de dar una lección por terminada

```
node scripts/qa/check-lesson.mjs m02-l09
```

Hace, y debe pasar sin errores:

1. Validación del MDX: frontmatter, `<Concept>` de todos los conceptos del diseño, `String.raw`, ids de ejercicios únicos, ausencia de guiones largos, imports de widgets existentes.
2. Ejecución de todas las celdas en orden en su propio runtime: las de navegador en **Pyodide real** (sin BLAS, un solo hilo, reloj de baja resolución: lo que funcione o tarde en el portátil puede comportarse distinto aquí) y las `runtime=local` en el Python del laboratorio con `--local`. Las afirmaciones de rendimiento del texto deben ser ciertas en el runtime de la celda que las demuestra.
3. Ejercicios de código: la solución pasa los tests y el código inicial no.
4. Compilación y capturas de la página (claro, oscuro, móvil) con detección de errores de consola, fórmulas KaTeX con error y referencias rotas. Las capturas quedan en `.reports/shots/`: **ábrelas y revísalas**; los interactivos 3D se revisan con `node scripts/qa/shot.mjs <ruta> --selector "<selector>"` porque la captura de página completa no dibuja WebGL.

El servidor de desarrollo debe estar en marcha (`npm run dev`, puerto 4321) para el paso 4.
