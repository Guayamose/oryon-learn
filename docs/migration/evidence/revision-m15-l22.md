# Revisión a fondo de m15-l22 (Claude, 02/11/2026)

**Veredicto: aceptable con arreglos.** 13 problemas reales: 0 graves, 6 medios, 7 leves. Datos y matemáticas fiables. Lo que falla es contenido: no cubre partes centrales del diseño ni interpreta sus propios experimentos.

**Comprobado y correcto:** las 8 respuestas numéricas y el cociente del Quiz (21,65); cifras de Tensor Programs V (40M, 6,7B, 7 %, tabla 7 con 1,98/2,03, FP32 frente a FP16, atención absoluta), tabla 8 de TP5, condición espectral de Yang, Simon y Bernstein, post de Jordan, TP6, Bordelon y Everett; equivalencia de momentos de Muon; datos de los widgets idénticos a la salida de las celdas. Sin datos inventados.

## Medios
1. **Objetivo 3 sin cubrir** (líneas 72 a 89): nunca muestra que μP satisface la condición espectral (el paper la presenta como equivalente). El ejercicio `borde-he-salida` tiene el ejemplo perfecto: el cociente de salida crece como √n (6,5 con n=128, 41,9 con n=8192), justo lo que corrige μP. El Quiz lo cierra con «estudia una familia».
2. **Faltan las derivaciones del recorrido:** por qué la parametrización estándar desplaza el óptimo (línea 42), qué falla en NTK (líneas 22 y 40), por qué la tabla μP da cambios de orden uno (línea 46). El objetivo 1 pide clasificar estándar, NTK y μP, y solo hay tabla μP.
3. **Los experimentos no se interpretan:** en estándar el óptimo pasa de 0,01 a 0,001 y la tasa transferida pierde 0,164 (0,7111 frente a 0,5475); en μP 0,011, por debajo de la dispersión entre semillas (0,048). En la capa oculta, la norma de la actualización respecto a la referencia sube de 34,5 a 147,9 en estándar, se queda en 33 con μP y en 1,20 con Muon. En el híbrido Muon la salida sigue en parametrización estándar y su cociente sube de 35 a 132 con la anchura, explicación plausible de que su tasa no transfiera; la línea 396 lo achaca solo a la rejilla y las semillas. No da las cifras de referencia que el lector debería obtener con el entrenamiento completo.
4. **`SpectralNormOfUpdates`:** las barras de referencia no se ven (la medida es 478, 34 y 35 veces mayor en el estado inicial). No explica que con Adam esas constantes (del orden de d_in o n0) quedan dentro de Θ. La escala con la anchura, que es lo que el diseño quiere que se descubra, no aparece en una sola vista.
5. **`FeatureUpdateScale`:** no incluye NTK y muestra una anchura cada vez. En el estado inicial (η=0,003, paso 1) estándar y μP dan prácticamente lo mismo a 64 y 256 (0,687/0,793, 0,689/0,804 y 0,674/0,737): no se puede descubrir lo que pide el diseño.
6. **Falta el Quiz del diseño** sobre qué hiperparámetros se transfieren, y no se resume la tabla 1 de TP5 (transfieren tasa, β de Adam, calendario, inicialización y multiplicadores; la regularización no; lote, duración y profundidad, con reservas). La línea 68 queda vaga.

## Leves
7. Ejercicios poco exigentes: distractores de paja en los tres Quiz; el ProofExercise son dos pasos directos y no trata las dos cotas de Θ.
8. Redacción: línea 30 «Las curvas siguientes», pero la figura es de barras; la solución de `borde-he-salida` remite al «ejercicio anterior», pero la referencia se calculó en `escala-salida`; nota del Quiz `transferencia-medida`: ε se compara con √v̂, no con el segundo momento.
9. Visual y código: `LRShiftWithWidth` no marca los puntos medidos ni la dispersión entre semillas (que la línea 18 pide informar); `FeatureUpdateScale` fija los pasos [1, 20, …, 100] en el código y con el JSON completo (lectura cada 50 pasos) dejarían de existir; a 390 px las etiquetas «Medida» y «Referencia» se parten y quedan desalineadas.

**Sin verificar:** el factor √max(1, m/n) en el repositorio de Jordan (su post no lo muestra).
