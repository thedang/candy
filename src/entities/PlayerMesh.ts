import * as THREE from 'three';
import type { PlayerId } from '../types';
import type { PlayerLogic } from './PlayerLogic';

function createNameBadgeSprite(label: string, accentHex: string): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(8, 8, 176, 56, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(36, 36, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 30px "Nunito", "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 110, 38);

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.5, 0.56, 1);
  sprite.position.set(0, 2.35, 0);
  return sprite;
}

export class PlayerMesh {
  readonly group = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;
  private readonly leftLeg: THREE.Mesh;
  private readonly rightLeg: THREE.Mesh;
  private readonly dizzyCrown = new THREE.Group();
  private readonly shadowMesh: THREE.Mesh;

  constructor(playerId: PlayerId) {
    const primaryColor = playerId === 1 ? 0xff5fa2 : 0x2ec4f1;
    const accentColor = playerId === 1 ? 0xffd166 : 0xa0f0ed;
    const badgeHex = playerId === 1 ? '#ff5fa2' : '#2ec4f1';

    const outfitMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.45 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffe0bd, roughness: 0.6 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });

    // Ground contact shadow
    this.shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 16),
      new THREE.MeshBasicMaterial({ color: 0x2b193d, transparent: true, opacity: 0.25 }),
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.02;
    this.group.add(this.shadowMesh);

    this.group.add(this.bodyPivot);

    // Torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.42, 6, 12), outfitMat);
    torso.position.y = 0.92;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Candy backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.24), accentMat);
    pack.position.set(0, 0.96, 0.3);
    pack.castShadow = true;
    this.bodyPivot.add(pack);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), skinMat);
    head.position.y = 1.54;
    head.castShadow = true;
    this.bodyPivot.add(head);

    // Cute candy cap
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), outfitMat);
    cap.position.y = 1.58;
    this.bodyPivot.add(cap);

    const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), accentMat);
    pompom.position.set(0, 1.94, 0);
    this.bodyPivot.add(pompom);

    // Limbs
    const armGeo = new THREE.CapsuleGeometry(0.1, 0.34, 4, 8);
    this.leftArm = new THREE.Mesh(armGeo, outfitMat);
    this.leftArm.position.set(-0.42, 0.95, 0);
    this.bodyPivot.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, outfitMat);
    this.rightArm.position.set(0.42, 0.95, 0);
    this.bodyPivot.add(this.rightArm);

    const legGeo = new THREE.CapsuleGeometry(0.11, 0.36, 4, 8);
    this.leftLeg = new THREE.Mesh(legGeo, shoeMat);
    this.leftLeg.position.set(-0.16, 0.34, 0);
    this.bodyPivot.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, shoeMat);
    this.rightLeg.position.set(0.16, 0.34, 0);
    this.bodyPivot.add(this.rightLeg);

    // Dizzy stars crown (shown when STOPPED)
    const starMat = new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffaa00, emissiveIntensity: 0.4 });
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), starMat);
      star.position.set(Math.cos(angle) * 0.48, 0, Math.sin(angle) * 0.48);
      this.dizzyCrown.add(star);
    }
    this.dizzyCrown.position.y = 2.0;
    this.dizzyCrown.visible = false;
    this.group.add(this.dizzyCrown);

    const badge = createNameBadgeSprite(playerId === 1 ? 'BÉ 1' : 'BÉ 2', badgeHex);
    if (badge) {
      this.group.add(badge);
    }
  }

  sync(logic: PlayerLogic, elapsedTime: number): void {
    this.group.position.set(logic.currentX, 0, 0);
    this.bodyPivot.position.y = logic.y;

    const shadowScale = Math.max(0.45, 1 - logic.y * 0.22);
    this.shadowMesh.scale.set(shadowScale, shadowScale, 1);

    // 12Hz blink during invincibility
    if (logic.invincibleTimer > 0 && logic.posture !== 'STOPPED') {
      this.bodyPivot.visible = Math.floor(logic.invincibleTimer * 24) % 2 === 0;
    } else {
      this.bodyPivot.visible = true;
    }

    this.dizzyCrown.visible = logic.posture === 'STOPPED';

    if (logic.posture === 'DUCKING') {
      this.bodyPivot.scale.set(1.16, 0.52, 1.12);
      this.leftArm.rotation.x = -0.8;
      this.rightArm.rotation.x = -0.8;
      this.leftLeg.rotation.x = 0.6;
      this.rightLeg.rotation.x = -0.6;
    } else if (logic.posture === 'JUMPING') {
      this.bodyPivot.scale.set(0.95, 1.08, 0.95);
      this.leftArm.rotation.x = -2.3;
      this.rightArm.rotation.x = -2.3;
      this.leftLeg.rotation.x = 0.45;
      this.rightLeg.rotation.x = -0.35;
    } else if (logic.posture === 'STOPPED') {
      this.bodyPivot.scale.set(1.05, 0.72, 1.05);
      this.dizzyCrown.rotation.y = elapsedTime * 3.2;
      this.leftArm.rotation.x = 0.2;
      this.rightArm.rotation.x = 0.2;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
    } else if (logic.posture === 'FINISHED') {
      const cheerBob = Math.abs(Math.sin(elapsedTime * 7)) * 0.45;
      this.bodyPivot.position.y = cheerBob;
      this.bodyPivot.scale.set(1, 1, 1);
      this.leftArm.rotation.x = -2.7;
      this.rightArm.rotation.x = -2.7;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
    } else {
      const swing = Math.sin(elapsedTime * 13);
      this.bodyPivot.scale.set(1, 1, 1);
      this.bodyPivot.position.y = Math.abs(Math.cos(elapsedTime * 13)) * 0.08;
      this.leftArm.rotation.x = swing * 0.9;
      this.rightArm.rotation.x = -swing * 0.9;
      this.leftLeg.rotation.x = -swing * 1.05;
      this.rightLeg.rotation.x = swing * 1.05;
    }
  }
}
