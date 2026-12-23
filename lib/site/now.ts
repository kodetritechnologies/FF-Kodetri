/** The time of the current request. Kept outside components so rendering stays pure. */
export function requestNow(): Date {
  return new Date();
}
