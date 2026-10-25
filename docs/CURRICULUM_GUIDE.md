# Guía de diseño curricular

Este documento es la especificación que siguen todos los diseñadores de módulos. Léelo entero junto con [mapa-original.md](mapa-original.md) antes de diseñar nada.

## 1. Para quién es

- **Un único usuario**, técnico (CTO de una startup de seguridad de aplicaciones), programa con soltura en Python.
- **Matemáticas**: base universitaria sólida. Quiere repasar y asegurar los fundamentos, no empezar de cero. Los módulos de fundamentos incluyen lecciones de nivel `repaso` rápidas y densas, y después suben a nivel especialista.
- **Bilingüe** español/inglés. El contenido va en español; la terminología técnica se da también en inglés (por ejemplo "descenso por gradiente (gradient descent)") y los papers se citan en su idioma original.
- **Objetivo**: ser especialista en todas las áreas del mapa y poder **aplicar** con fluidez: investigar, hacer trabajo quant, ingeniería de LLMs, construir AlphaZero, su propio GPT, robots que aprenden por imitación, y abordar por sí mismo arquitecturas e ideas nuevas. El listón no es "conocer" sino "poder construirlo, depurarlo y extenderlo".
- **Hardware local**: GPU NVIDIA RTX 4060 Laptop (8 GB VRAM), i9-14900HX (24 núcleos), 32 GB RAM. Sin servicios de pago: todo lo que se ejecute debe correr en el navegador o en esta máquina.

## 2. Qué ofrece la plataforma (lo que puedes pedir en una lección)

- Texto largo en MDX con fórmulas KaTeX, notas al margen estilo Distill, cajas de definición, teorema, demostración, intuición, advertencia y conexión.
- **Visualizaciones interactivas a medida** (React + SVG/Canvas/D3/three.js): arrastrar vectores, deslizar parámetros, animar algoritmos paso a paso, simular. Son el corazón de la plataforma (estilo Brilliant y Distill.pub, calidad absurdamente alta). Cada interactivo debe enseñar algo que el texto solo no consigue.
- **Celdas de Python ejecutables** con dos runtimes:
  - `pyodide`: en el navegador. Paquetes: numpy, scipy, pandas, scikit-learn, matplotlib, sympy, networkx, statsmodels. Sin PyTorch ni GPU. Ideal para implementar desde cero con NumPy.
  - `local`: kernel Jupyter en la máquina del usuario con PyTorch CUDA, gymnasium, mujoco, transformers, etc. Para entrenar redes de verdad en la GPU (8 GB VRAM: modelos pequeños y medianos).
- **Ejercicios**: `quiz` (opción múltiple con explicación), `numeric` (respuesta numérica con tolerancia), `code` (implementar una función; tests ocultos la verifican), `proof` (demostración guiada paso a paso: el usuario elige o escribe el siguiente paso y recibe pistas graduadas).
- **Diagnóstico por módulo**: test inicial que permite saltar lecciones dominadas.

## 3. Anatomía de una lección

Cada lección sigue este arco (adaptable cuando no aplique, pero la omisión debe estar justificada):

1. **Motivación**: el problema concreto que resuelve y por qué importa para los objetivos del usuario.
2. **Intuición**: idea geométrica o visual antes de la fórmula, normalmente con un interactivo.
3. **Formalización**: definiciones y enunciados precisos con la notación de la plataforma.
4. **Demostración o derivación**: completa cuando es instructiva; esbozada y con referencia cuando es larga.
5. **Visualización interactiva**: el usuario manipula y descubre.
6. **Implementación desde cero**: NumPy o Python puro, entendiendo cada línea.
7. **Uso con librerías**: la versión profesional (scikit-learn, SciPy, PyTorch...) y cómo se corresponde con la implementación propia.
8. **Ejercicios**: mezcla de tipos, de comprobación a reto.
9. **Errores típicos (pitfalls)**: fallos conceptuales y numéricos frecuentes.
10. **Conexiones**: con otros módulos del mapa (hacia atrás y hacia delante).
11. **Lecturas**: fuentes canónicas para profundizar.

## 4. Bloques, módulos y slugs (fijos, no los cambies)

| Bloque | id | Módulos |
|---|---|---|
| 0 · Herramientas | `b0` | m00 |
| I · Fundamentos matemáticos y computacionales | `b1` | m01 a m09 |
| II · IA y Machine Learning clásico | `b2` | m10 a m14 |
| III · Redes neuronales y Deep Learning | `b3` | m15 a m19 |
| IV · Modelos modernos y sistemas avanzados | `b4` | m20 a m25 |
| V · Matemáticas avanzadas, cuant y causalidad | `b5` | m26 a m29 |
| VI · Fiabilidad, interpretación y seguridad | `b6` | m30 |
| VII · Investigación científica | `b7` | m31 |
| P · Proyectos integradores | `bp` | p01 a pNN |

| id | slug | título |
|---|---|---|
| m00 | herramientas | Herramientas del especialista |
| m01 | matematicas-discretas | Matemáticas discretas y lógica |
| m02 | algebra-lineal | Álgebra lineal |
| m03 | calculo | Cálculo y análisis matemático |
| m04 | probabilidad | Probabilidad |
| m05 | estadistica | Estadística e inferencia |
| m06 | optimizacion | Optimización matemática |
| m07 | teoria-informacion | Teoría de la información |
| m08 | algoritmos | Algoritmos y complejidad computacional |
| m09 | metodos-numericos | Métodos numéricos y computación científica |
| m10 | ia-clasica | Inteligencia artificial clásica y simbólica |
| m11 | ml-supervisado | Machine Learning supervisado |
| m12 | ml-no-supervisado | Machine Learning no supervisado y representación |
| m13 | teoria-aprendizaje | Teoría del aprendizaje estadístico |
| m14 | modelos-probabilisticos | Modelos probabilísticos y aprendizaje bayesiano |
| m15 | redes-neuronales | Redes neuronales y fundamentos de Deep Learning |
| m16 | vision | Computer Vision y redes convolucionales |
| m17 | secuencias | Redes recurrentes, secuencias y NLP clásico |
| m18 | transformers | Transformers |
| m19 | generativos | Modelos generativos |
| m20 | llms | Foundation Models y Large Language Models |
| m21 | escala | Entrenamiento distribuido e inferencia |
| m22 | refuerzo | Reinforcement Learning y teoría de decisiones |
| m23 | agentes | Razonamiento, agentes y sistemas con herramientas |
| m24 | multimodal-robotica | IA multimodal y robótica |
| m25 | grafos | Graph ML y aprendizaje geométrico |
| m26 | series-temporales | Series temporales y procesos estocásticos |
| m27 | causalidad | Econometría e inferencia causal |
| m28 | finanzas-cuantitativas | Finanzas cuantitativas y modelización de mercados |
| m29 | simulacion | Simulación científica y modelización matemática |
| m30 | fiabilidad | Interpretabilidad, robustez, privacidad y seguridad |
| m31 | investigacion | Metodología de investigación y nuevos algoritmos |

## 5. Formato del fichero de módulo

Un fichero JSON por módulo en `src/content/modules/<id>-<slug>.json` (por ejemplo `src/content/modules/m02-algebra-lineal.json`). UTF-8, indentado con 2 espacios. Estructura exacta:

```json
{
  "id": "m02",
  "number": 2,
  "slug": "algebra-lineal",
  "block": "b1",
  "title": "Álgebra lineal",
  "titleEn": "Linear Algebra",
  "centralQuestion": "¿Cómo representamos y transformamos matemáticamente información de alta dimensión?",
  "summary": "2 a 4 frases: qué cubre y con qué enfoque.",
  "whyItMatters": "2 a 4 frases: para qué le sirve al usuario (GPT, AlphaZero, quant, investigación...).",
  "moduleRequires": ["m01"],
  "estimatedHours": 45,
  "diagnostic": [
    { "skill": "Calcular el rango de una matriz y razonar sobre el espacio nulo", "lesson": "m02-l04" }
  ],
  "concepts": [
    {
      "id": "m02.svd",
      "name": "Descomposición en valores singulares (SVD)",
      "nameEn": "Singular value decomposition",
      "lesson": "m02-l09",
      "description": "Una frase precisa."
    }
  ],
  "lessons": [
    {
      "id": "m02-l09",
      "order": 9,
      "slug": "svd",
      "title": "La descomposición en valores singulares",
      "titleEn": "The singular value decomposition",
      "level": "core",
      "estimatedMinutes": 90,
      "summary": "2 a 4 frases.",
      "objectives": ["Verbo observable + qué. 3 a 6 objetivos."],
      "concepts": ["m02.svd", "m02.low-rank-approximation"],
      "requires": ["m02.eigendecomposition", "m02.orthogonal-matrix"],
      "requiresExternal": [
        { "module": "m03", "text": "Gradiente de una función escalar de varias variables" }
      ],
      "outline": [
        "Título de sección: qué se explica en ella (una línea)"
      ],
      "interactives": [
        {
          "id": "svd-circle-to-ellipse",
          "title": "La SVD como rotación, estiramiento y rotación",
          "kind": "2d",
          "description": "Qué manipula el usuario y qué descubre al hacerlo."
        }
      ],
      "codeLabs": [
        {
          "title": "Compresión de imágenes con SVD truncada",
          "runtime": "pyodide",
          "fromScratch": true,
          "description": "Qué se implementa y qué se observa."
        }
      ],
      "exercises": [
        { "type": "proof", "description": "Demostrar que los valores singulares de A son las raíces de los autovalores de AᵀA." },
        { "type": "code", "description": "Implementar la aproximación de rango k y verificar el teorema de Eckart-Young numéricamente." }
      ],
      "pitfalls": ["Error conceptual o numérico frecuente."],
      "connections": [
        { "target": "m12", "text": "PCA es la SVD de la matriz de datos centrada." }
      ],
      "sources": [
        {
          "title": "Introduction to Linear Algebra",
          "authors": "Gilbert Strang",
          "year": 2016,
          "kind": "book",
          "url": "https://math.mit.edu/~gs/linearalgebra/",
          "note": "Capítulo 7"
        }
      ]
    }
  ],
  "capstone": {
    "title": "Proyecto de cierre del módulo",
    "runtime": "pyodide",
    "description": "Proyecto que integra el módulo entero."
  },
  "sources": []
}
```

Reglas de los campos:

- `level`: `repaso` (repaso denso de lo que el usuario ya vio en la universidad), `core` (núcleo del módulo), `avanzado` (nivel especialista), `investigacion` (frontera, papers recientes).
- `estimatedMinutes`: entre 45 y 120 por lección. Si una lección supera 120, pártela.
- `kind` de interactivo: `2d`, `3d`, `animation` (algoritmo paso a paso), `simulation` (sistema que evoluciona), `playground` (exploración libre con muchos controles).
- `runtime` de codeLab: `pyodide` o `local` (solo si necesita PyTorch, GPU, gymnasium, mujoco o similar).
- `kind` de fuente: `book`, `paper`, `course`, `notes`, `video`, `docs`.
- `capstone` es opcional en módulos muy teóricos.

## 6. Conceptos e identificadores

- **Concepto** = unidad mínima de conocimiento que tiene sentido exigir como prerrequisito ("regla de la cadena multivariable", "SVD", "cota de Hoeffding"). Ni tan grande como un tema ("álgebra lineal") ni tan pequeño como una fórmula suelta.
- Cada concepto tiene **un único hogar**: el módulo y la lección donde se enseña a fondo. En el resto del mapa se enlaza, nunca se duplica.
- Id del concepto: `<módulo>.<kebab-case-en-inglés>`, por ejemplo `m02.svd`, `m04.central-limit-theorem`, `m06.adamw`.
- Id de la lección: `<módulo>-l<NN>`, por ejemplo `m02-l09`. `order` empieza en 1 y es consecutivo.
- Cada concepto de `concepts` del módulo aparece en el campo `concepts` de exactamente una lección, y su campo `lesson` apunta a ella.
- Una lección enseña normalmente entre 2 y 8 conceptos.
- `requires`: solo ids exactos de conceptos **del mismo módulo** enseñados en lecciones anteriores (o del mismo bloque de proyecto). No pongas aquí ids de otros módulos en esta fase.
- `requiresExternal`: lo que la lección necesita de **otros módulos**, descrito en texto con el módulo de origen. Una fase posterior lo convertirá en ids exactos. Sé específico ("Teorema espectral para matrices simétricas", no "álgebra lineal").
- No incluyas como requisito lo que la propia lección enseña.

## 7. Hogar de los temas que aparecen en varios módulos

El mapa original repite algunos temas. Decisión de hogar (el resto de módulos los enlaza y, como mucho, hacen un recordatorio de un párrafo):

| Tema | Hogar | Notas |
|---|---|---|
| Teoría de grafos básica (definiciones, árboles, recorridos conceptuales) | m01 | m08 algoritmos de grafos; m25 Laplacianos y espectral |
| Desigualdades de concentración (Markov, Chebyshev, Hoeffding, Chernoff, Bernstein) | m04 | m13 las usa para cotas de generalización |
| Máxima verosimilitud, sesgo y varianza de estimadores | m05 | m11 la aplica a modelos |
| Inferencia bayesiana básica (prior, posterior, conjugación) | m05 | m14 la avanzada |
| Descenso por gradiente, SGD, momentum, Adam, AdamW, convergencia | m06 | m15 su práctica en redes |
| Multiplicadores de Lagrange, KKT, dualidad | m06 | m11 SVM los usa |
| Entropía cruzada, KL | m07 | m11, m15, m19 y m20 los usan |
| Programación dinámica (técnica algorítmica) | m08 | m22 la aplica a MDPs |
| Diferenciación automática (modos forward y reverse) | m09 | m15 backpropagation en redes |
| Monte Carlo básico (integración, error) | m09 | m29 avanzado (QMC, reducción de varianza); m28 pricing; m14 MCMC |
| Aritmética de coma flotante y precisión | m09 | m21 mixed precision |
| Búsqueda (BFS, DFS, A*, minimax, alpha-beta, MCTS/UCT como búsqueda) | m10 | m22 AlphaZero (MCTS + redes); m23 búsqueda en inferencia |
| Bandits, UCB, Thompson sampling | m22 | m10 MCTS los usa |
| Calibración de clasificadores (Platt, isotónica, diagramas de fiabilidad) | m11 | m30 conformal prediction e incertidumbre |
| Clustering, GMM y algoritmo EM | m12 | m14 lo generaliza (EM variacional) |
| Aprendizaje autosupervisado y contrastivo (marco general) | m12 | m16 visión; m24 CLIP |
| Bias-variance tradeoff (descomposición), double descent | m13 | m11 su práctica |
| Distribution shift (teoría) | m13 | m30 detección OOD y robustez |
| Kalman, HMM, modelos de espacio de estados (inferencia) | m14 | m26 aplicación a series; m24 SLAM/EKF |
| Backpropagation, inicialización, normalización | m15 | |
| Atención aditiva y multiplicativa (origen) | m17 | m18 self-attention |
| Vision Transformers | m16 | requiere m18 |
| Distillation (knowledge distillation como técnica) | m21 | m20 pipelines de destilación de LLMs |
| Sampling de texto (temperatura, top-k, top-p, beam search) | m21 | m20 lo usa |
| PPO y policy gradients | m22 | m20 RLHF los usa |
| Embeddings para búsqueda, búsqueda vectorial | m23 | m17 Word2Vec/GloVe |
| Cadenas y procesos de Markov | m26 | m14 MCMC los usa |
| Cálculo estocástico, Itô | m26 | m28 Black-Scholes |
| EDPs numéricas (diferencias finitas, elementos finitos) | m29 | m03 nociones de EDP; m28 pricing por EDP |
| Conformal prediction, OOD, adversarial, privacidad | m30 | |
| Significación estadística en experimentos de ML | m31 | se apoya en m05 |

Si encuentras otro solapamiento, aplica el criterio: el hogar es el módulo cuya pregunta central trata ese tema de forma más fundamental; el resto lo enlaza.

## 8. Listón de calidad

- **Cobertura total**: cada tema que el mapa original lista para el módulo aparece de forma explícita en alguna lección (en `concepts`, `outline` u `objectives`). Puedes añadir temas imprescindibles que falten para el nivel especialista (por ejemplo, en m02 normas matriciales y número de condición; en m18 KV cache conceptual), pero sin invadir el hogar de otro módulo.
- **Profundidad de especialista**: no un curso introductorio. Tras el módulo, el usuario debe poder leer papers del área, implementar los algoritmos desde cero y depurarlos.
- **Orientado a construir**: cada lección produce algo ejecutable. Los codeLabs implementan desde cero antes de usar la librería.
- **Interactivos con propósito**: entre 2 y 5 por lección, concretos ("el usuario arrastra los dos vectores columna de A y ve cómo el determinante cambia de signo cuando la orientación se invierte"), nunca decorativos ("visualización de matrices").
- **Ejercicios variados**: al menos 4 por lección, con al menos un `code` o `proof` cuando tenga sentido.
- **Número de lecciones**: el que pida la amplitud del módulo, normalmente entre 8 y 16. Mejor más lecciones bien acotadas que pocas enormes.
- **Fuentes reales**: libros, papers y cursos canónicos. **Nunca inventes una fuente**. Incluye `url` solo si la has verificado (WebSearch/WebFetch) o si es un identificador estable que conoces con certeza (página `arxiv.org/abs/...`, DOI, web oficial del libro). Si no estás seguro de la URL, omite el campo `url`.
- **Idioma**: español correcto con tildes; títulos en español con `titleEn` en inglés. No uses guion largo ni semilargo (— –) en ningún texto; usa comas, dos puntos o paréntesis.

## 9. Validación

Antes de terminar, ejecuta desde la raíz del repositorio:

```
node scripts/curriculum/validate.mjs --module <id> --stage design
```

y corrige todos los errores hasta que pase. Las advertencias se revisan una a una.
