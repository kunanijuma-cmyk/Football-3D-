import * as THREE from 'three';

interface AnimationParts {
  legs: THREE.Mesh[];
  arms: THREE.Mesh[];
}

/** Lightweight procedural locomotion for mobile-friendly player rigs. */
export class PlayerAnimator {
  update(player: THREE.Group, speed: number, elapsed: number): void {
    const parts = player.userData.animationParts as AnimationParts | undefined;
    if (!parts) return;
    const intensity = THREE.MathUtils.clamp(speed / 7.5, 0, 1);
    const stride = Math.sin(elapsed * (8 + intensity * 5)) * intensity * 0.62;
    const armSwing = Math.sin(elapsed * (8 + intensity * 5) + Math.PI) * intensity * 0.42;
    if (parts.legs.length >= 2) {
      parts.legs[0].rotation.x = stride;
      parts.legs[1].rotation.x = -stride;
    }
    if (parts.arms.length >= 2) {
      parts.arms[0].rotation.x = armSwing;
      parts.arms[1].rotation.x = -armSwing;
    }
    player.position.y = intensity > 0.1 ? Math.abs(Math.sin(elapsed * 10)) * 0.045 * intensity : 0;
  }
}
