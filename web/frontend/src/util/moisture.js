// Moisture → discrete plant mood. Cutoffs derive from the server threshold T:
//   sad: m < T,  medium: T ≤ m < T+MEDIUM_BAND,  healthy: m ≥ T+MEDIUM_BAND
export const MEDIUM_BAND = 25;

export function moistureState(m, threshold) {
  if (typeof m !== 'number' || Number.isNaN(m)) return null;
  const t = typeof threshold === 'number' ? threshold : 30;
  if (m < t) return 'sad';
  if (m < t + MEDIUM_BAND) return 'medium';
  return 'healthy';
}
