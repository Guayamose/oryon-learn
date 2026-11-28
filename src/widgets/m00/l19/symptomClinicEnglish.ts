// English reader-facing text for the eight unchanged diagnostic cases.
export const CASES_EN = [
  {
    title: 'The loss does not move', story: 'Adam with lr $10^{-3}$, 600 steps. Both losses start at 2.30 and stay there.',
    diag: [
      { text: 'The learning rate is too low.', note: 'A low lr makes loss fall slowly, but it still falls. Here it does not even reach $H(Y) = 2.00$, which only requires moving the last-layer bias.' },
      { text: 'Parameters are not updated: the optimizer was created before rebuilding the model.', note: 'Correct. The plateau is exactly $\\log 10$: the model has not even learned class frequencies. No parameter changes.' },
      { text: 'Labels are misaligned with inputs.', note: 'With misaligned labels the model can still learn the class distribution and fall to $H(Y) = 2.00$. This one does not.' },
      { text: 'Overfitting.', note: 'Overfitting separates training and validation. Here both curves are equally flat.' },
    ],
    test: [
      { text: 'Copy parameters, take a step, and check whether any changed (or inspect the update ratio).', note: 'Correct: an exactly zero $\\norm{\\Delta\\mat{W}}/\\norm{\\mat{W}}$ ratio in every layer confirms it in one step.' },
      { text: 'Sweep ten learning rates.', note: 'That tunes hyperparameters before sanity checks. No lr repairs an optimizer pointing to other tensors.' },
      { text: 'Train three times as many epochs.', note: 'Six hundred steps without moving a thousandth is not slow learning.' },
    ], explain: 'An optimizer holds references to the tensors passed when it was constructed. If the model is rebuilt or a layer replaced afterward, new tensors receive gradients but nobody updates them. The corrected curve creates the optimizer after the model.', fixedLabel: 'optimizer created after model',
  },
  {
    title: 'Falls a little and stalls', story: 'It promptly falls from 2.30 to 2.00 and goes no lower, in training or validation.',
    diag: [
      { text: 'The model cannot see the input: it only learns class frequencies.', note: 'Correct. The plateau matches $H(Y) = 2.00$, the best constant predictor loss. A model whose output does not depend on $\\vb{x}$ reaches it.' },
      { text: 'The learning rate is too high.', note: 'A high lr produces oscillations or divergence, not a smooth plateau at this precise value.' },
      { text: 'Insufficient capacity.', note: 'A linear model already falls well below 2.00 on these data. The $H(Y)$ plateau signals constant output.' },
      { text: 'Parameters are not updated.', note: 'Then it would stay at $\\log 10 = 2.30$. It fell to 2.00: something is training, the output bias.' },
    ],
    test: [
      { text: 'Train with zero input: the same curve means the model ignores $\\vb{x}$. Then inspect the batch immediately before the model.', note: 'Correct. The curves match, and the batch reveals the bug: the Dataset returns a preallocated buffer that is never filled.' },
      { text: 'Add layers.', note: 'More capacity cannot help if the input carries no information.' },
      { text: 'Reduce the learning rate.', note: 'The curve is already smooth; step size is not the problem.' },
    ], explain: 'A constant predictor has minimum loss $H(Y)$, attained by predicting class frequencies. A plateau there means output does not depend on input: zeros, input disconnected from the graph, or normalization crushing it.', fixedLabel: 'Dataset returns actual data',
  },
  {
    title: 'Training falls, validation does not', story: 'Training gradually drops below 2.00; validation remains above 2.00 and rises.',
    diag: [
      { text: 'Training labels are misaligned with inputs.', note: 'Correct. Random $(\\vb{x}, y)$ pairs can only be memorized: training slowly falls below $H(Y)$ while correctly labeled validation never does and worsens as confidence grows.' },
      { text: 'Overfitting from excess capacity.', note: 'With overfitting validation first falls substantially, then rises. Here it never falls below $H(Y)$: nothing generalizable was learned.' },
      { text: 'Validation comes from another distribution.', note: 'That would not explain training dragging near $H(Y)$: with correct labels it falls below 0.6 in 200 steps.' },
      { text: 'Validation is missing model.eval().', note: 'Dropout during validation adds noise and some bias but does not prevent learning.' },
    ],
    test: [
      { text: 'Inspect $(\\vb{x}, y)$ pairs from the training loader: decode them or fit a simple model such as k-nearest neighbors.', note: 'Correct. k-nearest neighbors on training pairs does not beat class frequency; on validation pairs it does.' },
      { text: 'Overfit one batch.', note: 'It would pass: even a batch with random labels can be memorized. This check does not detect mismatched data.' },
      { text: 'Add dropout.', note: 'That slows memorization, but validation remains at $H(Y)$.' },
    ], explain: 'In the planted case, training labels are shifted one position relative to inputs, as when $\\mat{X}$ and $\\vb{y}$ are shuffled separately or files and labels sorted differently.', fixedLabel: 'aligned labels',
  },
  {
    title: 'Falls and then explodes', story: 'SGD with momentum 0.9 and lr $2\\cdot 10^{-3}$. It falls for an epoch, then oscillates increasingly and ends above 10.',
    diag: [
      { text: 'The learning rate is too high.', note: 'An excessive lr diverges in the first steps. Here the effective step grows with time: it falls well before exploding.' },
      { text: 'optimizer.zero_grad() is missing: gradients accumulate.', note: 'Correct. The gradient used at step $t$ sums all previous gradients, and the step grows with $t$ until no lr is stable.' },
      { text: 'Gradients vanish.', note: 'A vanishing gradient causes a plateau, not an explosion.' },
      { text: 'A NaN in the data.', note: 'A NaN would abruptly make loss NaN, not gradually increase it.' },
    ],
    test: [
      { text: 'Log gradient norm each step and check p.grad is None (or zero) immediately after zero_grad.', note: 'Correct. Gradient norm grows from the first steps, long before loss explodes, and p.grad never clears.' },
      { text: 'Reduce lr tenfold.', note: 'That delays the explosion without removing it: the step still grows with $t$.' },
      { text: 'Add clip_grad_norm_.', note: 'That hides the symptom: the clipped gradient still points along the sum of past gradients, not the current one.' },
    ], explain: '`loss.backward()` adds into `.grad`; `zero_grad()` empties it. Without it, step $t$ uses $\\sum_{s \\le t} \\vb{g}_s$, amplified by momentum. The corrected curve is the same SGD with `zero_grad()`.', fixedLabel: 'with zero_grad()',
  },
  {
    title: 'Validation below training', story: 'Dropout 0.7. Validation loss is about 0.12 below training loss for almost the entire run.',
    diag: [
      { text: 'Data leakage: validation includes training examples.', note: 'Leakage would bring validation closer to training, but not systematically below it.' },
      { text: 'Not a bug: dropout only acts during training, and training loss is averaged while the model improves.', note: 'Correct. The losses are measured under different conditions: one with dropout and averaged over earlier steps, the other in eval mode at the end.' },
      { text: 'Validation is missing model.eval().', note: 'Without eval, validation would also have dropout and be worse, not better.' },
      { text: 'The learning rate is too low.', note: 'The lr affects speed, not which curve lies above the other.' },
    ],
    test: [
      { text: 'Evaluate the training set in eval mode using the same code as validation.', note: 'Correct. Measured that way, training loss is below validation loss, as expected.' },
      { text: 'Remove dropout.', note: 'That changes the model to explain a measurement. First measure both losses under the same conditions.' },
      { text: 'Shuffle validation.', note: 'Order does not change a mean over the entire set.' },
    ], explain: 'Before diagnosing, compare comparable quantities. The “corrected” curve does not change training: it measures training-set loss in eval mode, below validation with a normal generalization gap.', fixedLabel: 'training measured in eval mode',
  },
  {
    title: 'Starts extremely high', story: 'Mean training loss in the first five steps is 8.9 (validation measured afterward is 3.6), while $\\log 10 = 2.30$.',
    diag: [
      { text: 'Inputs are not normalized: their scale is in the tens and initial logits are enormous.', note: 'Correct. Initial logits have standard deviation of several units, versus 0.1 with standardized input, and the initial prediction is very confident and wrong.' },
      { text: 'The learning rate is too high.', note: 'Initial loss is measured before the first step: lr cannot influence it.' },
      { text: 'Classes are imbalanced.', note: 'Imbalance lowers achievable loss, $H(Y) < \\log K$; it does not increase initial loss.' },
      { text: "The loss uses reduction='sum'.", note: 'With sum, initial loss would be around 60 times $\\log 10$, about 138, and would not approach 0.5 afterward.' },
    ],
    test: [
      { text: 'Compute loss before the first step and compare with $\\log 10$; inspect mean and standard deviation of $\\vb{x}$ and logits in the first batch.', note: 'Correct. This first sanity check costs one forward pass.' },
      { text: 'Train longer: it is already falling.', note: 'It falls, but the first hundreds of steps undo scale rather than learn, and the final result is worse: 0.64 versus 0.57 validation.' },
      { text: 'Add weight decay.', note: 'That does not address the cause in the data.' },
    ], explain: 'The hockey-stick curve is typical: a huge initial fall that corrects scale rather than learning. Standardized input starts at $\\log 10$ and reaches a lower loss.', fixedLabel: 'standardized input',
  },
  {
    title: 'Sawtooth pattern', story: 'Training loss oscillates with a period of exactly 50 steps, the length of an epoch.',
    diag: [
      { text: 'The scheduler raises and lowers lr.', note: 'A cyclical schedule has its own period. Here lr is constant and the period is the epoch.' },
      { text: 'Data are sorted by class and not shuffled: each epoch segment sees one class.', note: 'Correct. At each new class the model, adapted to the previous one, initially fails badly then adapts. The final model is biased toward the last classes seen.' },
      { text: 'Normal minibatch noise.', note: 'Minibatch noise has no period. This pattern repeats every epoch.' },
      { text: 'BatchNorm with small batches.', note: 'This model has no batch normalization, and its noise would not be periodic either.' },
    ],
    test: [
      { text: 'Print class histograms for the first batches of an epoch.', note: 'Correct. Almost every batch contains one class; only batches at a class boundary contain two.' },
      { text: 'Lower the learning rate.', note: 'It would smooth the teeth, but the model would still forget what it has not seen recently.' },
      { text: 'Use larger batches.', note: 'As long as batches are taken in order, they still contain one or two classes.' },
    ], explain: 'The planted case is a DataLoader with `shuffle=False` on label-sorted data. With `shuffle=True`, oscillations disappear.', fixedLabel: 'shuffle=True',
  },
  {
    title: 'A suspicious floor', story: 'Loss falls to 1.7 and drags; it never drops below 1.46 however long training runs.',
    diag: [
      { text: 'Softmax is applied before CrossEntropyLoss, which already includes it.', note: 'Correct. With probabilities in $[0, 1]$ as logits, minimum possible loss is $\\log(e + 9) - 1 = 1.46$, and gradients are tiny.' },
      { text: 'Insufficient capacity.', note: 'Insufficient capacity stabilizes loss, but not at a value depending only on $K$.' },
      { text: 'Labels are noisy.', note: 'Label noise increases final loss, but here accuracy could be good while loss still gets stuck.' },
      { text: 'The learning rate is too low.', note: 'A higher lr would reach the same 1.46 floor faster.' },
    ],
    test: [
      { text: 'Check the model output does not sum to 1 per row and compute loss for a perfect prediction: it should be near 0.', note: 'Correct. With the bug, a perfect prediction gives 1.46.' },
      { text: 'Train on more data.', note: 'The floor is a property of the loss, not the data.' },
      { text: 'Switch from Adam to SGD.', note: 'The floor is the same with any optimizer.' },
    ], explain: '`F.cross_entropy` expects logits and applies `log_softmax` internally. Given probabilities, it computes cross-entropy of $\\softmax(\\vb{p})$, which with $p_y = 1$ and the rest 0 equals $\\log(e + K - 1) - 1$.', fixedLabel: 'logits to loss',
  },
];
