"""Carga dígitos y compara CD y PCD con NLL exacta en 6 visibles."""
from sklearn.datasets import load_digits

digits = load_digits()
binary_digits = (digits.data >= 8).astype(float)
split = np.random.default_rng(1411).permutation(len(binary_digits))
train_ids, test_ids = split[:1437], split[1437:]
digit_train, digit_test = binary_digits[train_ids], binary_digits[test_ids]
print(f'Dígitos binarios: {len(digit_train)} train y {len(digit_test)} test; umbral ≥8 de 16')

# Seis píxeles centrales, modelo exactamente normalizable y test separado.
six_pixels = np.array([18, 19, 20, 26, 27, 28])
small_train = digit_train[:512, six_pixels]
small_test = digit_test[:256, six_pixels]
small_results = {}
for method in ('CD-1', 'CD-10', 'PCD'):
    small_model, _, small_trace = train_rbm(small_train, small_test, method,
        epochs=20, batch_size=64, learning_rate=0.08, init_seed=1412, order_seed=1413, chain_seed=1414)
    small_results[method] = {'test_nll_initial': small_trace[0], 'test_nll_final': small_trace[-1],
                             'test_nll_epochs': small_trace}
    print(f'{method}, 6 visibles: NLL exacta test {small_trace[0]:.5f} → {small_trace[-1]:.5f} nats')

digit_results = {}
digit_models = {}
digit_buffers = {}


def run_digit(method):
    model, buffer, trace = train_rbm(digit_train, digit_test, method,
        epochs=10, batch_size=64, learning_rate=0.08, init_seed=1420, order_seed=1421, chain_seed=1422)
    digit_models[method], digit_buffers[method] = model, buffer
    digit_results[method] = {'test_reconstruction_bce_initial': trace[0],
                             'test_reconstruction_bce_final': trace[-1],
                             'test_reconstruction_bce_epochs': trace}
    print(f'{method}, 64 visibles: BCE de reconstrucción de campo medio en test '
          f'{trace[0]:.5f} → {trace[-1]:.5f} por píxel')
