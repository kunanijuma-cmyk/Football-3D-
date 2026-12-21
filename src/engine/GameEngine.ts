import { SimulationClock } from './SimulationClock';

/**
 * Small coordinator for fixed-step gameplay updates.
 * Three.js rendering remains owned by the React scene.
 */
export class GameEngine {
  private readonly clock = new SimulationClock();

  update(frameDelta: number, simulate: (delta: number) => void): void {
    this.clock.advance(frameDelta, simulate);
  }

  reset(): void {
    this.clock.reset();
  }
}
