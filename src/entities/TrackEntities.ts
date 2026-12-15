import * as THREE from 'three';
import type { AABB, SpawnItemKind } from '../types';
import { PLAYER_CONSTANTS } from '../entities/PlayerLogic';
import type { SpawnDescriptor } from '../core/Spawner';

export function isObstacleKind(kind: SpawnItemKind): boolean {
  return kind === 'LOW_BAR' || kind === 'HIGH_GATE' || kind === 'FULL_BLOCK';
}

export function isCollectibleKind(kind: SpawnItemKind): boolean {
  return kind === 'LOLLIPOP' || kind === 'DONUT' || kind === 'STAR';
}

export function computeEntityAABB(
  kind: SpawnItemKind,
  worldX: number,
  worldY: number,
  worldZ: number,
): AABB {
  switch (kind) {
    case 'LOW_BAR':
      return {
        minX: worldX - 0.65,
        maxX: worldX + 0.65,
        minY: 0,
        maxY: 0.8,
        minZ: worldZ - 0.225,
        maxZ: worldZ + 0.225,
      };
    case 'HIGH_GATE':
      return {
        minX: worldX - 0.7,
        maxX: worldX + 0.7,
        minY: 1.05,
        maxY: 2.5,
        minZ: worldZ - 0.25,
        maxZ: worldZ + 0.25,
      };
    case 'FULL_BLOCK':
      return {
        minX: worldX - 0.675,
        maxX: worldX + 0.675,
        minY: 0,
        maxY: 2.6,
        minZ: worldZ - 0.55,
        maxZ: worldZ + 0.55,
      };
    case 'LOLLIPOP':
    case 'DONUT':
    case 'STAR':
      return {
        minX: worldX - 0.45,
        maxX: worldX + 0.45,
        minY: worldY - 0.45,
        maxY: worldY + 0.45,
        minZ: worldZ - 0.45,
        maxZ: worldZ + 0.45,
      };
    case 'FINISH_CASTLE':
      return {
        minX: worldX - 3,
        maxX: worldX + 3,
        minY: 0,
        maxY: 5,
        minZ: worldZ - 0.5,
        maxZ: worldZ + 0.5,
      };
  }
}

export interface ActiveTrackEntity {
  descriptor: SpawnDescriptor;
  worldX: number;
  worldY: number;
  worldZ: number;
  active: boolean;
  isObstacle: boolean;
  mesh: THREE.Object3D;
  getWorldAABB(): AABB;
}

function createCheckeredBannerTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const sq = 16;
  for (let y = 0; y < 64; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      const dark = ((x / sq) + (y / sq)) % 2 === 0;
      ctx.fillStyle = dark ? '#1e293b' : '#ffffff';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  ctx.fillStyle = '#ffe047';
  ctx.fillRect(16, 16, 224, 32);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, 224, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedCheckerTex: THREE.CanvasTexture | null | undefined;

function buildMeshForKind(kind: SpawnItemKind): THREE.Object3D {
  const group = new THREE.Group();

  if (kind === 'LOW_BAR') {
    // Red & white striped peppermint jump bar
    const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.9, 10);
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-0.72, 0.45, 0);
    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(0.72, 0.45, 0);
    group.add(leftPost, rightPost);

    const segCount = 6;
    const segLen = 1.5 / segCount;
    const redMat = new THREE.MeshStandardMaterial({ color: 0xff3b5c, roughness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    for (let i = 0; i < segCount; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, segLen, 12),
        i % 2 === 0 ? redMat : whiteMat,
      );
      seg.rotation.z = Math.PI / 2;
      seg.position.set(-0.75 + segLen * (i + 0.5), 0.72, 0);
      group.add(seg);
    }
  } else if (kind === 'HIGH_GATE') {
    // Tall duck-under gate with checkered + yellow banner like reference image
    const postMat = new THREE.MeshStandardMaterial({ color: 0xffe047, roughness: 0.4 });
    const postGeo = new THREE.CylinderGeometry(0.1, 0.12, 2.55, 10);
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-0.78, 1.275, 0);
    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(0.78, 1.275, 0);
    group.add(leftPost, rightPost);

    if (cachedCheckerTex === undefined) {
      cachedCheckerTex = createCheckeredBannerTexture();
    }
    const bannerMat = cachedCheckerTex
      ? new THREE.MeshStandardMaterial({ map: cachedCheckerTex, roughness: 0.4 })
      : new THREE.MeshStandardMaterial({ color: 0xffe047, roughness: 0.4 });

    const banner = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.85, 0.34), bannerMat);
    banner.position.set(0, 1.82, 0);
    group.add(banner);

    // Cute candy orbs on top of posts
    const orbMat = new THREE.MeshStandardMaterial({ color: 0xff6fae, roughness: 0.35 });
    const orbGeo = new THREE.SphereGeometry(0.18, 10, 8);
    const lOrb = new THREE.Mesh(orbGeo, orbMat);
    lOrb.position.set(-0.78, 2.6, 0);
    const rOrb = new THREE.Mesh(orbGeo, orbMat);
    rOrb.position.set(0.78, 2.6, 0);
    group.add(lOrb, rOrb);
  } else if (kind === 'FULL_BLOCK') {
    // Tall pastel layered candy-cake block (must dodge lane)
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 1.35, 1.25),
      new THREE.MeshStandardMaterial({ color: 0xff9ec4, roughness: 0.45 }),
    );
    base.position.y = 0.675;
    const mid = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.9, 1.15),
      new THREE.MeshStandardMaterial({ color: 0xfff5d6, roughness: 0.4 }),
    );
    mid.position.y = 1.8;
    const frosting = new THREE.Mesh(
      new THREE.BoxGeometry(1.44, 0.32, 1.22),
      new THREE.MeshStandardMaterial({ color: 0x7ae7ff, roughness: 0.3 }),
    );
    frosting.position.y = 2.4;
    const cherry = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xff2e63, roughness: 0.25 }),
    );
    cherry.position.y = 2.7;
    group.add(base, mid, frosting, cherry);
  } else if (kind === 'LOLLIPOP') {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
    );
    stick.position.y = -0.25;
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: 0xff4fa3, emissive: 0xff4fa3, emissiveIntensity: 0.18 }),
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 0.18;
    const swirl = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.06, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
    );
    swirl.position.set(0, 0.18, 0.06);
    group.add(stick, disc, swirl);
  } else if (kind === 'DONUT') {
    const dough = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.14, 10, 18),
      new THREE.MeshStandardMaterial({ color: 0xf6b868, roughness: 0.5 }),
    );
    const glaze = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.12, 10, 18),
      new THREE.MeshStandardMaterial({ color: 0xff77c8, emissive: 0xff77c8, emissiveIntensity: 0.15 }),
    );
    glaze.position.z = 0.04;
    group.add(dough, glaze);
  } else if (kind === 'STAR') {
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffd700,
        emissive: 0xffaa00,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      }),
    );
    group.add(star);
  } else if (kind === 'FINISH_CASTLE') {
    // Pastel Candy Castle archway spanning all 3 lanes!
    const towerMat = new THREE.MeshStandardMaterial({ color: 0xffb3d9, roughness: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x56d8ff, roughness: 0.35 });
    const archMat = new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.35 });

    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 4.2, 12), towerMat);
      tower.position.set(side * 2.95, 2.1, 0);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 12), roofMat);
      roof.position.set(side * 2.95, 4.9, 0);
      group.add(tower, roof);
    }

    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(6.1, 1.0, 0.65), archMat);
    crossBeam.position.set(0, 3.8, 0);
    group.add(crossBeam);

    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.6, 1.2, 10),
      new THREE.MeshStandardMaterial({ color: 0xff5fa2, roughness: 0.35 }),
    );
    crown.position.set(0, 4.9, 0);
    group.add(crown);
  }

  return group;
}

export class TrackEntityManager {
  private readonly parentGroup: THREE.Object3D;
  private readonly trackCenterX: number;
  private readonly activeEntities = new Map<number, ActiveTrackEntity>();
  private readonly pool = new Map<SpawnItemKind, THREE.Object3D[]>();

  constructor(parentGroup: THREE.Object3D, trackCenterX: number) {
    this.parentGroup = parentGroup;
    this.trackCenterX = trackCenterX;
  }

  private acquireMesh(kind: SpawnItemKind): THREE.Object3D {
    const bucket = this.pool.get(kind);
    if (bucket && bucket.length > 0) {
      const reused = bucket.pop()!;
      reused.visible = true;
      return reused;
    }
    const created = buildMeshForKind(kind);
    this.parentGroup.add(created);
    return created;
  }

  private releaseMesh(kind: SpawnItemKind, mesh: THREE.Object3D): void {
    mesh.visible = false;
    const bucket = this.pool.get(kind) ?? [];
    bucket.push(mesh);
    this.pool.set(kind, bucket);
  }

  spawn(desc: SpawnDescriptor, playerDistance: number): void {
    if (this.activeEntities.has(desc.id)) return;
    const mesh = this.acquireMesh(desc.kind);
    const worldX = this.trackCenterX + desc.lane * PLAYER_CONSTANTS.LANE_WIDTH;
    const worldY = desc.yOffset;
    const worldZ = -(desc.spawnDistance - playerDistance);

    mesh.position.set(worldX, worldY, worldZ);
    mesh.rotation.set(0, 0, 0);

    const entity: ActiveTrackEntity = {
      descriptor: desc,
      worldX,
      worldY,
      worldZ,
      active: true,
      isObstacle: isObstacleKind(desc.kind),
      mesh,
      getWorldAABB: () => computeEntityAABB(desc.kind, entity.worldX, entity.worldY, entity.worldZ),
    };
    this.activeEntities.set(desc.id, entity);
  }

  update(playerDistance: number, dt: number): ActiveTrackEntity[] {
    const live: ActiveTrackEntity[] = [];
    for (const [id, entity] of this.activeEntities) {
      entity.worldZ = -(entity.descriptor.spawnDistance - playerDistance);
      entity.mesh.position.z = entity.worldZ;

      if (isCollectibleKind(entity.descriptor.kind)) {
        entity.mesh.rotation.y += dt * 2.8;
        entity.mesh.position.y = entity.worldY + Math.sin(playerDistance * 0.4 + id) * 0.12;
      }

      if (entity.worldZ > 12) {
        this.releaseMesh(entity.descriptor.kind, entity.mesh);
        this.activeEntities.delete(id);
        continue;
      }

      if (entity.active) {
        live.push(entity);
      }
    }
    return live;
  }

  deactivate(id: number): void {
    const entity = this.activeEntities.get(id);
    if (!entity) return;
    entity.active = false;
    this.releaseMesh(entity.descriptor.kind, entity.mesh);
    this.activeEntities.delete(id);
  }

  reset(): void {
    for (const entity of this.activeEntities.values()) {
      this.releaseMesh(entity.descriptor.kind, entity.mesh);
    }
    this.activeEntities.clear();
  }
}
