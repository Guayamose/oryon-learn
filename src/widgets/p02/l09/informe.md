# Informe: asignación a NSW e ingresos de 1978

Pregunta: ¿Cuál es el efecto de la asignación a NSW sobre ingresos de 1978 en la submuestra masculina RE74? Datos públicos históricos: 185 tratados y 260 controles experimentales RE74, más 2490 controles PSID. Ingresos en dólares de 1978; resultados para esta muestra masculina seleccionada, no una promesa para otras poblaciones.

## Plan y procedencia

Este plan es **retrospectivo e instructivo**, creado después de conocer los datos; no es un prerregistro. SHA-256 del plan: `852eee00d865f63422a069981ce1d26e5150541880e170954010e6284d9d1261`. Desviaciones: Ninguna respecto a esta especificación retrospectiva; no es un registro previo independiente. Los datos originales se descargan del sitio de Dehejia y Wahba y se comprueban con hashes. Semilla 201; 200 de 200 réplicas completas; fallos 0. Versiones y hashes se incluyen en results.json.

## Estimaciones e incertidumbre

| Diseño | Estimación | Intervalo percentil 95 % |
|---|---:|---:|
| Diferencia experimental | 1794.34 | [582.48, 3052.63] |
| AIPW ATT con PSID | 2046.32 | [138.86, 4053.22] |
| AIPW menos experimental | 251.98 | [-1520.70, 1913.90] |

El bootstrap estratifica grupos y comparte en cada réplica la misma muestra de tratados entre diseños, preservando su dependencia. Reestima los modelos AIPW. Solo 200 réplicas limitan la precisión de los percentiles. La diferencia experimental apunta al efecto medio de asignación en la población elegible representada por la muestra; el ATT observacional apunta a tratados NSW bajo intercambio condicional y positividad. La comparación no convierte estos estimandos en idénticos; heterogeneidad y selección pueden separarlos.

## Diagnósticos y sensibilidad

El mínimo y máximo de la propensión estimada sin protección son 9.54e-27 y 0.935; el tamaño efectivo de controles ponderados es 42.64. El recorte exploratorio 0,05-0,95 retiene 177 tratados y 241 controles y produce AIPW 2478.79; cambia la población objetivo y no es una corrección garantizada.

El placebo de resultado previo (ingresos de 1975) en el experimento da 265.15, intervalo [-406.09, 795.24]. No rechazar una diferencia previa no confirma aleatorización ni ausencia de otros problemas. Un modelo OLS observacional auxiliar da 751.95, con valor de robustez al punto nulo 1.58 % bajo errores clásicos. Ese valor describe el OLS auxiliar y **no** cuantifica la robustez del ATT AIPW ni del efecto experimental.

## Conclusión y límites

Ambas estimaciones puntuales son positivas en esta ejecución. Sus intervalos y el intervalo de su diferencia describen incertidumbre muestral, no prueban acuerdo causal ni ausencia de sesgo. El diseño experimental requiere asignación válida, consistencia y seguimiento comparable; el observacional añade ausencia de confusión no medida y suficiente soporte, condiciones no verificadas por el ajuste. No se puede sostener con estos datos una conclusión para todos los programas de formación o todos los trabajadores.
