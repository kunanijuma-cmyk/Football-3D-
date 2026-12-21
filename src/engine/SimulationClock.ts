/**
 * Fixed-step simulation clock.
 * Rendering can run at a variable frame rate while gameplay advances
 * in predictable increments.
 */
export class SimulationClock {
  private accumulator = 0;
  private readonly fixedStep: number;
  private readonly maxFrameDelta: number;
  private readonly maxSubSteps: number;

  constructor(fixedStep = 1 / 60, maxFrameDelta = 0.1, maxSubSteps = 5) {
    this.fixedStep = fixedStep;
    this.maxFrameDelta = maxFrameDelta;
    this.maxSubSteps = maxSubSteps;
  }

  advance(frameDelta: number, update: (delta: number) => void): void {
    const safeDelta = Math.max(0, Math.min(frameDelta, this.maxFrameDelta));
    this.accumulator += safeDelta;

    let steps = 0;
    while (this.accumulator >= this.fixedStep && steps < this.maxSubSteps) {
      update(this.fixedStep);
      this.accumulator -= this.fixedStep;
      steps += 1;
    }

    // Drop excessive backlog after a long pause to avoid a spiral of death.
    if (steps === this.maxSubSteps && this.accumulator >= this.fixedStep) {
      this.accumulator = 0;
    }
  }

  reset(): void {
    this.accumulator = 0;
  }
}
