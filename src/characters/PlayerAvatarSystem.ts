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

/**
 * Unified Playable Character Avatar + Held Weapon Rig:
 * - Renders the active sculpted ARIX V4.0 character (all 8 male/female characters supported).
 * - Attaches the currently equipped Arsenal weapon (.glb or silhouette fallback) directly into the
 *   character's RightForearm hand socket in Third-Person AND onto a crisp First-Person Viewmodel
 *   attached to the camera in First-Person mode.
 * - Drives locomotion, weapon-hold stance, fire recoil kick, and reload animations.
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
  private fpRecoilZ = 0;
  private fpReloadTimer = 0;
  private cameraMode: CameraMode = 'third-person';

  constructor() {
    this.group.name = 'veyra_player_avatar';
    this.fpViewmodel.name = 'veyra_fp_viewmodel';
    this.fpViewmodel.position.set(0.24, -0.22, -0.44);
    this.fpViewmodel.visible = false;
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

    // Locate RightForearm hand mount socket so the character physically holds the gun
    const forearm = this.activeRig.getObjectByName('RightForearm') ?? this.activeRig;
    const socket = new THREE.Group();
    socket.name = 'WeaponHandSocket';
    socket.position.set(-0.04, -0.25, 0.10);
    // Diagonal carry angle from right upper chest down to left lower abdomen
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
      this.animator.setWeaponStance('none');
      this.applyCameraModeVisibility();
      return;
    }

    const def = getWeaponById(weaponId);
    if (!def) return;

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

    // Immediate identifiable fallback while GLB streams asynchronously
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
    if (this.handSocket) {
      // Smoothly level weapon forward when ADS/firing, diagonal chest-to-abdomen when moving
      this.handSocket.rotation.set(aiming ? 0.05 : 0.28, aiming ? -0.06 : -0.42, aiming ? 0.04 : 0.36);
    }
  }

  public triggerFire(recoilStrength: number): void {
    this.animator.triggerFireRecoil(recoilStrength);
    this.fpRecoilZ = Math.min(0.11, 0.04 + recoilStrength * 0.07);
  }

  public triggerReload(durationSec: number): void {
    this.animator.triggerReload(durationSec);
    this.fpReloadTimer = durationSec;
  }

  public getMuzzleWorldPosition(camera: THREE.Camera, fallbackPos: THREE.Vector3): THREE.Vector3 {
    const out = new THREE.Vector3();
    if (this.cameraMode === 'first-person' && this.heldFirstPersonMesh) {
      this.fpViewmodel.getWorldPosition(out);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      out.addScaledVector(fwd, 0.55);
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
    loco: LocomotionInput
  ): void {
    this.group.position.set(feetPos.x, feetPos.y, feetPos.z);
    // Character GLBs face +Z; ExplorerController forward at yaw=0 is -Z, so add PI
    this.group.rotation.y = bodyYawRad + Math.PI;
    this.animator.update(dt, loco);

    // Smooth FP viewmodel recoil & reload dip
    if (this.fpRecoilZ > 0) {
      this.fpRecoilZ = Math.max(0, this.fpRecoilZ - dt * 0.55);
    }
    if (this.fpReloadTimer > 0) {
      this.fpReloadTimer = Math.max(0, this.fpReloadTimer - dt);
    }
    const reloadDip = this.fpReloadTimer > 0 ? Math.sin(this.fpReloadTimer * 4.5) * 0.08 - 0.10 : 0;
    this.fpViewmodel.position.set(0.24, -0.22 + reloadDip, -0.44 + this.fpRecoilZ);
    this.fpViewmodel.rotation.x = this.fpRecoilZ * 1.6;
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
