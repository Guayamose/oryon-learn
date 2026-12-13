/** Presentation-only quantities; the trajectory is integrated separately. */
export function oscillatorPresentation(c: number, k: number, omega: number, force: number) {
  const difference = k - omega * omega;
  const naturalFrequency = Math.sqrt(k);
  if (c === 0) {
    // Resonance is exact for the represented input values, not a visual band.
    if (difference === 0) return { kind: 'undamped-resonance' as const, amplitude: null, resonanceFrequency: naturalFrequency, peakAmplitude: null };
    return { kind: 'undamped-off-resonance' as const, amplitude: force / Math.abs(difference), resonanceFrequency: naturalFrequency, peakAmplitude: null };
  }
  const resonanceFrequency = c * c < 2 * k ? Math.sqrt(k - c * c / 2) : null;
  return {
    kind: 'damped' as const,
    amplitude: force / Math.hypot(difference, c * omega),
    resonanceFrequency,
    peakAmplitude: resonanceFrequency === null ? null : force / (c * Math.sqrt(k - c * c / 4)),
  };
}
