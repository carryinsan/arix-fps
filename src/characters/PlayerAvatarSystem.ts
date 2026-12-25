import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CharacterAssetLoader } from './CharacterAssetLoader';
import { CharacterAnimator, type LocomotionInput } from './CharacterAnimator';
import { applyCustomizationToRig } from './CharacterCustomization';
import { getCharacterById } from './CharacterRegistry';
import type { CameraMode, CharacterId } from './CharacterTypes';
import { getWeaponById } from '../arsenal/weapons/catalog';
import type { WeaponCategory } from '../arsenal/weapons/types';

function makeHeldWeaponFallback(category: WeaponCategory): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.42, metalness: 0.74 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.75, metalness: 0.12 });
  const len = category === 'Sniper' ? 1.15 : category === 'Pistol' ? 0.30 : category === 'SMG' ? 0.56 : 0.85;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, len * 0.62), darkMat);
  body.position.set(0, 0.02, len * 0.18);
  g.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, len * 0.52, 8), darkMat);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.set(0, 0.04, len * 0.52);
  g.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.055), gripMat);
  grip.position.set(0, -0.05, 0.0);
  g.add(grip);
  return g;
}

function createMuzzleStarGroup(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.94,
    depthWrite: false
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.98,
    depthWrite: false
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), coreMat);
  g.add(core);
  // 3 crossed flame blades forming a crisp 3D muzzle flash star
  const bladeGeo = new THREE.BoxGeometry(0.032, 0.24, 0.032);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(bladeGeo, mat);
    b.rotation.z = (i * Math.PI) / 3;
    g.add(b);
  }
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 5), mat);
  spike.rotation.x = -Math.PI * 0.5;
  spike.position.z = -0.14;
  g.add(spike);
  g.visible = false;
  return g;
}

/**
 * VEYRA V9.2.0 Unified Playable Character Avatar + Held Weapon Rig:
 * - Renders the active sculpted ARIX V4.0 character (all 8 male/female characters supported).
 * - Attaches the equipped Arsenal weapon into RightForearm in Third-Person AND onto the First-Person Viewmodel.
 * - V9.2.0 Physical Gun Feel:
 *   - Crisp barrel muzzle flash star + warm PointLight per shot (scaled by weapon category, muted if suppressed).
 *   - Gentle walk/sprint bobbing rhythm.
 *   - Horizontal & vertical mouse-turn sway inertia.
 *   - Smooth 0.15s ADS sight-alignment & stance transition.
 */
export class PlayerAvatarSystem {
  public readonly group = new THREE.Group();
  public readonly fpViewmodel = new THREE.Group();
  public readonly animator = new CharacterAnimator();

  private readonly charLoader = new CharacterAssetLoader();
  private readonly weaponLoader = new GLTFLoader();
  private readonly weaponCache = new Map<string, THREE.Group>();

  private activeCharId: CharacterId = 'aryan';
  private activeRig: THREE.Object3D | null = null;
  private handSocket: THREE.Object3D | null = null;
  private heldThirdPersonMesh: THREE.Object3D | null = null;
  private heldFirstPersonMesh: THREE.Object3D | null = null;
  private equippedWeaponId: string | null = null;
  private equippedCategory: WeaponCategory | null = null;
  private suppressedWeapon = false;

  private fpRecoilZ = 0;
  private fpReloadTimer = 0;
  private walkBobPhase = 0;
  private adsBlend = 0;
  private muzzleFlashTimer = 0;
  private cameraMode: CameraMode = 'third-person';

  private readonly fpMuzzleFlash: THREE.Group;
  private readonly fpMuzzleLight: THREE.PointLight;
  private readonly tpMuzzleFlash: THREE.Group;
  private readonly tpMuzzleLight: THREE.PointLight;

  constructor() {
    this.group.name = 'veyra_player_avatar';
    this.fpViewmodel.name = 'veyra_fp_viewmodel';
    this.fpViewmodel.position.set(0.24, -0.22, -0.44);
    this.fpViewmodel.visible = false;

    // FP muzzle flash star + warm light at barrel tip
    this.fpMuzzleFlash = createMuzzleStarGroup();
    this.fpMuzzleFlash.position.set(0.0, 0.04, -0.58);
    this.fpViewmodel.add(this.fpMuzzleFlash);

    this.fpMuzzleLight = new THREE.PointLight(0xffb74d, 0, 7.5, 2);
    this.fpMuzzleLight.position.set(0.0, 0.06, -0.62);
    this.fpViewmodel.add(this.fpMuzzleLight);

    // TP muzzle flash star + warm light
    this.tpMuzzleFlash = createMuzzleStarGroup();
    this.tpMuzzleFlash.position.set(0, 1.48, 0.85);
    this.group.add(this.tpMuzzleFlash);

    this.tpMuzzleLight = new THREE.PointLight(0xffb74d, 0, 8.5, 2);
    this.tpMuzzleLight.position.set(0, 1.52, 0.90);
    this.group.add(this.tpMuzzleLight);
  }

  public getCharacterId(): CharacterId {
    return this.activeCharId;
  }

  public async selectCharacter(id: CharacterId): Promise<void> {
    this.activeCharId = id;
    if (this.activeRig) {
      this.group.remove(this.activeRig);
      this.charLoader.disposeInstance(this.activeRig);
      this.activeRig = null;
      this.handSocket = null;
      this.heldThirdPersonMesh = null;
    }

    const loaded = await this.charLoader.loadCharacter(id);
    const profile = getCharacterById(id);
    applyCustomizationToRig(loaded.scene, id, profile.defaultCustomization);

    this.activeRig = loaded.scene;
    this.activeRig.scale.setScalar(1.26);
    this.group.add(this.activeRig);
    this.animator.bind(this.activeRig, loaded.clips);

    const forearm = this.activeRig.getObjectByName('RightForearm') ?? this.activeRig;
    const socket = new THREE.Group();
    socket.name = 'WeaponHandSocket';
    socket.position.set(-0.04, -0.25, 0.10);
    socket.rotation.set(0.28, -0.42, 0.36);
    forearm.add(socket);
    this.handSocket = socket;

    this.applyCameraModeVisibility();
    if (this.equippedWeaponId) {
      this.setEquippedWeapon(this.equippedWeaponId, true);
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.applyCameraModeVisibility();
  }

  private applyCameraModeVisibility(): void {
    const isFpp = this.cameraMode === 'first-person';
    if (this.activeRig) this.activeRig.visible = !isFpp;
    this.fpViewmodel.visible = isFpp && this.equippedWeaponId !== null;
  }

  public setEquippedWeapon(weaponId: string | null, force = false): void {
    if (!force && this.equippedWeaponId === weaponId) return;
    this.equippedWeaponId = weaponId;

    if (this.heldThirdPersonMesh && this.handSocket) {
      this.handSocket.remove(this.heldThirdPersonMesh);
      this.heldThirdPersonMesh = null;
    }
    if (this.heldFirstPersonMesh) {
      this.fpViewmodel.remove(this.heldFirstPersonMesh);
      this.heldFirstPersonMesh = null;
    }

    if (!weaponId) {
      this.equippedCategory = null;
      this.suppressedWeapon = false;
      this.animator.setWeaponStance('none');
      this.applyCameraModeVisibility();
      return;
    }

    const def = getWeaponById(weaponId);
    if (!def) return;

    this.equippedCategory = def.category;
    this.suppressedWeapon =
      def.id.toLowerCase().includes('whisper') ||
      def.id.toLowerCase().includes('shadow') ||
      def.id.toLowerCase().includes('silent') ||
      def.name.toLowerCase().includes('suppress');

    this.animator.setWeaponStance(def.category === 'Pistol' ? 'pistol' : 'rifle');

    const attachModel = (model: THREE.Object3D) => {
      if (this.equippedWeaponId !== weaponId) return;

      if (this.heldThirdPersonMesh && this.handSocket) {
        this.handSocket.remove(this.heldThirdPersonMesh);
      }
      if (this.heldFirstPersonMesh) {
        this.fpViewmodel.remove(this.heldFirstPersonMesh);
      }

      if (this.handSocket) {
        const tp = model.clone(true);
        tp.scale.setScalar(0.95);
        tp.rotation.set(0.18, -Math.PI * 0.5 + 0.22, -0.26);
        this.handSocket.add(tp);
        this.heldThirdPersonMesh = tp;
      }

      const fp = model.clone(true);
      fp.scale.setScalar(0.75);
      fp.rotation.set(0, Math.PI * 0.5, 0);
      this.fpViewmodel.add(fp);
      this.heldFirstPersonMesh = fp;
      this.applyCameraModeVisibility();
    };

    const cached = this.weaponCache.get(weaponId);
    if (cached) {
      attachModel(cached);
      return;
    }

    attachModel(makeHeldWeaponFallback(def.category));

    if (typeof window !== 'undefined') {
      const url = def.model.startsWith('./') || def.model.startsWith('/') ? def.model : `./${def.model}`;
      this.weaponLoader.load(
        url,
        (gltf) => {
          this.weaponCache.set(weaponId, gltf.scene);
          attachModel(gltf.scene);
        },
        undefined,
        () => {
          // Keep fallback cleanly
        }
      );
    }
  }

  public setAiming(aiming: boolean): void {
    this.animator.setAiming(aiming);
  }

  /** V9.2.0: Fires recoil animation + crisp barrel muzzle flash star & warm PointLight. */
  public triggerFire(recoilStrength: number): void {
    this.animator.triggerFireRecoil(recoilStrength);
    this.fpRecoilZ = Math.min(0.12, 0.045 + recoilStrength * 0.075);

    const cat = this.equippedCategory;
    const baseScale =
      this.suppressedWeapon
        ? 0.28
        : cat === 'Sniper' || cat === 'Shotgun'
          ? 1.55
          : cat === 'AR' || cat === 'LMG' || cat === 'DMR'
            ? 1.05
            : 0.72;
    const lightPower = this.suppressedWeapon ? 0.5 : baseScale * 3.8;

    this.muzzleFlashTimer = 0.05;
    const spin = Math.random() * Math.PI;

    if (this.cameraMode === 'first-person') {
      this.fpMuzzleFlash.scale.setScalar(baseScale);
      this.fpMuzzleFlash.rotation.z = spin;
      this.fpMuzzleFlash.visible = !this.suppressedWeapon || Math.random() < 0.45;
      this.fpMuzzleLight.intensity = lightPower;
      this.tpMuzzleFlash.visible = false;
      this.tpMuzzleLight.intensity = 0;
    } else {
      this.tpMuzzleFlash.scale.setScalar(baseScale * 1.15);
      this.tpMuzzleFlash.rotation.z = spin;
      this.tpMuzzleFlash.visible = !this.suppressedWeapon || Math.random() < 0.45;
      this.tpMuzzleLight.intensity = lightPower;
      this.fpMuzzleFlash.visible = false;
      this.fpMuzzleLight.intensity = 0;
    }
  }

  public triggerReload(durationSec: number): void {
    this.animator.triggerReload(durationSec);
    this.fpReloadTimer = durationSec;
  }

  public getMuzzleWorldPosition(camera: THREE.Camera, fallbackPos: THREE.Vector3): THREE.Vector3 {
    const out = new THREE.Vector3();
    if (this.cameraMode === 'first-person' && this.heldFirstPersonMesh) {
      this.fpMuzzleFlash.getWorldPosition(out);
      return out;
    }
    if (this.handSocket) {
      this.handSocket.getWorldPosition(out);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      out.addScaledVector(fwd, 0.55);
      return out;
    }
    return fallbackPos.clone();
  }

  public update(
    dt: number,
    feetPos: { x: number; y: number; z: number },
    bodyYawRad: number,
    loco: LocomotionInput,
    adsBlend01 = 0,
    mouseSway?: { x: number; y: number }
  ): void {
    this.group.position.set(feetPos.x, feetPos.y, feetPos.z);
    this.group.rotation.y = bodyYawRad + Math.PI;
    this.animator.update(dt, loco);

    // Smooth 0.15s ADS stance blend on third-person weapon hand socket
    this.adsBlend = adsBlend01;
    if (this.handSocket) {
      this.handSocket.rotation.set(
        THREE.MathUtils.lerp(0.28, 0.05, this.adsBlend),
        THREE.MathUtils.lerp(-0.42, -0.06, this.adsBlend),
        THREE.MathUtils.lerp(0.36, 0.04, this.adsBlend)
      );
    }

    // Muzzle flash star & warm light decay
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const frac = this.muzzleFlashTimer / 0.05;
      this.fpMuzzleLight.intensity *= frac;
      this.tpMuzzleLight.intensity *= frac;
      if (this.muzzleFlashTimer === 0) {
        this.fpMuzzleFlash.visible = false;
        this.tpMuzzleFlash.visible = false;
        this.fpMuzzleLight.intensity = 0;
        this.tpMuzzleLight.intensity = 0;
      }
    }

    // Smooth FP viewmodel recoil, reload dip, gentle walk/sprint bob, mouse sway & 0.15s ADS tuck
    if (this.fpRecoilZ > 0) {
      this.fpRecoilZ = Math.max(0, this.fpRecoilZ - dt * 0.58);
    }
    if (this.fpReloadTimer > 0) {
      this.fpReloadTimer = Math.max(0, this.fpReloadTimer - dt);
    }

    const moving = loco.grounded && loco.speedMetersPerSec > 0.6;
    const isSprinting = loco.speedMetersPerSec > 6.0;
    if (moving) {
      this.walkBobPhase += dt * (isSprinting ? 12.2 : 8.4);
    } else {
      this.walkBobPhase += dt * 1.6;
    }
    const bobAmp = (moving ? (isSprinting ? 0.015 : 0.0085) : 0.0022) * (1 - this.adsBlend * 0.72);
    const bobX = Math.cos(this.walkBobPhase) * bobAmp;
    const bobY = Math.abs(Math.sin(this.walkBobPhase)) * bobAmp * 1.15;

    const swayScale = 1 - this.adsBlend * 0.65;
    const swayX = -(mouseSway?.x ?? 0) * 0.028 * swayScale;
    const swayY = (mouseSway?.y ?? 0) * 0.022 * swayScale;

    const reloadDip = this.fpReloadTimer > 0 ? Math.sin(this.fpReloadTimer * 4.5) * 0.08 - 0.10 : 0;
    const baseX = THREE.MathUtils.lerp(0.24, 0.085, this.adsBlend);
    const baseY = THREE.MathUtils.lerp(-0.22, -0.155, this.adsBlend);
    const baseZ = THREE.MathUtils.lerp(-0.44, -0.34, this.adsBlend);

    this.fpViewmodel.position.set(
      baseX + bobX + swayX,
      baseY - bobY + swayY + reloadDip,
      baseZ + this.fpRecoilZ
    );
    this.fpViewmodel.rotation.set(
      this.fpRecoilZ * 1.7 + swayY * 1.4,
      swayX * 1.6,
      -swayX * 2.2
    );
  }

  public dispose(): void {
    this.animator.dispose();
    if (this.activeRig) {
      this.group.remove(this.activeRig);
      this.charLoader.disposeInstance(this.activeRig);
      this.activeRig = null;
    }
    this.charLoader.disposeAllCache();
  }
}
