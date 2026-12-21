import * as THREE from 'three';

export type TeamSide = 0 | 1;
export type PlayerRole = 'GK' | 'CB' | 'LB' | 'RB' | 'DM' | 'CM' | 'AM' | 'LW' | 'RW' | 'ST';

export interface MatchPlayer {
  id: string;
  team: TeamSide;
  role: PlayerRole;
  mesh: THREE.Group;
  home: THREE.Vector3;
  velocity: THREE.Vector3;
  maxSpeed: number;
  stamina: number;
  actionCooldown: number;
}

export interface MatchInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  passPressed: boolean;
  shootPressed: boolean;
  tacklePressed: boolean;
  switchPressed: boolean;
}

export type MatchEvent =
  | { type: 'goal'; scoringTeam: TeamSide }
  | { type: 'kickoff'; team: TeamSide }
  | { type: 'possession'; playerId: string | null }
  | { type: 'shot'; team: TeamSide }
  | { type: 'pass'; team: TeamSide }
  | { type: 'tackle'; team: TeamSide };

export interface MatchSnapshot {
  homeScore: number;
  awayScore: number;
  elapsedSeconds: number;
  phase: 'playing' | 'goal' | 'half-time' | 'full-time';
  possessionTeam: TeamSide | null;
  controlledPlayerId: string;
  events: MatchEvent[];
}
