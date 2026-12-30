/** Stały krok z akumulatorem. Po długim przestoju nadrabia najwyżej maxCatchUp kroków, resztę porzuca. */
export function startLoop(stepMs: number, maxCatchUp: number, step: () => void): () => void {
  let next = performance.now() + stepMs;
  let timer: NodeJS.Timeout;
  const run = (): void => {
    for (let n = 0; performance.now() >= next && n < maxCatchUp; n++) {
      next += stepMs;
      step();
    }
    const now = performance.now();
    if (now >= next) next = now + stepMs;
    timer = setTimeout(run, Math.max(0, next - now));
  };
  timer = setTimeout(run, stepMs);
  return () => clearTimeout(timer);
}
