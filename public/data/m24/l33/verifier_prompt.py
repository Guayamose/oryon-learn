"""Pregunta común de calibración y despliegue, fijada por protocolo."""
def verifier_question(goal,paired_reference=False):
    if goal not in ('azul','naranja'):raise ValueError('Meta desconocida')
    color='blue' if goal=='azul' else 'orange'
    if paired_reference:
        return (f'The left panel REFERENCE shows the blue and yellow-orange T targets with the movable object hidden. '
                f'The right panel CURRENT shows the light cyan T-shaped object. Is the light cyan T almost completely '
                f'covering the {color} target in both position and orientation? Answer yes or no.')
    return (f'The image shows a light cyan T-shaped object and two T-shaped target markings, one blue and one yellow-orange. '
            f'Is the light cyan T positioned on top of the {color} target? Answer yes or no.')
