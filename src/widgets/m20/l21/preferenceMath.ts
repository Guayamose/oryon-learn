export type Method = 'dpo' | 'ipo' | 'simpo' | 'slic' | 'orpo';
export const methods: Method[] = ['dpo', 'ipo', 'simpo', 'slic', 'orpo'];
export function sigmoid(x: number) { return x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)); }
export function softplus(x: number) { return Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x))); }
export function objective(method: Method, x: number, beta: number, tau: number, gamma: number, anchor = -2) {
  if (method === 'dpo') return { loss: softplus(-beta*x), derivative: -beta*sigmoid(-beta*x) };
  if (method === 'ipo') { const d = x-1/(2*tau); return { loss: d*d, derivative: 2*d }; }
  if (method === 'simpo') return { loss: softplus(gamma-beta*x), derivative: -beta*sigmoid(gamma-beta*x) };
  if (method === 'slic') return { loss: Math.max(0, gamma-x), derivative: x < gamma ? -1 : 0 };
  // ORPO solo como función de x al fijar log P(rechazada); ambas medias deben ser negativas.
  const chosen = anchor+x;
  if (chosen >= 0 || anchor >= 0) throw new Error('ORPO requiere log medias negativas');
  const odds = (logp: number) => logp - Math.log(-Math.expm1(logp));
  const difference = odds(chosen) - odds(anchor);
  return { loss: softplus(-difference), derivative: -sigmoid(-difference)/(-Math.expm1(chosen)) };
}

export function rewardFit(n: number, penalty: number) {
  // BCE para n victorias, más penalty*d²/2, donde d es la diferencia de utilidad.
  if (n <= 0 || penalty <= 0) throw new Error('Los parámetros deben ser positivos');
  let low = 0, high = n/penalty;
  for (let i = 0; i < 100; i++) {
    const mid = (low+high)/2;
    if (penalty*mid - n*sigmoid(-mid) > 0) high = mid; else low = mid;
  }
  return (low+high)/2;
}
export function binaryExperiment(beta: number, tau: number, n: number, penalty: number, steps = 200) {
  // Referencia uniforme; actualizaciones GD sobre el logit θ por 0,1.
  let dpo = 0, ipo = 0;
  const rewardGap = rewardFit(n, penalty), rlhfRejected = sigmoid(-rewardGap/beta);
  const rows = Array.from({ length: steps+1 }, (_, step) => {
    const row = { step, dpoRejected: sigmoid(-dpo), ipoRejected: sigmoid(-ipo), dpoLogit: dpo, ipoLogit: ipo };
    dpo -= .1*objective('dpo', dpo, beta, tau, 0).derivative;
    ipo -= .1*objective('ipo', ipo, beta, tau, 0).derivative;
    return row;
  });
  return { rows, rewardGap, rlhfRejected, ipoLimit: sigmoid(-1/(2*tau)) };
}
