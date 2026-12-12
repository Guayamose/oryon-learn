# Curriculum guide: designing topics and lessons

The curriculum of Oryon Learn is defined by one JSON file per topic or capstone project in `src/content/modules/`. This guide is the specification for those files: who the curriculum is for, what a lesson can ask of the platform, the structure every lesson follows, the exact format of the file and the quality bar. Read it in full before designing or changing a topic.

The design of a lesson is the minimum its text must cover. How the lesson itself is written is in [CONTENT_GUIDE.md](CONTENT_GUIDE.md). Other guides: [NOTATION.md](NOTATION.md), [WIDGET_KIT.md](WIDGET_KIT.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) and, for AI agents, [AGENTS.md](../AGENTS.md).

In the code, topics are called modules (`m00` to `m31`) and capstone projects use `p01` to `p14`; both share the same file format.

## 1. Who the curriculum is for

- **Adult readers with varied preparation**: explain in simple, precise language, preparing the concepts and steps needed for an accessible main thread. A reader with little mathematical background must be able to follow it with the stated prerequisites and lesson support.
- **Depth**: retain the complete formal development and specialist rigor, clearly connected to the accessible explanation. Declare the prerequisites for each level and recall prior dependencies where needed. The writing and review standard is in [CONTENT_GUIDE.md](CONTENT_GUIDE.md).
- **Language**: the curriculum is written in Spanish and translated into English. Technical terms are also given in English the first time they appear ("descenso por gradiente (gradient descent)"), and papers are cited in their original language.
- **Goal**: to become a specialist in every area of the map and to **apply** it fluently: do research, quantitative work and LLM engineering, build AlphaZero, their own GPT or robots that learn by imitation, and tackle new architectures and ideas on their own. The bar is not "know about it" but "be able to build it, debug it and extend it".
- **Hardware**: everything a lesson runs works in the browser or on the reader's own machine, with no paid services. Local labs are designed for a single consumer GPU.

## 2. What a lesson can ask of the platform

- **Long-form MDX** with KaTeX formulas, Distill-style margin notes, and boxes for definitions, theorems, proofs, intuition, warnings, examples and connections.
- **Custom interactive visualizations** (React with SVG, Canvas, D3 or three.js): drag vectors, slide parameters, animate algorithms step by step, simulate systems. They are the heart of the platform, in the spirit of Brilliant and Distill.pub, and each one must teach something the text alone cannot.
- **Executable Python cells** with two runtimes:
  - `pyodide`: in the browser. numpy, scipy, pandas, scikit-learn, matplotlib, sympy, networkx, statsmodels and the rest of the Pyodide distribution. No PyTorch and no GPU. Ideal for implementing from scratch with NumPy. Each cell must run in a few seconds.
  - `local`: a Jupyter kernel on the reader's machine, started with `npm run lab`, with the environment of `labs/requirements.txt` (PyTorch with CUDA, transformers, gymnasium with MuJoCo, torch_geometric, among others). For training real networks on the GPU: small and medium models that fit a consumer GPU.
- **Exercises**: `quiz` (multiple choice with a note for every option), `numeric` (numeric answer with tolerance), `code` (implement a function that tests verify) and `proof` (guided proof: the reader chooses the next step among plausible options and gets feedback on each one).
- **Topic page**: besides the list of lessons, it shows the skills to check before starting (`diagnostic`), the capstone project and the topic's references.

## 3. Anatomy of a lesson

This arc is adapted to the topic and its design, not applied as a mechanical template. The complete writing standard is in [CONTENT_GUIDE.md](CONTENT_GUIDE.md).

1. **Motivation**: the concrete problem it solves and why it matters for what the reader wants to build.
2. **Accessible explanation**: prepare the concepts and steps, explain the idea and interpret a worked case.
3. **Formalization**: precise definitions and statements with the platform's notation.
4. **Proof or derivation**: retain the complete argument, its assumptions and the prior results it uses.
5. **Interactive visualization**: explain its purpose, controls and relevant behavior before guided exploration.
6. **Implementation from scratch**: NumPy or plain Python, understanding every line.
7. **Use with libraries**: the professional version (scikit-learn, SciPy, PyTorch...) and how it maps to the from-scratch implementation.
8. **Exercises**: a mix of types, from checks to challenges.
9. **Common mistakes (pitfalls)**: frequent conceptual and numerical errors.
10. **Connections** with other topics of the map, backward and forward.
11. **Further reading**: canonical sources to go deeper.

The page renders the connections, the concepts and the sources from the design; the MDX covers the rest.

## 4. Blocks, topics and slugs

Ids and slugs are fixed: they are part of every URL (`/<id>-<slug>/<NN>-<lesson-slug>/`), so do not change them.

| Block | id | Topics |
|---|---|---|
| 0 · Tools | `b0` | m00 |
| I · Mathematical and computational foundations | `b1` | m01 to m09 |
| II · Classical AI and machine learning | `b2` | m10 to m14 |
| III · Neural networks and deep learning | `b3` | m15 to m19 |
| IV · Modern AI models and advanced systems | `b4` | m20 to m25 |
| V · Advanced mathematics, quantitative research and causality | `b5` | m26 to m29 |
| VI · Reliability, interpretability and safety | `b6` | m30 |
| VII · Scientific research | `b7` | m31 |
| P · Capstone projects | `bp` | p01 to p14 |

| id | slug | `title` | `titleEn` |
|---|---|---|---|
| m00 | herramientas | Herramientas del especialista | The Specialist's Toolkit |
| m01 | matematicas-discretas | Matemáticas discretas y lógica | Discrete Mathematics and Logic |
| m02 | algebra-lineal | Álgebra lineal | Linear Algebra |
| m03 | calculo | Cálculo y análisis matemático | Calculus and Mathematical Analysis |
| m04 | probabilidad | Probabilidad | Probability |
| m05 | estadistica | Estadística e inferencia | Statistics and Inference |
| m06 | optimizacion | Optimización matemática | Mathematical Optimization |
| m07 | teoria-informacion | Teoría de la información | Information Theory |
| m08 | algoritmos | Algoritmos y complejidad computacional | Algorithms and Computational Complexity |
| m09 | metodos-numericos | Métodos numéricos y computación científica | Numerical Methods and Scientific Computing |
| m10 | ia-clasica | Inteligencia artificial clásica y simbólica | Classical and Symbolic Artificial Intelligence |
| m11 | ml-supervisado | Machine Learning supervisado | Supervised Machine Learning |
| m12 | ml-no-supervisado | Machine Learning no supervisado y representación | Unsupervised Learning and Representation Learning |
| m13 | teoria-aprendizaje | Teoría del aprendizaje estadístico | Statistical Learning Theory |
| m14 | modelos-probabilisticos | Modelos probabilísticos y aprendizaje bayesiano | Probabilistic Models and Bayesian Learning |
| m15 | redes-neuronales | Redes neuronales y fundamentos de Deep Learning | Neural Networks and Deep Learning Foundations |
| m16 | vision | Computer Vision y redes convolucionales | Computer Vision and Convolutional Networks |
| m17 | secuencias | Redes recurrentes, secuencias y NLP clásico | Recurrent Networks, Sequences and Classical NLP |
| m18 | transformers | Transformers | Transformers |
| m19 | generativos | Modelos generativos | Generative Models |
| m20 | llms | Foundation Models y Large Language Models | Foundation Models and Large Language Models |
| m21 | escala | Entrenamiento distribuido e inferencia | Distributed Training and Inference |
| m22 | refuerzo | Reinforcement Learning y teoría de decisiones | Reinforcement Learning and Decision Theory |
| m23 | agentes | Razonamiento, agentes y sistemas con herramientas | Reasoning, Agents and Tool-Augmented Systems |
| m24 | multimodal-robotica | IA multimodal y robótica | Multimodal AI and Robotics |
| m25 | grafos | Graph ML y aprendizaje geométrico | Graph Machine Learning and Geometric Deep Learning |
| m26 | series-temporales | Series temporales y procesos estocásticos | Time Series and Stochastic Processes |
| m27 | causalidad | Econometría e inferencia causal | Econometrics and Causal Inference |
| m28 | finanzas-cuantitativas | Finanzas cuantitativas y modelización de mercados | Quantitative Finance and Market Modeling |
| m29 | simulacion | Simulación científica y modelización matemática | Scientific Simulation and Mathematical Modeling |
| m30 | fiabilidad | Interpretabilidad, robustez, privacidad y seguridad | Interpretability, Robustness, Privacy and Security |
| m31 | investigacion | Metodología de investigación y nuevos algoritmos | Research Methodology and New Algorithms |
| p01 | motor-backtesting | Motor de backtesting cuantitativo | Quantitative backtesting engine |
| p02 | estudio-causal | Estudio causal de extremo a extremo | End-to-end causal study |
| p03 | superficie-volatilidad | Superficie de volatilidad: de las cotizaciones al modelo | Volatility surface: from quotes to models |
| p04 | graph-ml-aplicado | Graph ML aplicado: de message passing a redes equivariantes | Applied graph ML: from message passing to equivariant networks |
| p05 | agente-rag-local | Agente con herramientas y RAG con modelos locales | Tool-using agent with RAG on local models |
| p06 | gpt-desde-cero | Mi propio GPT desde cero | My own GPT from scratch |
| p07 | modelo-difusion | Un modelo de difusión desde cero | A diffusion model from scratch |
| p08 | ajuste-lora-dpo | Post-entrenamiento de un LLM abierto: LoRA, SFT, DPO y GRPO | Post-training an open LLM: LoRA, SFT, DPO and GRPO |
| p09 | rl-continuo-mujoco | Agente de control continuo con PPO y SAC en MuJoCo | Continuous control agent with PPO and SAC in MuJoCo |
| p10 | motor-inferencia | Motor de inferencia de LLMs propio | Own LLM inference engine |
| p11 | interpretabilidad-mecanicista | Interpretabilidad mecanicista del propio GPT | Mechanistic interpretability of my own GPT |
| p12 | alphazero | AlphaZero desde cero | AlphaZero from scratch |
| p13 | robot-imitacion | Un robot que aprende por imitación | A robot that learns by imitation |
| p14 | replicar-leyes-escalado | Replicar un paper: leyes de escalado óptimas en cómputo | Replicating a paper: compute-optimal scaling laws |

In a capstone project, the page calls each lesson a stage, and the `capstone` field describes the final deliverable.

## 5. File format

One JSON file per topic in `src/content/modules/<id>-<slug>.json` (for example `src/content/modules/m02-algebra-lineal.json`), UTF-8, indented with two spaces. The content is written in Spanish, except the fields that end in `En`. This is a trimmed excerpt of the real design of Linear Algebra:

```json
{
  "id": "m02",
  "number": 2,
  "slug": "algebra-lineal",
  "block": "b1",
  "title": "Álgebra lineal",
  "titleEn": "Linear Algebra",
  "centralQuestion": "¿Cómo representamos y transformamos matemáticamente información de alta dimensión?",
  "summary": "Recorrido completo del álgebra lineal desde la geometría de Ax hasta la frontera de investigación: ...",
  "whyItMatters": "Todo modelo moderno es, a nivel computacional, una cadena de productos de matrices y contracciones de tensores: ...",
  "moduleRequires": ["m00", "m01"],
  "estimatedHours": 55,
  "diagnostic": [
    { "skill": "Calcular AB por columnas, por filas y como suma de productos exteriores, y elegir el orden más barato de una cadena de productos", "lesson": "m02-l01" }
  ],
  "concepts": [
    {
      "id": "m02.svd",
      "name": "Descomposición en valores singulares (SVD)",
      "nameEn": "Singular value decomposition",
      "lesson": "m02-l15",
      "description": "Factorización A = UΣVᵀ de cualquier matriz con U y V ortogonales y Σ diagonal no negativa: rotar, escalar por ejes y rotar."
    }
  ],
  "lessons": [
    {
      "id": "m02-l15",
      "order": 15,
      "slug": "svd",
      "title": "La descomposición en valores singulares",
      "titleEn": "The singular value decomposition",
      "level": "core",
      "estimatedMinutes": 110,
      "summary": "Cualquier matriz, de cualquier forma, es una rotación, un escalado por ejes y otra rotación. ...",
      "objectives": [
        "Demostrar la existencia de la SVD de cualquier matriz real a partir de la descomposición espectral de AᵀA.",
        "Interpretar geométricamente U, Σ y V como rotación, escalado por ejes y rotación."
      ],
      "concepts": ["m02.svd", "m02.reduced-svd", "m02.polar-decomposition"],
      "requires": ["m02.spectral-theorem", "m02.orthogonal-matrix", "m02.gram-matrix"],
      "requiresExternal": [],
      "outline": [
        "Intuición geométrica: la circunferencia unidad va a una elipse cuyos semiejes son los valores singulares.",
        "Existencia: construcción desde la descomposición espectral de AᵀA con demostración completa; Avᵢ = σᵢuᵢ."
      ],
      "interactives": [
        {
          "id": "svd-circle-to-ellipse",
          "title": "La SVD como rotación, estiramiento y rotación",
          "kind": "2d",
          "description": "Arrastras las columnas de una A 2×2; el círculo unidad se transforma en su elipse imagen y una animación descompone el recorrido en Vᵀ (girar), Σ (estirar por ejes) y U (girar), ..."
        }
      ],
      "codeLabs": [
        {
          "title": "SVD desde el teorema espectral y algoritmo de Kabsch",
          "runtime": "pyodide",
          "fromScratch": true,
          "description": "Calcular la SVD vía eigh(AᵀA) para matrices pequeñas, verificarla y mostrar la pérdida de los valores singulares pequeños frente a np.linalg.svd; ..."
        }
      ],
      "exercises": [
        { "type": "proof", "description": "Demostrar que los valores singulares de A son las raíces cuadradas de los autovalores de AᵀA." },
        { "type": "numeric", "description": "Calcular el mayor valor singular de [[3, 0], [4, 5]]. (Respuesta: √45 ≈ 6.7082)." }
      ],
      "pitfalls": [
        "Calcular la SVD a partir de AᵀA: se pierden los valores singulares pequeños porque se eleva al cuadrado el condicionamiento."
      ],
      "connections": [
        { "target": "m12", "text": "PCA es la SVD de la matriz de datos centrada." }
      ],
      "sources": [
        {
          "title": "Numerical Linear Algebra",
          "authors": "Lloyd N. Trefethen, David Bau III",
          "year": 1997,
          "kind": "book",
          "note": "Lecciones 4 y 5: la SVD y sus propiedades."
        }
      ]
    }
  ],
  "capstone": {
    "title": "Proyecto de cierre: álgebra lineal desde cero y tres aplicaciones reales",
    "runtime": "pyodide",
    "description": "..."
  },
  "sources": [
    {
      "title": "Introduction to Linear Algebra (6.ª edición)",
      "authors": "Gilbert Strang",
      "year": 2023,
      "kind": "book",
      "url": "https://math.mit.edu/~gs/linearalgebra/ila6/indexila6.html",
      "note": "Texto base para las lecciones de repaso y núcleo."
    }
  ]
}
```

### Topic fields

| Field | Content |
|---|---|
| `id` | `mNN` or `pNN`. The file is named `<id>-<slug>.json`. |
| `number` | The topic's number. |
| `slug` | kebab-case, fixed. |
| `block` | `b0` to `b7`, or `bp` for capstone projects. |
| `title`, `titleEn` | Title in Spanish and in English. |
| `centralQuestion` | The question the whole topic answers. |
| `summary` | Two to four sentences: what it covers and with what approach. |
| `whyItMatters` | Two to four sentences: what it is for in what the reader wants to build (a GPT, AlphaZero, quantitative work, research...). |
| `moduleRequires` | Ids of the topics it builds on. |
| `estimatedHours` | Number. |
| `diagnostic` | At least three skills, each with an optional `lesson` that teaches it. They are shown on the topic page under "check what you already know". |
| `concepts` | Every concept the topic teaches: `id`, `name`, `nameEn`, `lesson` (where it is taught) and a one-sentence `description`. |
| `lessons` | The lessons, in order. |
| `capstone` | The topic's final project: `title`, `description` and an optional `runtime`. It can be left out in very theoretical topics. |
| `sources` | The topic's references. Optional; defaults to an empty list. |

### Lesson fields

| Field | Content |
|---|---|
| `id` | `<topic>-l<NN>`, for example `m02-l15`. |
| `order` | Starts at 1 and is consecutive; it must match the `NN` of the id. |
| `slug` | kebab-case, unique within the topic. |
| `title`, `titleEn` | Title in Spanish and in English. |
| `level` | `repaso` (foundations or review, with the support needed to follow them), `core` (the core of the topic), `avanzado` (specialist level) or `investigacion` (the frontier, recent papers). The page shows them as Review, Core, Advanced and Research. |
| `estimatedMinutes` | Between 45 and 120. If a lesson goes beyond 120, split it. |
| `summary` | Two to four sentences. |
| `objectives` | Three to six, each an observable verb plus what. |
| `concepts` | Ids of the concepts this lesson teaches. |
| `requires` | Ids of the concepts it needs, taught in earlier lessons (see [section 6](#6-concepts-and-ids)). |
| `requiresExternal` | Optional. Prerequisites from other topics written as text while their ids are not settled (see [section 6](#6-concepts-and-ids)). |
| `outline` | At least four entries, one per section: "Section title: what it explains (one line)". |
| `interactives` | `id` (kebab-case, unique within the lesson), `title`, `kind` and `description`: what the reader manipulates and the behavior it illustrates after preparation. |
| `codeLabs` | `title`, `runtime`, optional `fromScratch` and `description`: what is implemented and what is observed. |
| `exercises` | `type` (`quiz`, `numeric`, `code` or `proof`) and `description`. |
| `pitfalls` | Frequent conceptual or numerical mistakes. |
| `connections` | `target` (a topic id) and `text`. |
| `sources` | The lesson's sources (fields below). |

Allowed values:

- `kind` of an interactive: `2d`, `3d`, `animation` (an algorithm step by step), `simulation` (a system that evolves) or `playground` (free exploration with many controls).
- `runtime` of a code lab or capstone: `pyodide`, or `local` only if it needs PyTorch, a GPU, gymnasium, MuJoCo or similar.
- A source has `title`, `kind` and, optionally, `authors`, `year`, `url` and `note`. `kind` is `book`, `paper`, `course`, `notes`, `video` or `docs`.

Write every description addressing the reader ("Arrastras las columnas de A y ves..."), never as "el usuario arrastra": the tests reject that wording.

### The English edition of a design

The English titles live in the Spanish file (`titleEn` for the topic and its lessons, `nameEn` for concepts). The rest of the English editorial text of a topic lives in `src/content/modules-en/<id>.json`: `centralQuestion`, `summary`, `whyItMatters`, `diagnostic` (a list of strings in the same order), `concepts` (a map from concept id to its English description) and `capstone` (`title` and `description`). Ids, lessons and prerequisites always come from the Spanish file. The English summary and objectives of each lesson go in the frontmatter of its English MDX (see [CONTENT_GUIDE.md](CONTENT_GUIDE.md)).

## 6. Concepts and ids

- **A concept** is the smallest unit of knowledge that makes sense to require as a prerequisite ("regla de la cadena multivariable", "SVD", "cota de Hoeffding"). Not as big as a subject ("álgebra lineal") and not as small as a single formula.
- Every concept has **a single home**: the topic and the lesson where it is taught in depth. The rest of the map links to it and never duplicates it.
- Concept id: `<topic>.<kebab-case-in-English>`, for example `m02.svd`, `m04.central-limit-theorem`, `m06.adamw`.
- Every concept in the topic's `concepts` appears in the `concepts` field of exactly one lesson, and its `lesson` field points to that lesson.
- A lesson usually teaches between two and eight concepts.
- `requires`: exact concept ids. A concept of the same topic must be taught in an earlier lesson; a concept of another topic must exist. A lesson never requires what it teaches itself, and the prerequisites between lessons cannot form cycles.
- `requiresExternal`: while a new topic is designed in isolation, what it needs from **other topics** can be written as text with the topic of origin, and resolved into exact ids in `requires` later. Be specific ("Teorema espectral para matrices simétricas", not "álgebra lineal"). The full validation fails while any entry remains: every current design has resolved them all.

To look up existing concept ids, run `node scripts/curriculum/validate.mjs --index`, which writes the full list to `scripts/curriculum/out/concept-index.txt`.

## 7. Home of topics that appear in several places

Some subjects appear in several topics. Their homes are fixed; the other topics link to them and, at most, include a one-paragraph reminder.

| Subject | Home | Notes |
|---|---|---|
| Basic graph theory (definitions, trees, conceptual traversals) | m01 | m08 graph algorithms; m25 Laplacians and spectral methods |
| Concentration inequalities (Markov, Chebyshev, Hoeffding, Chernoff, Bernstein) | m04 | m13 uses them for generalization bounds |
| Maximum likelihood, bias and variance of estimators | m05 | m11 applies it to models |
| Basic Bayesian inference (prior, posterior, conjugacy) | m05 | m14 the advanced part |
| Gradient descent, SGD, momentum, Adam, AdamW, convergence | m06 | m15 their practice in networks |
| Lagrange multipliers, KKT, duality | m06 | m11 SVMs use them |
| Cross-entropy, KL divergence | m07 | used by m11, m15, m19 and m20 |
| Dynamic programming (as an algorithmic technique) | m08 | m22 applies it to MDPs |
| Automatic differentiation (forward and reverse modes) | m09 | m15 backpropagation in networks |
| Basic Monte Carlo (integration, error) | m09 | m29 advanced (QMC, variance reduction); m28 pricing; m14 MCMC |
| Floating-point arithmetic and precision | m09 | m21 mixed precision |
| Search (BFS, DFS, A*, minimax, alpha-beta, MCTS/UCT as search) | m10 | m22 AlphaZero (MCTS plus networks); m23 search at inference time |
| Bandits, UCB, Thompson sampling | m22 | m10 MCTS uses them |
| Classifier calibration (Platt, isotonic, reliability diagrams) | m11 | m30 conformal prediction and uncertainty |
| Clustering, GMM and the EM algorithm | m12 | m14 generalizes it (variational EM) |
| Self-supervised and contrastive learning (general framework) | m12 | m16 vision; m24 CLIP |
| Bias-variance tradeoff (decomposition), double descent | m13 | m11 its practice |
| Distribution shift (theory) | m13 | m30 OOD detection and robustness |
| Kalman, HMM, state-space models (inference) | m14 | m26 application to time series; m24 SLAM/EKF |
| Backpropagation, initialization, normalization | m15 | |
| Additive and multiplicative attention (origin) | m17 | m18 self-attention |
| Vision Transformers | m16 | requires m18 |
| Knowledge distillation (as a technique) | m21 | m20 LLM distillation pipelines |
| Text sampling (temperature, top-k, top-p, beam search) | m21 | m20 uses it |
| PPO and policy gradients | m22 | m20 RLHF uses them |
| Embeddings for search, vector search | m23 | m17 Word2Vec/GloVe |
| Markov chains and processes | m26 | m14 MCMC uses them |
| Stochastic calculus, Itô | m26 | m28 Black-Scholes |
| Numerical PDEs (finite differences, finite elements) | m29 | m03 notions of PDEs; m28 PDE pricing |
| Conformal prediction, OOD, adversarial examples, privacy | m30 | |
| Statistical significance in ML experiments | m31 | builds on m05 |

If you find another overlap, apply the same criterion: the home is the topic whose central question treats the subject most fundamentally; the rest link to it.

## 8. Quality bar

- **Full coverage**: every subject within the scope of the topic appears explicitly in some lesson (in `concepts`, `outline` or `objectives`). Add the subjects a specialist cannot do without (for example, matrix norms and condition numbers in Linear Algebra, or the KV cache in Transformers), without invading the home of another topic.
- **Accessible explanation and specialist depth**: prepare the main thread for readers with little background while retaining formal precision and depth. After the topic, the reader has the tools to read papers of the area, implement algorithms from scratch and debug them.
- **Built to build**: every lesson produces something executable. Code labs implement from scratch before using the library.
- **Interactives with a purpose**: at least two per lesson in the topics, each concrete ("arrastras los dos vectores columna de A y ves cómo el determinante cambia de signo cuando se invierte la orientación"), never decorative ("visualización de matrices"). There is no upper limit if they teach something.
- **Varied exercises**: at least four per lesson, with at least one `code` or `proof` exercise when it makes sense.
- **Number of lessons**: as many as the breadth of the topic requires; today's topics have between 19 and 39 lessons and the capstone projects between 8 and 9. Several well-scoped lessons are better than a few huge ones.
- **Real sources**: canonical books, papers and courses. **Never invent a source.** Include a `url` only if you have checked it or it is a stable identifier you know with certainty (an `arxiv.org/abs/...` page, a DOI, the official site of a book). If you are not sure of the URL, leave the field out.
- **Language**: correct Spanish with all its accents; Spanish titles with their English `titleEn`. No em dash (U+2014) to break up sentences: use a comma, a colon or parentheses. Hyphens and en dashes in ranges and compound names are fine.

## 9. Validation

Before finishing, run from the root of the repository:

```sh
npm run validate:curriculum
npm test
```

`npm run validate:curriculum` runs `node scripts/curriculum/validate.mjs` over every topic, as CI does. Fix every error, and review the warnings one by one. It checks:

- **Errors**: invalid JSON; file name, ids, slugs, `order` and `block`; missing required fields; invalid `level`, `kind`, `runtime` or exercise `type`; `estimatedMinutes` outside 30 to 150; empty `concepts` in a lesson; invalid or duplicated interactive ids; badly formed concept ids; concepts declared in the topic but missing from their lesson, or used by a lesson but not declared; ids duplicated across the curriculum; `requires` that point to nonexistent concepts, to the lesson itself or to a later lesson of the same topic; cycles of prerequisites; pending `requiresExternal`; source URLs that do not start with `http`; and em dashes in any string.
- **Warnings**: fewer than three `diagnostic` entries, fewer than four lessons, `estimatedMinutes` outside 45 to 120, fewer than three objectives, an outline with fewer than four sections, fewer than two interactives (except in capstone projects), fewer than four exercises, a lesson without sources, and a source without `authors`.

`npm test` includes unit tests that reject em dashes in the designs and descriptions that call the reader "el usuario".

Other options of the validator:

- `--module <id>`: validates a single topic. It does not check cycles or the existence of concepts from other topics, so always finish with the full run.
- `--stage design`: accepts pending `requiresExternal` and only allows `requires` from the same topic, for a topic designed in isolation. `--stage resolve` also accepts `requires` from other topics while some `requiresExternal` are still pending.
- `--index`: also writes the concept index to `scripts/curriculum/out/concept-index.{json,txt}`.
- `--json`: prints the report as JSON.
