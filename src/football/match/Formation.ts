import * as THREE from 'three';
import type { PlayerRole, TeamSide } from './MatchTypes';

export interface FormationSlot {
  role: PlayerRole;
  x: number;
  z: number;
}

const HOME_433: FormationSlot[] = [
  { role: 'GK', x: 0, z: 34 },
  { role: 'RB', x: 21, z: 23 }, { role: 'CB', x: 7, z: 27 },
  { role: 'CB', x: -7, z: 27 }, { role: 'LB', x: -21, z: 23 },
  { role: 'DM', x: 0, z: 13 }, { role: 'CM', x: 14, z: 7 },
  { role: 'CM', x: -14, z: 7 }, { role: 'RW', x: 23, z: -12 },
  { role: 'ST', x: 0, z: -17 }, { role: 'LW', x: -23, z: -12 },
];

export function createFormation(team: TeamSide): FormationSlot[] {
  return HOME_433.map(slot => ({
    ...slot,
    x: team === 0 ? slot.x : -slot.x,
    z: team === 0 ? slot.z : -slot.z,
  }));
}

export function formationVector(slot: FormationSlot): THREE.Vector3 {
  return new THREE.Vector3(slot.x, 0, slot.z);
}
