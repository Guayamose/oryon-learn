# Revisión a fondo de m26-l30 (Claude, 02/11/2026)

**Veredicto: aceptable con arreglos, no publicable tal cual.** 11 problemas reales: 1 grave, 5 medios, 5 leves. Sin datos inventados ni cifras de papers falsas. El registro decía «Pendiente: nada».

**Comprobado y correcto:** cifras de DeepAR, N-BEATS, Zeng, Chronos, GIFT-Eval, Informer, Autoformer y TiRex contra el abstract o el HTML de arXiv; MASE, CRPS empírico, CRPS normal de ETS, cuadratura de TimesFM, orden de cuantiles, tests de los ejercicios de código y respuesta 1,6; GlobalVsLocal coincide con la ejecución corta; `benchmark-data.json` se reproduce desde los npz; ingenuo y ETS recalculados desde ETTh1 difieren como mucho en 1,3e-8. Capturas en claro, oscuro y 390 px sin fallos.

## Grave
1. **El DeepAR del laboratorio da resultados absurdos y la lección lo calla.** MASE de 4,80/4,74 en la ejecución corta y 5,06/4,74 en la completa, frente a 0,96/1,54 del ingenuo estacional. El error crece con el horizonte (de 2,6 a 7,0 veces el denominador entre h=1 y h=18) con sesgo creciente. El widget lo dibuja como un modelo más y sus barras aplastan la escala de las demás. El texto (líneas 18 y 93 a 95) no lo explica. Hay que arreglar el experimento o explicarlo con datos. Posible causa, sin probar: no recibe retardos estacionales ni covariables de calendario.

## Medios
2. **GlobalVsLocal no enseña lo que pide el diseño** («con poca historia el global gana»). Con los datos cortos ETS gana con las dos historias (0,595/0,614) y N-BEATS queda peor que el ingenuo (0,992/1,099). La ejecución completa sí lo muestra: con 24 meses N-BEATS gana a ETS (1,217 frente a 1,317) y con 96 pierde (1,315 frente a 1,297).
3. **En BenchmarkLeaderboard el ganador casi no cambia**, aunque el título diga «Una clasificación depende de la pregunta»: con los siete canales gana TimesFM en las 12 combinaciones de métrica y agregación, y en 127 de 144 contando subconjuntos. DLinear (1,579) y PatchTransformer (1,339) quedan peor que el ingenuo porque se entrenaron una época. En la ejecución completa sí cambia: DLinear gana en MASE (0,820), Chronos en CRPS (0,665), TimesFM en pinball (0,288).
4. **Objetivo 2 («reproducir y analizar por qué») sin cubrir:** las líneas 55 a 59 no dan las cifras del laboratorio DLinear/PatchTST, ni las tablas de Zeng o PatchTST, ni el argumento de Zeng.
5. **Partes del recorrido sin cubrir:** qué aprendieron M4 y M5 (línea 14, sin resultados); modelos entrenados con datos sintéticos (KernelSynth de Chronos); la sección de preguntas abiertas. Lag-Llama y TiRex solo se nombran y la sección de modelos fundacionales no da ninguna cifra.
6. **Ejercicios que no exigen razonar:** distractores absurdos en los dos Quiz (líneas 1114 y 1116); el primero no presenta el resumen de resultados que pide el diseño; `tokens-uniformes` no mide el error de reconstrucción que pide el diseño.

## Leves
7. Línea 65: la paráfrasis de la fuga en Chronos exagera; la nota 5 del paper concluye que el riesgo es «minimal».
8. Líneas 1271 a 1274: una celda de comprobación visible imprime «MASE: 1.6», la respuesta del NumericExercise.
9. El NumericExercise es mecánico (2/1,25) y la pista da el procedimiento.
10. Línea 29: $\mathcal H_t$ sin definir, y el lado derecho condiciona en covariables futuras $z_{\le t+h}$.
11. SeriesTokenization, modo parches: no dibuja los parches y el RMSE siempre vale 0; la gráfica no cambia con los deslizadores.

**Nota:** los widgets usan la ejecución corta del 1/11 (`.reports/codex/m26-l30/integrada*`); la lección no puede depender de `.reports/`, así que conviene comprobar que esos datos están en la carpeta de widgets y que el texto dice de qué ejecución salen.
