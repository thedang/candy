import * as THREE from 'three';

const CAM_Y = 8.8;
const CAM_Z = 12.5;
const REQUIRED_HALF_WIDTH = 9.6;

export interface HillSpec {
  x: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

export const HORIZON_HILLS: readonly HillSpec[] = [
  { x: -26, z: -28, sx: 12, sy: 5.5, sz: 16 },
  { x: -30, z: -58, sx: 15, sy: 7.0, sz: 18 },
  { x: 26, z: -26, sx: 12.5, sy: 5.2, sz: 16 },
  { x: 31, z: -56, sx: 16, sy: 7.2, sz: 20 },
];

export function computeCameraFov(aspect: number, requiredHalfWidth: number = REQUIRED_HALF_WIDTH): number {
  const safeAspect = Math.max(0.6, aspect);
  const distToPlayerPlane = Math.hypot(CAM_Y - 1.2, CAM_Z);
  const halfHorizRad = Math.atan(requiredHalfWidth / distToPlayerPlane);
  const halfVertRad = Math.atan(Math.tan(halfHorizRad) / safeAspect);
  const verticalFovDeg = THREE.MathUtils.radToDeg(halfVertRad * 2) + 8;
  return THREE.MathUtils.clamp(verticalFovDeg, 50, 80);
}

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;

  private readonly container: HTMLElement;
  private readonly clouds: THREE.Group[] = [];
  private readonly confetti: ConfettiParticle[] = [];
  private readonly confettiGeo = new THREE.BoxGeometry(0.18, 0.18, 0.05);
  private readonly confettiMaterials = [0xff5fa2, 0xffe047, 0x56d8ff, 0x7bf1a8, 0xc77dff].map(
    (color) => new THREE.MeshBasicMaterial({ color }),
  );
  private readonly onResizeBound: () => void;
  private cameraCenterX = 0;
  private requiredHalfWidth = REQUIRED_HALF_WIDTH;

  constructor(container: HTMLElement) {
    this.container = container;

    // Soft pastel lavender-blue sky & distance fog matching candy theme
    this.scene.background = new THREE.Color(0xc9e8ff);
    this.scene.fog = new THREE.Fog(0xdcc2f5, 42, 108);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    this.camera = new THREE.PerspectiveCamera(computeCameraFov(aspect), aspect, 0.1, 180);
    this.camera.position.set(0, CAM_Y, CAM_Z);
    this.camera.lookAt(0, 1.2, -10);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    this.setupLighting();
    this.setupWorldBackdrop();

    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xffffff, 0xf2b5e6, 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e6, 0.9);
    sun.position.set(12, 22, 14);
    this.scene.add(sun);
  }

  private setupWorldBackdrop(): void {
    // Pastel lavender-pink candy ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ color: 0xe2b6ec, roughness: 0.85 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, -40);
    this.scene.add(ground);

    // Rolling turquoise/mint candy hills placed safely outside outer lanes & trees (|x| - sx >= 13)
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x52d6ba, roughness: 0.7 });
    for (const hillSpec of HORIZON_HILLS) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
      hill.position.set(hillSpec.x, -0.1, hillSpec.z);
      hill.scale.set(hillSpec.sx, hillSpec.sy, hillSpec.sz);
      this.scene.add(hill);
    }

    // Puffy low-poly clouds floating in sky
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const cloudCoords: Array<[number, number, number]> = [
      [-18, 15, -45],
      [0, 17, -60],
      [17, 14, -40],
      [-10, 13, -72],
      [12, 16, -68],
    ];
    for (const [cx, cy, cz] of cloudCoords) {
      const cloud = new THREE.Group();
      for (const [ox, oy, r] of [
        [-1.3, 0, 1.1],
        [0, 0.45, 1.5],
        [1.4, 0, 1.15],
      ] as const) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
        puff.position.set(ox, oy, 0);
        cloud.add(puff);
      }
      cloud.position.set(cx, cy, cz);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }
  }

  setCameraFocus(centerX: number, requiredHalfWidth: number = REQUIRED_HALF_WIDTH): void {
    this.cameraCenterX = centerX;
    this.requiredHalfWidth = requiredHalfWidth;
    this.camera.position.set(this.cameraCenterX, CAM_Y, CAM_Z);
    this.camera.lookAt(this.cameraCenterX, 1.2, -10);
    this.handleResize();
  }

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.camera.fov = computeCameraFov(aspect, this.requiredHalfWidth);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  spawnConfetti(worldX: number): void {
    for (let i = 0; i < 28; i++) {
      const mat = this.confettiMaterials[i % this.confettiMaterials.length];
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.set(worldX + (Math.random() - 0.5) * 1.5, 2.0 + Math.random(), (Math.random() - 0.5) * 1.2);
      this.scene.add(mesh);
      this.confetti.push({
        mesh,
        vx: (Math.random() - 0.5) * 6,
        vy: 4 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 5,
        life: 2.2,
      });
    }
  }

  updateEffects(dt: number): void {
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * 0.45;
      if (this.clouds[i].position.x > 30) {
        this.clouds[i].position.x = -30;
      }
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.confetti.splice(i, 1);
        continue;
      }
      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResizeBound);
    this.confettiGeo.dispose();
    for (const mat of this.confettiMaterials) {
      mat.dispose();
    }
    this.renderer.domElement.remove();
    this.renderer.dispose();
  }
}
