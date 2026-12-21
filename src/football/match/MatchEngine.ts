import * as THREE from 'three';
import { BallPhysics } from '../ball/BallPhysics';
import { TeamAI } from './TeamAI';
import type { MatchEvent, MatchInput, MatchPlayer, MatchSnapshot, TeamSide } from './MatchTypes';

const ZERO_INPUT: MatchInput = {
  moveX: 0, moveY: 0, sprint: false, passPressed: false,
  shootPressed: false, tacklePressed: false, switchPressed: false,
};

export class MatchEngine {
  private readonly ai = new TeamAI();
  private score: [number, number] = [0, 0];
  private elapsed = 0;
  private phase: MatchSnapshot['phase'] = 'playing';
  private owner: MatchPlayer | null = null;
  private controlledIndex = 10;
  private actionLock = 0;
  private goalPause = 0;
  private lastScoringTeam: TeamSide = 0;
  private cpuActionTimer = 0;
  private halfTimePlayed = false;
  private halfTimePause = 0;
  private lastInput: MatchInput = ZERO_INPUT;
  private events: MatchEvent[] = [];

  constructor(
    private readonly players: MatchPlayer[],
    private readonly ball: THREE.Mesh,
    private readonly ballPhysics: BallPhysics,
  ) {
    const first = players.find(p => p.team === 0 && p.role === 'ST') ?? players[10];
    this.controlledIndex = Math.max(0, players.indexOf(first));
    this.resetKickoff(0);
  }

  update(frameDelta: number, input: MatchInput = ZERO_INPUT): MatchSnapshot {
    const delta = Math.min(0.05, Math.max(0, frameDelta));
    this.events = [];
    this.actionLock = Math.max(0, this.actionLock - delta);

    if (this.phase === 'full-time') return this.snapshot();
    if (this.phase === 'half-time') {
      this.halfTimePause -= delta;
      if (this.halfTimePause <= 0) { this.phase = 'playing'; this.resetKickoff(1); }
      return this.snapshot();
    }
    if (this.phase === 'goal') {
      this.goalPause -= delta;
      if (this.goalPause <= 0) {
        this.phase = 'playing';
        this.resetKickoff(this.lastScoringTeam === 0 ? 1 : 0);
      }
      return this.snapshot();
    }

    this.elapsed += delta * 15;
    if (!this.halfTimePlayed && this.elapsed >= 45 * 60) {
      this.elapsed = 45 * 60;
      this.halfTimePlayed = true;
      this.phase = 'half-time';
      this.halfTimePause = 2.5;
      return this.snapshot();
    }
    if (this.elapsed >= 90 * 60) {
      this.elapsed = 90 * 60;
      this.phase = 'full-time';
      return this.snapshot();
    }

    const controlled = this.controlledPlayer;
    if (input.switchPressed && !this.lastInput.switchPressed) this.switchPlayer();
    const active = this.controlledPlayer;
    this.moveControlled(active, input, delta);

    if (this.owner && this.owner.team === 0 && this.owner.id === active.id) {
      if (input.passPressed && !this.lastInput.passPressed) this.pass(active);
      else if (input.shootPressed && !this.lastInput.shootPressed) this.shoot(active);
    } else if (input.tacklePressed && !this.lastInput.tacklePressed) {
      this.tryTackle(active);
    }

    this.ai.update(this.players, this.ball.position, this.owner, active.id, delta);
    this.resolvePlayerSpacing();
    this.updateCpuAttack(delta);
    this.updatePossession(delta);
    if (this.owner?.team === 1) this.selectNearestDefender();
    if (this.owner) this.attachBall(this.owner);
    else {
      this.ballPhysics.update(delta);
      if (!this.tryGoalkeeperSave()) this.checkGoalOrOut();
    }
    this.lastInput = { ...input };
    return this.snapshot();
  }

  get controlledPlayer(): MatchPlayer {
    return this.players[this.controlledIndex];
  }

  private moveControlled(player: MatchPlayer, input: MatchInput, delta: number): void {
    const direction = new THREE.Vector3(input.moveX, 0, input.moveY);
    if (direction.lengthSq() > 1) direction.normalize();
    const staminaFactor = 0.72 + player.stamina * 0.28;
    const speed = (input.sprint ? 7.8 : 5.4) * staminaFactor;
    const desired = direction.multiplyScalar(speed);
    player.velocity.lerp(desired, 1 - Math.exp(18 * delta));
    player.mesh.position.addScaledVector(player.velocity, delta);
    player.mesh.position.x = THREE.MathUtils.clamp(player.mesh.position.x, -53, 53);
    player.mesh.position.z = THREE.MathUtils.clamp(player.mesh.position.z, -35, 35);
    if (direction.lengthSq() > 0.02) {
      const yaw = Math.atan2(-direction.x, -direction.z);
      let diff = ((yaw - player.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      player.mesh.rotation.y += diff * (1 - Math.exp(12 * delta));
    }
    player.stamina = Math.max(0, player.stamina - delta * (input.sprint ? 0.025 : 0.006));
  }

  private resolvePlayerSpacing(): void {
    const minimum = 0.82;
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i].mesh.position;
        const b = this.players[j].mesh.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distanceSq = dx * dx + dz * dz;
        if (distanceSq >= minimum * minimum || distanceSq < 0.0001) continue;
        const distance = Math.sqrt(distanceSq);
        const push = (minimum - distance) * 0.5;
        const nx = dx / distance;
        const nz = dz / distance;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
      }
    }
  }

  private updateCpuAttack(delta: number): void {
    this.cpuActionTimer = Math.max(0, this.cpuActionTimer - delta);
    const attacker = this.owner;
    if (!attacker || attacker.team !== 1 || this.cpuActionTimer > 0) return;
    const goal = new THREE.Vector3(0, 0, 39);
    const distanceToGoal = attacker.mesh.position.distanceTo(goal);
    const forward = goal.clone().sub(attacker.mesh.position).normalize();
    const targetYaw = Math.atan2(-forward.x, -forward.z);
    let angle = ((targetYaw - attacker.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    attacker.mesh.rotation.y += angle * Math.min(1, delta * 7);
    const nearbyDefender = this.players.some(p =>
      p.team === 0 && p.mesh.position.distanceTo(attacker.mesh.position) < 3.8
    );
    if (distanceToGoal < 24) {
      this.shoot(attacker);
      this.cpuActionTimer = 1.1;
    } else if (nearbyDefender) {
      const teammate = this.players
        .filter(p => p.team === 1 && p.id !== attacker.id)
        .sort((a, b) => a.mesh.position.distanceToSquared(attacker.mesh.position) - b.mesh.position.distanceToSquared(attacker.mesh.position))[0];
      if (teammate) {
        this.pass(attacker);
        this.cpuActionTimer = 1.25;
      }
    }
  }

  private updatePossession(delta: number): void {
    if (this.owner && this.owner.mesh.position.distanceTo(this.ball.position) > 3.2) this.owner = null;
    if (!this.owner && this.actionLock <= 0 && this.ballPhysics.velocity.lengthSq() < 36) {
      let nearest: MatchPlayer | null = null;
      let best = 1.25;
      for (const player of this.players) {
        const distance = player.mesh.position.distanceTo(this.ball.position);
        if (distance < best && this.ball.position.y < 1.3) { best = distance; nearest = player; }
      }
      if (nearest) {
        this.owner = nearest;
        if (nearest.team === 0) this.controlledIndex = this.players.indexOf(nearest);
        this.ballPhysics.setPosition(this.ball.position);
        this.events.push({ type: 'possession', playerId: nearest.id });
      }
    }
    if (!this.owner) {
      const chasing = this.players.filter(p => p.team === 1);
      for (const p of chasing) {
        if (p.role === 'ST' || p.role === 'CM') {
          const d = this.ball.position.clone().sub(p.mesh.position);
          if (d.length() > 1.5 && d.length() < 20) {
            p.velocity.lerp(d.normalize().multiplyScalar(p.maxSpeed), 1 - Math.exp(2.5 * delta));
          }
        }
      }
    }
  }

  private attachBall(player: MatchPlayer): void {
    const forward = new THREE.Vector3(Math.sin(player.mesh.rotation.y), 0, -Math.cos(player.mesh.rotation.y));
    this.ball.position.copy(player.mesh.position).addScaledVector(forward, 1.05);
    this.ball.position.y = 0.38;
    this.ballPhysics.velocity.set(0, 0, 0);
  }

  private pass(player: MatchPlayer): void {
    if (this.actionLock > 0) return;
    const candidates = this.players.filter(p => p.team === player.team && p.id !== player.id);
    const forward = new THREE.Vector3(Math.sin(player.mesh.rotation.y), 0, -Math.cos(player.mesh.rotation.y));
    let target: MatchPlayer | null = null;
    let bestScore = -Infinity;
    for (const teammate of candidates) {
      const delta = teammate.mesh.position.clone().sub(player.mesh.position);
      const distance = delta.length();
      if (distance < 2 || distance > 32) continue;
      const score = delta.normalize().dot(forward) * 2 - distance * 0.018 + Math.random() * 0.04;
      if (score > bestScore) { bestScore = score; target = teammate; }
    }
    if (!target) return;
    this.releaseBall(player);
    const direction = target.mesh.position.clone().sub(this.ball.position).normalize();
    this.ballPhysics.kick(direction, THREE.MathUtils.clamp(player.mesh.position.distanceTo(target.mesh.position) * 0.40, 7, 13), 0.045);
    this.owner = null;
    this.actionLock = 0.35;
    this.events.push({ type: 'pass', team: player.team });
  }

  private shoot(player: MatchPlayer): void {
    if (this.actionLock > 0) return;
    this.releaseBall(player);
    const goalZ = player.team === 0 ? -39 : 39;
    const target = new THREE.Vector3(THREE.MathUtils.clamp(-this.ball.position.x * 0.18, -2.6, 2.6), 0, goalZ);
    const direction = target.sub(this.ball.position).normalize();
    this.ballPhysics.kick(direction, 15 + player.stamina * 2, 0.16);
    this.owner = null;
    this.actionLock = 0.65;
    this.events.push({ type: 'shot', team: player.team });
  }

  private tryTackle(player: MatchPlayer): void {
    if (this.actionLock > 0 || !this.owner || this.owner.team === player.team) return;
    if (player.mesh.position.distanceTo(this.owner.mesh.position) < 2.1) {
      this.owner = player;
      this.actionLock = 0.7;
      this.events.push({ type: 'tackle', team: player.team });
    }
  }

  private releaseBall(player: MatchPlayer): void {
    const forward = new THREE.Vector3(Math.sin(player.mesh.rotation.y), 0, -Math.cos(player.mesh.rotation.y));
    this.ball.position.copy(player.mesh.position).addScaledVector(forward, 1.1);
    this.ball.position.y = 0.38;
  }

  private tryGoalkeeperSave(): boolean {
    if (this.ball.position.y > 2.8 || this.ballPhysics.velocity.lengthSq() < 16) return false;
    for (const keeper of this.players) {
      if (keeper.role !== 'GK' || keeper.mesh.position.distanceTo(this.ball.position) > 1.55) continue;
      this.ballPhysics.setPosition(new THREE.Vector3(keeper.mesh.position.x, 0.38, keeper.mesh.position.z));
      this.owner = keeper;
      this.actionLock = 0.3;
      this.events.push({ type: 'possession', playerId: keeper.id });
      return true;
    }
    return false;
  }

  private checkGoalOrOut(): void {
    const p = this.ball.position;
    if (Math.abs(p.x) < 3.8 && (p.z < -38.2 || p.z > 38.2)) {
      const scoringTeam: TeamSide = p.z < 0 ? 0 : 1;
      this.score[scoringTeam] += 1;
      this.lastScoringTeam = scoringTeam;
      this.phase = 'goal';
      this.goalPause = 2.4;
      this.events.push({ type: 'goal', scoringTeam });
      return;
    }
    if (Math.abs(p.x) > 56 || Math.abs(p.z) > 40) {
      p.x = THREE.MathUtils.clamp(p.x, -55, 55);
      p.z = THREE.MathUtils.clamp(p.z, -39, 39);
      this.ballPhysics.velocity.multiplyScalar(-0.25);
    }
  }

  private selectNearestDefender(): void {
    const ball = this.ball.position;
    let bestIndex = this.controlledIndex;
    let bestDistance = Infinity;
    this.players.forEach((player, index) => {
      if (player.team !== 0) return;
      const distance = player.mesh.position.distanceToSquared(ball);
      if (distance < bestDistance) { bestDistance = distance; bestIndex = index; }
    });
    this.controlledIndex = bestIndex;
  }

  private switchPlayer(): void {
    const ball = this.ball.position;
    let bestIndex = this.controlledIndex;
    let best = Infinity;
    this.players.forEach((p, i) => {
      if (p.team !== 0 || i === this.controlledIndex) return;
      const d = p.mesh.position.distanceToSquared(ball);
      if (d < best) { best = d; bestIndex = i; }
    });
    this.controlledIndex = bestIndex;
  }

  private resetKickoff(team: TeamSide): void {
    this.owner = this.players.find(p => p.team === team && p.role === 'ST') ?? null;
    this.ballPhysics.setPosition(new THREE.Vector3(0, 0.38, 0));
    for (const p of this.players) {
      p.mesh.position.copy(p.home);
      p.velocity.set(0, 0, 0);
    }
    if (this.owner) {
      this.owner.mesh.position.set(0, 0, 0);
      if (team === 0) this.controlledIndex = this.players.indexOf(this.owner);
    }
    if (team === 1) {
      let nearestIndex = this.controlledIndex;
      let nearestDistance = Infinity;
      this.players.forEach((p, index) => {
        if (p.team !== 0) return;
        const distance = p.mesh.position.lengthSq();
        if (distance < nearestDistance) { nearestDistance = distance; nearestIndex = index; }
      });
      this.controlledIndex = nearestIndex;
    }
    this.ball.position.set(0, 0.38, 0);
    this.events.push({ type: 'kickoff', team });
  }

  private snapshot(): MatchSnapshot {
    return {
      homeScore: this.score[0], awayScore: this.score[1],
      elapsedSeconds: this.elapsed, phase: this.phase,
      possessionTeam: this.owner?.team ?? null,
      controlledPlayerId: this.controlledPlayer.id,
      events: [...this.events],
    };
  }
}
