import * as THREE from 'three';

/**
 * Lightweight deterministic ball simulation for the current Three.js game.
 * This is an arcade-friendly rigid-body approximation, not a full solver.
 */
export class BallPhysics {
  readonly velocity = new THREE.Vector3();
  private readonly radius: number;
  private readonly gravity = 18;
  private readonly groundRestitution = 0.38;
  private readonly rollingFriction = 2.1;
  private verticalVelocity = 0;

  constructor(
    private readonly ball: THREE.Mesh,
    radius = 0.38,
  ) {
    this.radius = radius;
    this.ball.position.y = radius;
  }

  kick(direction: THREE.Vector3, power: number, lift = 0.12): void {
    const normalized = direction.clone();
    normalized.y = 0;
    if (normalized.lengthSq() === 0) normalized.set(0, 0, -1);
    normalized.normalize();

    this.velocity.addScaledVector(normalized, power);
    this.verticalVelocity = Math.max(this.verticalVelocity, power * lift);
  }

  setPosition(position: THREE.Vector3): void {
    this.ball.position.copy(position);
    this.ball.position.y = Math.max(this.radius, this.ball.position.y);
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
  }

  update(delta: number): void {
    this.verticalVelocity -= this.gravity * delta;
    this.ball.position.y += this.verticalVelocity * delta;

    if (this.ball.position.y <= this.radius) {
      this.ball.position.y = this.radius;
      if (Math.abs(this.verticalVelocity) > 1.15) {
        this.verticalVelocity = -this.verticalVelocity * this.groundRestitution;
      } else {
        this.verticalVelocity = 0;
      }
    }

    this.ball.position.addScaledVector(this.velocity, delta);

    const speed = this.velocity.length();
    if (speed > 0) {
      const nextSpeed = Math.max(0, speed - this.rollingFriction * delta);
      this.velocity.multiplyScalar(nextSpeed / speed);
    }

    // Roll the visual sphere in the direction of travel.
    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizontalSpeed > 0.001) {
      const axis = new THREE.Vector3(this.velocity.z, 0, -this.velocity.x).normalize();
      this.ball.rotateOnWorldAxis(axis, (horizontalSpeed * delta) / this.radius);
    }
  }

  clampToPitch(minX: number, maxX: number, minZ: number, maxZ: number): void {
    if (this.ball.position.x < minX || this.ball.position.x > maxX) {
      this.ball.position.x = THREE.MathUtils.clamp(this.ball.position.x, minX, maxX);
      this.velocity.x *= -0.35;
    }
    if (this.ball.position.z < minZ || this.ball.position.z > maxZ) {
      this.ball.position.z = THREE.MathUtils.clamp(this.ball.position.z, minZ, maxZ);
      this.velocity.z *= -0.35;
    }
  }

  get isMoving(): boolean {
    return this.velocity.lengthSq() > 0.04 || Math.abs(this.verticalVelocity) > 0.2;
  }
}
