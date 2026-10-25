# Mapa original de conocimientos (definido por el usuario)

Lo organizaría en 31 módulos, agrupados en 7 grandes bloques. No representan 31 etapas históricas ni tienen que estudiarse estrictamente en orden: son un mapa de conocimientos con dependencias y especializaciones.

## I. Fundamentos matemáticos y computacionales

La base para comprender los algoritmos desde sus principios, no solamente utilizar bibliotecas.

### 01. Matemáticas discretas y lógica
Lógica proposicional y de predicados, teoría de conjuntos, relaciones, funciones, inducción matemática, demostraciones, combinatoria, permutaciones, recurrencias, teoría de grafos, árboles, lógica formal, satisfacibilidad, álgebra booleana y fundamentos de computabilidad.

Pregunta central: ¿cómo podemos describir, formalizar y demostrar matemáticamente que un algoritmo es correcto?

### 02. Álgebra lineal
Vectores, matrices, tensores, espacios vectoriales, bases, dimensión, rango, independencia lineal, transformaciones lineales, productos escalares, normas, proyecciones, ortogonalidad, determinantes, sistemas lineales, autovalores, autovectores, diagonalización, descomposición SVD, descomposición QR, matrices positivas definidas y cálculo matricial.

Pregunta central: ¿cómo representamos y transformamos matemáticamente información de alta dimensión?

### 03. Cálculo y análisis matemático
Límites, continuidad, derivadas, integrales, derivadas parciales, gradientes, jacobianos, hessianos, regla de la cadena, diferenciación multivariable, cálculo vectorial, series de Taylor, aproximaciones, análisis real, convergencia, ecuaciones diferenciales ordinarias y nociones de ecuaciones diferenciales parciales.

Pregunta central: ¿cómo analizamos el comportamiento y los cambios de funciones matemáticas complejas?

### 04. Probabilidad
Espacios de probabilidad, axiomas de Kolmogórov, variables aleatorias discretas y continuas, distribuciones, distribuciones conjuntas, probabilidad condicional, independencia, teorema de Bayes, esperanza, varianza, covarianza, correlación, distribuciones multivariantes, ley de los grandes números, teorema central del límite, concentración de medida, convergencia de variables aleatorias y fundamentos de teoría de la medida.

Pregunta central: ¿cómo modelamos matemáticamente la incertidumbre y los fenómenos aleatorios?

### 05. Estadística e inferencia
Estadística descriptiva, muestreo, estimadores, sesgo y varianza, máxima verosimilitud, método de momentos, intervalos de confianza, contrastes de hipótesis, valores p, potencia estadística, bootstrap, tests paramétricos y no paramétricos, regresión estadística, inferencia bayesiana, comparación múltiple, diseño de experimentos y análisis de incertidumbre.

Pregunta central: ¿cómo podemos extraer conclusiones fiables sobre una población a partir de observaciones limitadas?

### 06. Optimización matemática
Optimización convexa y no convexa, condiciones de optimalidad, multiplicadores de Lagrange, condiciones KKT, dualidad, descenso por gradiente, Newton, quasi-Newton, métodos de coordenadas, optimización restringida, optimización estocástica, SGD, momentum, Adam, AdamW, métodos proximales, convergencia, mínimos locales, puntos de silla y superficies de pérdida.

Pregunta central: ¿cómo encontramos los mejores parámetros o decisiones dentro de un espacio matemático de posibilidades?

### 07. Teoría de la información
Entropía de Shannon, entropía conjunta y condicional, entropía cruzada, divergencia KL, divergencia Jensen-Shannon, información mutua, codificación, compresión, teoría de canales, capacidad de información, principio de mínima descripción, information bottleneck y conexiones con inferencia estadística y aprendizaje automático.

Pregunta central: ¿cómo cuantificamos la información, la incertidumbre y la diferencia entre distribuciones?

### 08. Algoritmos y complejidad computacional
Estructuras de datos, algoritmos de búsqueda y ordenación, programación dinámica, algoritmos voraces, divide and conquer, algoritmos de grafos, algoritmos aleatorizados, complejidad temporal y espacial, notación Big O, clases P y NP, NP-completitud, algoritmos de aproximación, hashing, paralelismo y fundamentos de complejidad computacional.

Pregunta central: ¿cómo resolvemos problemas correctamente utilizando el menor número posible de recursos computacionales?

### 09. Métodos numéricos y computación científica
Aritmética de coma flotante, errores numéricos, estabilidad, condicionamiento, álgebra lineal numérica, métodos iterativos, solvers, interpolación, aproximación numérica, integración numérica, diferenciación automática, métodos Monte Carlo, simulación, vectorización, NumPy, SciPy, C++, paralelismo, memoria, GPUs y optimización de rendimiento.

Pregunta central: ¿cómo convertimos las matemáticas teóricas en cálculos precisos, estables y eficientes en un ordenador?

## II. Inteligencia artificial y Machine Learning clásico

Aquí comienza el estudio directo de los sistemas inteligentes, los algoritmos de aprendizaje y sus fundamentos teóricos.

### 10. Inteligencia artificial clásica y simbólica
Representación del conocimiento, lógica simbólica, sistemas expertos, sistemas basados en reglas, búsqueda en espacios de estados, BFS, DFS, A*, búsqueda heurística, minimax, alpha-beta pruning, satisfacción de restricciones, SAT/SMT, planificación automática, razonamiento probabilístico, sistemas basados en conocimiento y razonamiento lógico.

Pregunta central: ¿cómo construimos sistemas capaces de razonar, buscar soluciones y planificar mediante representaciones explícitas del conocimiento?

### 11. Machine Learning supervisado
Regresión lineal, regresión logística, regresión polinómica, funciones de pérdida, mínimos cuadrados, máxima verosimilitud, k-nearest neighbors, Naive Bayes, árboles de decisión, Random Forest, bagging, boosting, Gradient Boosting, XGBoost, LightGBM, CatBoost, SVM, kernels, regularización L1/L2, selección de características, validación cruzada, métricas de evaluación, calibración y ajuste de hiperparámetros.

Pregunta central: ¿cómo aprende un algoritmo una función predictiva a partir de ejemplos etiquetados?

### 12. Machine Learning no supervisado y representación de datos
Clustering, k-means, clustering jerárquico, DBSCAN, modelos de mezclas gaussianas, algoritmo EM, PCA, análisis factorial, ICA, reducción de dimensionalidad, t-SNE, UMAP, manifold learning, estimación de densidad, detección de anomalías, extracción de características, representaciones latentes, aprendizaje autosupervisado y aprendizaje contrastivo.

Pregunta central: ¿cómo descubre un algoritmo estructuras, patrones y representaciones útiles cuando no dispone de etiquetas explícitas?

### 13. Teoría del aprendizaje estadístico
Empirical Risk Minimization, Structural Risk Minimization, generalización, overfitting, underfitting, bias-variance tradeoff, desigualdades de concentración, teoría PAC, dimensión VC, complejidad de Rademacher, cotas de generalización, regularización, estabilidad algorítmica, teoría de kernels, double descent, interpolation regime, distribution shift y aprendizaje fuera de distribución.

Pregunta central: ¿por qué un modelo entrenado con un conjunto limitado de datos puede funcionar sobre ejemplos que nunca ha visto?

### 14. Modelos probabilísticos y aprendizaje bayesiano
Modelos gráficos probabilísticos, redes bayesianas, Markov Random Fields, variables latentes, Hidden Markov Models, filtros de Kalman, Gaussian Processes, Bayesian Regression, Bayesian Optimization, Expectation-Maximization, inferencia aproximada, métodos variacionales, MCMC, Gibbs Sampling, Metropolis-Hastings, modelos jerárquicos y cuantificación de incertidumbre.

Pregunta central: ¿cómo construimos modelos que no solo predigan resultados, sino que también representen explícitamente la incertidumbre de sus predicciones?

## III. Redes neuronales y Deep Learning

Aquí entraríamos en la construcción matemática de las redes neuronales modernas.

### 15. Neural Networks y fundamentos de Deep Learning
Perceptrón, neuronas artificiales, MLP, capas ocultas, pesos, biases, funciones de activación, ReLU, sigmoid, tanh, GELU, forward propagation, backpropagation, regla de la cadena, grafos computacionales, diferenciación automática, inicialización Xavier/He, vanishing y exploding gradients, dropout, batch normalization, layer normalization, optimizadores, weight decay, funciones de pérdida, entrenamiento por minibatches y estabilidad del entrenamiento.

Pregunta central: ¿cómo puede una red neuronal aprender representaciones y funciones complejas mediante la optimización de millones de parámetros?

### 16. Computer Vision y redes convolucionales
Convoluciones, filtros, kernels, pooling, receptive fields, CNN, LeNet, AlexNet, VGG, ResNet, DenseNet, EfficientNet, feature pyramids, clasificación de imágenes, detección de objetos, segmentación semántica, segmentación de instancias, reconocimiento de imágenes, augmentación, transfer learning, self-supervised vision, Vision Transformers y modelos visuales fundacionales.

Pregunta central: ¿cómo aprende una red neuronal a interpretar estructuras espaciales, objetos y relaciones dentro de imágenes?

### 17. Redes recurrentes, secuencias y NLP clásico
Modelos de lenguaje estadísticos, n-grams, representaciones distribuidas, Word2Vec, GloVe, embeddings, redes recurrentes RNN, Backpropagation Through Time, LSTM, GRU, bidirectional RNN, encoder-decoder, sequence-to-sequence learning, teacher forcing, modelos autoregresivos, atención aditiva, atención multiplicativa y limitaciones del procesamiento secuencial.

Pregunta central: ¿cómo diseñamos redes capaces de representar información ordenada, mantener contexto y procesar secuencias de longitud variable?

### 18. Transformers
Self-attention, Query/Key/Value, scaled dot-product attention, softmax, multi-head attention, embeddings, positional encodings, learned positional embeddings, RoPE, relative position bias, residual connections, layer normalization, RMSNorm, feed-forward networks, causal masking, cross-attention, arquitecturas encoder-only, decoder-only y encoder-decoder, encoder blocks, decoder blocks, attention complexity, FlashAttention, grouped-query attention, mixture of experts y arquitecturas híbridas.

Pregunta central: ¿cómo procesa un transformer las relaciones entre los elementos de una secuencia mediante operaciones algebraicas diferenciables y mecanismos de atención?

### 19. Modelos generativos
Modelado de distribuciones, maximum likelihood generativo, modelos autoregresivos, modelos de variables latentes, autoencoders, Variational Autoencoders, ELBO, GANs, discriminadores, generadores, normalizing flows, modelos de difusión, denoising diffusion, score matching, score-based models, latent diffusion, flow matching, modelos energéticos, sampling y evaluación de generación.

Pregunta central: ¿cómo aprende un modelo una distribución de datos para generar nuevas muestras que compartan sus propiedades estadísticas?

## IV. Modelos de IA modernos y sistemas avanzados

Esta parte estudia cómo pasamos de redes neuronales individuales a grandes modelos y sistemas que funcionan a escala.

### 20. Foundation Models y Large Language Models
Tokenización, BPE, SentencePiece, vocabularios, token embeddings, pretraining autosupervisado, causal language modeling, masked language modeling, next-token prediction, cross-entropy, construcción de datasets, deduplicación, filtrado de datos, data mixtures, scaling laws, compute-optimal training, emergent capabilities, instruction tuning, supervised fine-tuning, PEFT, LoRA, QLoRA, preference modeling, reward models, RLHF, RLAIF, DPO, distillation, continual learning, catastrophic forgetting y evaluación de LLMs.

Pregunta central: ¿cómo transformamos una arquitectura neuronal en un modelo general que adquiere capacidades a partir del entrenamiento masivo?

### 21. Entrenamiento distribuido e inferencia de modelos
Data parallelism, tensor parallelism, pipeline parallelism, model parallelism, FSDP, ZeRO, mixed precision, BF16/FP16/FP8, gradient checkpointing, gradient accumulation, comunicación entre GPUs, NCCL, CUDA, kernels, entrenamiento distribuido, serving, batching, continuous batching, KV cache, paged attention, speculative decoding, sampling, temperature, top-k, top-p, beam search, cuantización, pruning, distillation, latencia, throughput, memoria y coste de inferencia.

Pregunta central: ¿cómo entrenamos y ejecutamos modelos de miles de millones de parámetros utilizando recursos computacionales de forma eficiente?

### 22. Reinforcement Learning y teoría de decisiones
Markov Decision Processes, estados, acciones, recompensas, políticas, value functions, Bellman equations, programación dinámica, Monte Carlo reinforcement learning, Temporal Difference Learning, Q-learning, SARSA, Deep Q-Networks, policy gradients, actor-critic, PPO, TRPO, SAC, model-based RL, model-free RL, offline RL, multi-agent RL, contextual bandits, exploración-explotación, partially observable MDPs, teoría de control y planificación secuencial.

Pregunta central: ¿cómo aprende un sistema a tomar decisiones óptimas mediante la interacción con un entorno y las consecuencias de sus acciones?

### 23. Razonamiento computacional, agentes y sistemas con herramientas
Test-time computation, inference-time scaling, búsqueda durante inferencia, verificación de soluciones, planificación, descomposición de problemas, tree search, reasoning models, tool calling, function calling, ejecución de código, retrieval-augmented generation, embeddings para búsqueda, búsqueda vectorial, reranking, memoria externa, gestión del contexto, orchestration, workflows, arquitecturas multiagente, evaluación de agentes y aprendizaje a partir de feedback del entorno.

Pregunta central: ¿cómo combinamos modelos aprendidos, búsqueda, herramientas y memoria para resolver problemas complejos que requieren múltiples pasos?

### 24. IA multimodal y robótica
Representaciones multimodales, contrastive language-image pretraining, CLIP, vision-language models, vision-language-action models, cross-modal attention, fusión de sensores, reconocimiento del habla, síntesis de voz, procesamiento de audio, vídeo, temporal modeling, modelos 3D, point clouds, estimación de pose, robótica, SLAM, localización, planificación de movimiento, imitation learning, aprendizaje de políticas robóticas y embodied AI.

Pregunta central: ¿cómo construimos sistemas capaces de percibir, comprender e interactuar con el mundo mediante múltiples modalidades de información?

### 25. Graph Machine Learning y aprendizaje geométrico
Teoría de grafos aplicada, grafos dirigidos y no dirigidos, matrices de adyacencia, Laplacianos, spectral graph theory, graph embeddings, message passing, Graph Neural Networks, GCN, GraphSAGE, Graph Attention Networks, link prediction, node classification, graph classification, knowledge graphs, heterogeneous graphs, graph transformers, geometría diferencial aplicada, invariancia, equivariancia y redes geométricas.

Pregunta central: ¿cómo aprende un modelo cuando la información está estructurada como relaciones, conexiones o entidades geométricas, en lugar de vectores o secuencias?

## V. Matemáticas avanzadas, investigación cuantitativa y causalidad

Este bloque es especialmente importante para trabajar en investigación matemática, estadística, econometría y finanzas cuantitativas.

### 26. Series temporales y procesos estocásticos
Estacionariedad, autocorrelación, autocovarianza, descomposición de series, AR, MA, ARMA, ARIMA, SARIMA, VAR, cointegración, volatilidad condicional, ARCH/GARCH, state-space models, filtros de Kalman, cambios de régimen, change-point detection, forecasting probabilístico, procesos de Markov, cadenas de Markov, procesos de Poisson, movimiento browniano, martingalas, cálculo estocástico, lema de Itô, ecuaciones diferenciales estocásticas y simulación de trayectorias.

Pregunta central: ¿cómo modelamos, analizamos y predecimos sistemas que evolucionan en el tiempo bajo incertidumbre?

### 27. Econometría e inferencia causal
Modelos de regresión econométrica, OLS, GLS, endogeneidad, variables omitidas, heterocedasticidad, autocorrelación, variables instrumentales, datos de panel, efectos fijos y aleatorios, modelos estructurales, identificación causal, causal graphs, Structural Causal Models, potencial outcomes, randomized controlled trials, propensity scores, difference-in-differences, regression discontinuity, synthetic control, causal discovery, contrafactuales y aprendizaje causal.

Pregunta central: ¿cómo distinguimos una relación causal de una correlación estadística y estimamos qué ocurriría si modificáramos una variable?

### 28. Finanzas cuantitativas y modelización de mercados
Teoría de carteras, optimización media-varianza, CAPM, modelos multifactoriales, factor investing, asset pricing, teoría de arbitraje, derivados financieros, opciones, futuros, Black-Scholes-Merton, valoración risk-neutral, ecuaciones diferenciales para pricing, volatilidad implícita, modelos estocásticos de volatilidad, gestión del riesgo, VaR, Expected Shortfall, Monte Carlo pricing, market microstructure, order books, estrategias sistemáticas, statistical arbitrage, signal research, portfolio construction, execution algorithms, backtesting, walk-forward validation, transaction costs, slippage, Sharpe ratio y control de sobreajuste.

Pregunta central: ¿cómo utilizamos matemáticas, estadística y algoritmos para modelar mercados, valorar activos y tomar decisiones bajo riesgo?

### 29. Simulación científica y modelización matemática
Modelos deterministas y estocásticos, métodos Monte Carlo y quasi-Monte Carlo, reducción de varianza, simulación de sistemas dinámicos, ecuaciones diferenciales, métodos de elementos finitos, diferencias finitas, sistemas no lineales, optimización inversa, problemas inversos, asimilación de datos, modelado físico, incertidumbre paramétrica, sensibilidad, métodos numéricos avanzados y Physics-Informed Neural Networks.

Pregunta central: ¿cómo representamos fenómenos reales mediante modelos matemáticos, simulamos su evolución y contrastamos nuestras predicciones con observaciones?

## VI. Fiabilidad, interpretación y seguridad

Un investigador no debe limitarse a maximizar una métrica: también necesita saber cuándo un modelo es fiable, por qué falla y cuáles son sus límites.

### 30. Interpretabilidad, robustez, privacidad y seguridad de IA
Explainable AI, feature importance, SHAP, LIME, saliency maps, attribution methods, mechanistic interpretability, circuit analysis, probing, representación interna de redes, incertidumbre epistémica y aleatoria, calibración, conformal prediction, adversarial examples, adversarial training, distribution shift, out-of-distribution detection, robustness testing, fairness, differential privacy, federated learning, model extraction, data poisoning, model evaluation, red teaming, alignment y evaluación de riesgos.

Pregunta central: ¿cómo sabemos si podemos confiar en un modelo, por qué produce un resultado y bajo qué circunstancias dejará de funcionar?

## VII. Investigación científica

Este último bloque no es una arquitectura ni una familia de algoritmos. Es el conjunto de capacidades que convierte el conocimiento técnico en investigación.

### 31. Metodología de investigación y desarrollo de nuevos algoritmos
Método científico, formulación de hipótesis, revisión bibliográfica, lectura crítica de papers, formulación matemática de problemas, diseño experimental, construcción de baselines, análisis de ablation studies, replicabilidad, reproducibilidad, análisis de significación estadística, evaluación de benchmarks, investigación empírica, análisis teórico, demostraciones matemáticas, investigación de fallos, comunicación de resultados, escritura científica, peer review y desarrollo de contribuciones originales.

Pregunta central: ¿cómo pasamos de comprender los algoritmos existentes a descubrir, demostrar y validar conocimiento científico nuevo?

## Cómo se relaciona todo

- 01-09 · Fundamentos: Matemáticas · Estadística · Optimización · Computación
- 10-14 · Inteligencia artificial y aprendizaje estadístico: Algoritmos inteligentes · Machine Learning · Teoría
- 15-19 · Redes neuronales y arquitecturas: Deep Learning · CNN · Secuencias · Transformers · Generativos
- 20-25 · Modelos modernos, RL, sistemas, multimodalidad y grafos
- 26-29 · Procesos estocásticos, causalidad, finanzas y simulación
- 30-31 · Fiabilidad e investigación científica: Interpretar · Demostrar · Experimentar · Descubrir

Los bloques 26-29 no dependen de conocer transformers: puedes profundizar en procesos estocásticos o finanzas cuantitativas mucho antes. Asimismo, la metodología científica y la fiabilidad deberían acompañar todos los bloques, aunque aparezcan al final para organizar el mapa.

## Añadidos acordados con el usuario

- **Módulo 00 · Herramientas**: el entorno de trabajo del especialista (Python científico, NumPy, PyTorch, Jupyter, GPU local, reproducibilidad, profiling).
- **Bloque P · Proyectos integradores**: proyectos grandes que combinan muchos módulos, alineados con los objetivos del usuario (por ejemplo: GPT desde cero, AlphaZero, robot que aprende por imitación, motor de backtesting quant, modelo de difusión, agente con herramientas).
