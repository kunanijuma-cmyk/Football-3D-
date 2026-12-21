import * as THREE from 'three';
import type { MatchPlayer, TeamSide } from './MatchTypes';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class TeamAI {
  update(players: MatchPlayer[], ball: THREE.Vector3, owner: MatchPlayer | null, controlledId: string, delta: number): void {
    for (const player of players) {
      if (player.id === controlledId) continue;
      const attacking = owner?.team === player.team;
      const defending = owner !== null && owner.team !== player.team;
      const side = player.team === 0 ? 1 : -1;
      const home = player.home;
      const target = home.clone();

      if (attacking) {
        const forward = side * (owner!.mesh.position.z - home.z);
        target.z += side * clamp(forward * 0.28, -7, 12);
        target.x += clamp((ball.x - home.x) * 0.18, -8, 8);
        if (player.role === 'ST' || player.role === 'LW' || player.role === 'RW') {
          target.z -= side * 5;
          target.x += (ball.x - home.x) * 0.12;
        }
      } else if (defending) {
        const distanceToBall = player.mesh.position.distanceTo(ball);
        if (distanceToBall < 18 || player.role === 'DM' || player.role === 'CB') {
          target.lerp(new THREE.Vector3(ball.x * 0.48, 0, ball.z * 0.48), 0.55);
        }
        if (player.role === 'GK') {
          target.x = clamp(ball.x * 0.35, -5.5, 5.5);
          target.z = side * 34;
        }
      } else {
        target.lerp(ball, player.role === 'ST' ? 0.12 : 0.035);
      }

      target.x = clamp(target.x, -51, 51);
      target.z = clamp(target.z, -34, 34);
      const offset = target.sub(player.mesh.position);
      const distance = offset.length();
      if (distance < 0.22) {
        player.velocity.multiplyScalar(Math.exp(-8 * delta));
      } else {
        offset.normalize();
        const speed = player.maxSpeed * (distance > 8 ? 0.9 : 0.68);
        const desired = offset.multiplyScalar(speed);
        player.velocity.lerp(desired, 1 - Math.exp(5.5 * delta));
      }
      player.mesh.position.addScaledVector(player.velocity, delta);
      player.mesh.position.x = clamp(player.mesh.position.x, -53, 53);
      player.mesh.position.z = clamp(player.mesh.position.z, -35, 35);
      if (player.velocity.lengthSq() > 0.08) {
        const yaw = Math.atan2(-player.velocity.x, -player.velocity.z);
        let diff = ((yaw - player.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        player.mesh.rotation.y += diff * (1 - Math.exp(-8 * delta));
      }
      player.stamina = Math.max(0, player.stamina - delta * (player.velocity.length() > 5 ? 0.018 : 0.003));
    }
  }
}
