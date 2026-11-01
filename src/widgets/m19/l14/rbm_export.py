"""Tras entrenar PCD, construye cadenas Gibbs reproducibles para la figura."""
model = digit_models['PCD']
persistent = digit_buffers['PCD']
random_start = (np.random.default_rng(1423).random(64) < 0.5).astype(float)
initials = [('test', digit_test[0], int(test_ids[0]), int(digits.target[test_ids[0]])),
            ('persistente', persistent[0], None, None),
            ('ruido binario', random_start, None, None)]
chains = []
for chain_index, (name, initial, test_index, label) in enumerate(initials):
    seed = 1430 + chain_index
    chain_rng = np.random.default_rng(seed)
    v = initial.copy()
    visible_states = [v.astype(int).tolist()]
    hidden_states = []
    for _ in range(80):
        h = (chain_rng.random(32) < model.hidden_prob(v[None])[0]).astype(float)
        v = (chain_rng.random(64) < model.visible_prob(h[None])[0]).astype(float)
        hidden_states.append(h.astype(int).tolist())
        visible_states.append(v.astype(int).tolist())
    chains.append({'name': name, 'seed': seed, 'test_index': test_index, 'label': label,
                   'initial_visible': visible_states[0], 'visible': visible_states,
                   'hidden': hidden_states})

print('Filtro de la primera unidad oculta: + peso positivo, − negativo')
for row in model.W[:, 0].reshape(8, 8):
    print(''.join('+' if value >= 0 else '-' for value in row))
print('Último estado de la cadena inicializada en test:')
for row in np.array(chains[0]['visible'][-1]).reshape(8, 8):
    print(''.join('#' if value else '.' for value in row))

EXPORT = {'schema': 1, 'source': 'sklearn.datasets.load_digits', 'pixels': '8×8, 0 a 16',
          'binarization': 'valor >= 8', 'train_count': len(digit_train), 'test_count': len(digit_test),
          'split_seed': 1411, 'visible_count': 64, 'hidden_count': 32,
          'method': 'PCD', 'epochs': 10, 'batch_size': 64, 'learning_rate': 0.08,
          'init_seed': 1420, 'order_seed': 1421, 'chain_seed': 1422,
          'W': model.W.tolist(), 'visible_bias': model.visible_bias.tolist(),
          'hidden_bias': model.hidden_bias.tolist(), 'chains': chains,
          'small_results': small_results, 'digit_results': digit_results}
