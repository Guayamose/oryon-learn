"""Comprobaciones de gramática, capacidad y aislamiento de la reserva."""
from mini_funsearch import parse_expression, pack, excess, evolve, make_instances
from llm_mutator import limited_evaluation

if __name__ == '__main__':
    assert pack([.6, .4, .4], baseline='first') == 2
    assert pack([.4, .4, .6, .6], parse_expression('-r')) == 3
    for source in ['__import__("os")', 'r.__class__', 'r / x', '[r for r in range(10)]']:
        try:
            parse_expression(source)
        except (ValueError, SyntaxError):
            pass
        else:
            raise AssertionError(f'Expresión no permitida: {source}')
    assert 'tree' in limited_evaluation('x-r', seconds=10)
    assert 'error' in limited_evaluation('__import__("os")', seconds=10)
    assert limited_evaluation('x-r', seconds=.001).get('error') == 'Tiempo de evaluación agotado'
    train = make_instances(23, 12, 30, .1, .7)
    hold = make_instances(24, 12, 30, .2, .8)
    a, calls = evolve(train)
    b, _ = evolve(train)
    assert a == b and calls == 176
    print('Gramática, límites de proceso, empaquetado y selección reproducible: pasan')
    print('Excesos:', excess(a, train), excess(a, hold))
