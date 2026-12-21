import * as THREE from 'three';

export interface PlayerMovementInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
}

/**
 * Acceleration-based ground movement. Speeds are in world units per second.
 * The player group is rotated so its forward direction (-Z locally) follows
 * the current movement direction.
 */
export class PlayerMovement {
  private readonly velocity = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly acceleration = 18;
  private readonly normalSpeed = 5.2;
  private readonly sprintSpeed = 7.4;
  private readonly drag = 11;
  private readonly turnRate = 9;

  update(
    player: THREE.Group,
    input: PlayerMovementInput,
    delta: number,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  ): THREE.Vector3 {
    this.desired.set(
      Number(input.right) - Number(input.left),
      0,
      Number(input.down) - Number(input.up),
    );

    if (this.desired.lengthSq() > 0) {
      this.desired.normalize().multiplyScalar(input.sprint ? this.sprintSpeed : this.normalSpeed);
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, this.desired.x, this.acceleration / 4, delta);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, this.desired.z, this.acceleration / 4, delta);

      const targetYaw = Math.atan2(-this.desired.x, -this.desired.z);
      const angleDifference = THREE.MathUtils.euclideanModulo(
        targetYaw - player.rotation.y + Math.PI,
        Math.PI * 2,
      ) - Math.PI;
      player.rotation.y += angleDifference * (1 - Math.exp(-this.turnRate * delta));
    } else {
      const decay = Math.exp(-this.drag * delta);
      this.velocity.x *= decay;
      this.velocity.z *= decay;
    }

    player.position.x = THREE.MathUtils.clamp(
      player.position.x + this.velocity.x * delta,
      bounds.minX,
      bounds.maxX,
    );
    player.position.z = THREE.MathUtils.clamp(
      player.position.z + this.velocity.z * delta,
      bounds.minZ,
      bounds.maxZ,
    );

    if (player.position.x === bounds.minX || player.position.x === bounds.maxX) this.velocity.x = 0;
    if (player.position.z === bounds.minZ || player.position.z === bounds.maxZ) this.velocity.z = 0;

    return this.velocity.clone();
  }

  getVelocity(): THREE.Vector3 {
    return this.velocity.clone();
  }

  reset(): void {
    this.velocity.set(0, 0, 0);
    this.desired.set(0, 0, 0);
  }
}
