import * as THREE from 'three';
import type { PlayerId } from '../types';
import { PLAYER_CONSTANTS } from '../entities/PlayerLogic';

const TRACK_MIN_Z = -90;
const TRACK_MAX_Z = 15;
const TRACK_SPAN = TRACK_MAX_Z - TRACK_MIN_Z; // 105m

const RAINBOW_STRIP_COLORS = [
  0xff7eb6, // strawberry pink
  0xffd166, // lemon yellow
  0x5ce1e6, // sky cyan
  0x7bf1a8, // mint green
  0xb892ff, // lavender
  0xffa94d, // orange sherbet
];

const TREE_TOP_COLORS = [0xff4fa3, 0x3ab5ff, 0x4cd964, 0xff9f43, 0xc77dff];

export function wrapSceneryZ(z: number, minZ: number, maxZ: number): number {
  const span = maxZ - minZ;
  if (span <= 0) return minZ;
  const shifted = (((z - minZ) % span) + span) % span;
  return minZ + shifted;
}

function createCandyTree(color: number): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.22, 1.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.75 }),
  );
  trunk.position.y = 0.75;
  tree.add(trunk);

  const canopy = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.85, 1),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45 }),
  );
  canopy.position.y = 1.95;
  canopy.scale.set(1.0, 1.15, 1.0);
  tree.add(canopy);
  return tree;
}

export class CandyTrack {
  readonly group = new THREE.Group();
  readonly centerX: number;
  readonly stripePositionsZ: number[] = [];

  private readonly rainbowStrips: THREE.Mesh[] = [];
  private readonly sideTrees: THREE.Group[] = [];
  private readonly treePositionsZ: number[] = [];

  constructor(playerId: PlayerId, centerX: number) {
    this.centerX = centerX;
    this.group.position.x = centerX;

    const totalWidth = PLAYER_CONSTANTS.LANE_WIDTH * 3; // 5.4m

    // Base road plane
    const roadBase = new THREE.Mesh(
      new THREE.PlaneGeometry(totalWidth, TRACK_SPAN),
      new THREE.MeshStandardMaterial({ color: 0xffeef8, roughness: 0.7 }),
    );
    roadBase.rotation.x = -Math.PI / 2;
    roadBase.position.set(0, 0, (TRACK_MIN_Z + TRACK_MAX_Z) / 2);
    this.group.add(roadBase);

    // Scrolling rainbow horizontal segments (reference layout aesthetic)
    const stripCount = 21;
    const stripDepth = TRACK_SPAN / stripCount;
    const stripGeo = new THREE.PlaneGeometry(totalWidth - 0.16, stripDepth - 0.12);
    for (let i = 0; i < stripCount; i++) {
      const z = TRACK_MIN_Z + (i + 0.5) * stripDepth;
      const color = RAINBOW_STRIP_COLORS[i % RAINBOW_STRIP_COLORS.length];
      const strip = new THREE.Mesh(
        stripGeo,
        new THREE.MeshStandardMaterial({ color, roughness: 0.55 }),
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.015, z);
      this.group.add(strip);
      this.rainbowStrips.push(strip);
      this.stripePositionsZ.push(z);
    }

    // Crisp white lane dividers & outer curbs
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const dividerGeo = new THREE.PlaneGeometry(0.1, TRACK_SPAN);
    for (const laneEdge of [-PLAYER_CONSTANTS.LANE_WIDTH / 2, PLAYER_CONSTANTS.LANE_WIDTH / 2]) {
      const line = new THREE.Mesh(dividerGeo, lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(laneEdge, 0.025, (TRACK_MIN_Z + TRACK_MAX_Z) / 2);
      this.group.add(line);
    }

    const curbGeo = new THREE.BoxGeometry(0.24, 0.22, TRACK_SPAN);
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.position.set(side * (totalWidth / 2 + 0.12), 0.11, (TRACK_MIN_Z + TRACK_MAX_Z) / 2);
      this.group.add(curb);
    }

    // Lollipop / cotton-candy trees along the outer flank of each player's track
    const outerSide = playerId === 1 ? -1 : 1;
    const treeCount = 8;
    const treeSpacing = TRACK_SPAN / treeCount;
    for (let i = 0; i < treeCount; i++) {
      const z = TRACK_MIN_Z + i * treeSpacing;
      const tree = createCandyTree(TREE_TOP_COLORS[(i + playerId) % TREE_TOP_COLORS.length]);
      const xOffset = outerSide * (totalWidth / 2 + 2.1 + (i % 2) * 1.4);
      tree.position.set(xOffset, 0, z);
      this.group.add(tree);
      this.sideTrees.push(tree);
      this.treePositionsZ.push(z);
    }
  }

  update(scrollDelta: number): void {
    if (scrollDelta === 0) return;

    for (let i = 0; i < this.rainbowStrips.length; i++) {
      const nextZ = wrapSceneryZ(this.stripePositionsZ[i] + scrollDelta, TRACK_MIN_Z, TRACK_MAX_Z);
      this.stripePositionsZ[i] = nextZ;
      this.rainbowStrips[i].position.z = nextZ;
    }

    for (let i = 0; i < this.sideTrees.length; i++) {
      const nextZ = wrapSceneryZ(this.treePositionsZ[i] + scrollDelta, TRACK_MIN_Z, TRACK_MAX_Z);
      this.treePositionsZ[i] = nextZ;
      this.sideTrees[i].position.z = nextZ;
    }
  }
}
