"""Validador STRIPS y ejecutor DAG para tareas autocontenidas."""
from concurrent.futures import ThreadPoolExecutor


def validate_plan(initial, goal, plan):
    """Usa la interfaz Accion de m10-l20: pre, add, dele y nombre."""
    state = set(initial)
    for index, action in enumerate(plan):
        missing = set(action.pre) - state
        if missing:
            return {'valid': False, 'index': index, 'action': action.nombre,
                    'missing': sorted(missing), 'state': state}
        state = (state - set(action.dele)) | set(action.add)
    missing_goal = set(goal) - state
    return {'valid': not missing_goal, 'index': len(plan), 'action': None,
            'missing': sorted(missing_goal), 'state': state}


def execute_dag(plan, run_task, workers=4):
    """plan: diccionario id -> lista de dependencias. Devuelve estados y valores.

    Cada tarea recibe (id, resultados de dependencias). Se ejecutan al mismo
    tiempo tareas listas, y un fallo bloquea solo descendientes. Se comprueba
    todo el grafo antes de lanzar trabajo, para no dejar efectos ante ciclos.
    """
    if workers < 1:
        raise ValueError('workers must be positive')
    names = list(plan)
    if any(not isinstance(v, (list, tuple)) or len(v) != len(set(v)) for v in plan.values()):
        raise ValueError('dependencies must be distinct lists')
    if any(dep not in plan for deps in plan.values() for dep in deps):
        raise ValueError('unknown dependency')
    seen = set()
    while len(seen) < len(names):
        ready = [n for n in names if n not in seen and set(plan[n]) <= seen]
        if not ready:
            raise ValueError('cycle')
        seen.update(ready)
    status, values, errors = {}, {}, {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        while len(status) < len(names):
            ready = [n for n in names if n not in status and all(d in status for d in plan[n])]
            for n in ready:
                if any(status[d] != 'ok' for d in plan[n]):
                    status[n] = 'blocked'
            launch = [n for n in ready if n not in status]
            futures = {n: pool.submit(run_task, n, {d: values[d] for d in plan[n]}) for n in launch}
            for n, future in futures.items():
                try:
                    values[n] = future.result()
                    status[n] = 'ok'
                except Exception as exc:
                    status[n] = 'failed'
                    errors[n] = type(exc).__name__
    return {'status': status, 'values': values, 'errors': errors,
            'replan': [n for n in names if status[n] != 'ok']}
