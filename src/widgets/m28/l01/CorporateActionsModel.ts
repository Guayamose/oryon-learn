export type PricePoint = { day: number; raw: number; splitAdjustedBase100: number; wealth: number; shares: number };
export type CorporateEvent = { day: number; dividend: number; beforeSplit: number; rawAfter: number; sharesBefore: number; sharesAfter: number; wealthBefore: number; wealthAfter: number };

export function visibleCorporatePrice(point: PricePoint, adjusted: boolean): number {
  return adjusted ? point.splitAdjustedBase100 : point.raw;
}

/** Precio teórico, desdoblamiento 2:1 y reinversión íntegra, sin costes. */
export function corporateActions(): { points: PricePoint[]; events: CorporateEvent[] } {
  let price = 100;
  let shares = 1;
  const points: PricePoint[] = [{ day: 0, raw: price, splitAdjustedBase100: price, wealth: price * shares, shares }];
  const events: CorporateEvent[] = [];
  for (let day = 1; day <= 252; day++) {
    const beforeDividend = price * 1.0004;
    const sharesBefore = shares;
    const dividend = day % 63 === 0 ? (day <= 126 ? 0.5 : 0.25) : 0;
    price = beforeDividend - dividend;
    const beforeSplit = price;
    if (day === 126) {
      price /= 2;
      shares *= 2;
    }
    if (dividend) {
      shares += sharesBefore * dividend / price;
      events.push({ day, dividend, beforeSplit, rawAfter: price, sharesBefore, sharesAfter: shares,
        wealthBefore: sharesBefore * beforeDividend, wealthAfter: shares * price });
    }
    points.push({ day, raw: price, splitAdjustedBase100: price * (day < 126 ? 1 : 2), wealth: price * shares, shares });
  }
  return { points, events };
}
