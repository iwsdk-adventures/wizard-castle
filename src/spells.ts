import {
  AdditiveBlending,
  AudioSource,
  AudioUtils,
  ConeGeometry,
  CylinderGeometry,
  type Entity,
  Group,
  InputComponent,
  type InputActionBinding,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Types,
  Vector3,
  VisibilityState,
  createComponent,
  createSystem,
} from "@iwsdk/core";

import { Monster } from "./monsters.js";

const BROWSER_CAST_ACTION = "magic.cast.browser";
const XR_CAST_ACTION = "magic.cast.xr";
const FORWARD_Z = -1;
const TARGET_HIT_DURATION = 0.36;
const TARGET_DEFEAT_DURATION = 2.1;
const PROJECTILE_POOL_NAME_PREFIX = "spell-projectile-pool-";

export const SPELL_PROJECTILE_POOL_SIZE = 20;

const SpellKind = {
  Sunstrike: 0,
  Riftlash: 1,
  Frostbind: 2,
} as const;

type SpellKindValue = (typeof SpellKind)[keyof typeof SpellKind];

type SpellDefinition = Readonly<{
  name: string;
  description: string;
  color: number;
  cssColor: string;
  speed: number;
  damage: number;
  radius: number;
  lifetime: number;
}>;

const SPELLS = [
  {
    name: "Sunstrike",
    description: "A fast golden bolt that lands with heavy force.",
    color: 0xffc84a,
    cssColor: "#ffc84a",
    speed: 18,
    damage: 1.5,
    radius: 0.11,
    lifetime: 2.6,
  },
  {
    name: "Riftlash",
    description: "A crimson disarming charm that throws targets aside.",
    color: 0xff315d,
    cssColor: "#ff315d",
    speed: 13,
    damage: 1,
    radius: 0.16,
    lifetime: 3.2,
  },
  {
    name: "Frostbind",
    description: "A blue crystal spell that freezes targets in place.",
    color: 0x59c7ff,
    cssColor: "#59c7ff",
    speed: 10,
    damage: 0.75,
    radius: 0.2,
    lifetime: 3.8,
  },
] satisfies readonly SpellDefinition[];

const BROWSER_CAST_BINDING: InputActionBinding = {
  source: "keyboard",
  action: BROWSER_CAST_ACTION,
  kind: "button",
  code: "KeyF",
};

const XR_CAST_BINDING: InputActionBinding = {
  source: "xrGamepad",
  action: XR_CAST_ACTION,
  kind: "button",
  handedness: "right",
  button: InputComponent.Trigger,
};

export const Wand = createComponent("Wand", {
  xr: { type: Types.Boolean, default: false },
});

export const SpellTarget = createComponent("SpellTarget", {
  health: { type: Types.Float32, default: 3 },
  maxHealth: { type: Types.Float32, default: 3 },
  radius: { type: Types.Float32, default: 0.58 },
  homePosition: { type: Types.Vec3, default: [0, 0, 0] },
  homeRotationY: { type: Types.Float32, default: 0 },
  knockback: { type: Types.Vec3, default: [0, 0, 0] },
  hitRemaining: { type: Types.Float32, default: 0 },
  frozenRemaining: { type: Types.Float32, default: 0 },
  resetRemaining: { type: Types.Float32, default: 0 },
  lastSpell: { type: Types.Int8, default: SpellKind.Sunstrike },
  completed: { type: Types.Boolean, default: false },
  initialized: { type: Types.Boolean, default: false },
});

export const SpellProjectile = createComponent("SpellProjectile", {
  active: { type: Types.Boolean, default: false },
  serial: { type: Types.Float64, default: 0 },
  velocity: { type: Types.Vec3, default: [0, 0, 0] },
  lifetime: { type: Types.Float32, default: 0 },
  type: { type: Types.Int8, default: SpellKind.Sunstrike },
  damage: { type: Types.Float32, default: 1 },
  radius: { type: Types.Float32, default: 0.1 },
});

function createGlowMaterial(color: number, intensity: number) {
  return new MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.24,
    metalness: 0.05,
    transparent: true,
    opacity: 0.96,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

export function createWand(isXR: boolean): Group {
  const wand = new Group();
  wand.name = isXR ? "xr-wand" : "browser-wand";

  const handleMaterial = new MeshStandardMaterial({
    color: 0x24130d,
    roughness: 0.72,
    metalness: 0.05,
  });
  const woodMaterial = new MeshStandardMaterial({
    color: 0x5a2f18,
    roughness: 0.58,
    metalness: 0.03,
  });
  const goldMaterial = new MeshStandardMaterial({
    color: 0xc7983f,
    roughness: 0.27,
    metalness: 0.8,
  });

  const handle = new Mesh(
    new CylinderGeometry(0.058, 0.045, 0.24, 12),
    handleMaterial,
  );
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.13;
  handle.name = "wand-handle";
  wand.add(handle);

  const shaft = new Mesh(
    new CylinderGeometry(0.014, 0.035, 0.66, 10),
    woodMaterial,
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -0.3;
  shaft.name = "wand-shaft";
  wand.add(shaft);

  for (const z of [0.02, 0.23]) {
    const band = new Mesh(new TorusGeometry(0.049, 0.009, 6, 18), goldMaterial);
    band.position.z = z;
    wand.add(band);
  }

  const tip = new Group();
  tip.name = "wand-tip";
  tip.position.z = -0.64;
  tip.add(
    new Mesh(
      new SphereGeometry(0.026, 10, 8),
      createGlowMaterial(0xffd66b, 4.5),
    ),
  );
  wand.add(tip);

  if (isXR) {
    wand.position.set(0.035, -0.045, -0.07);
    wand.scale.setScalar(0.82);
  } else {
    wand.position.set(0.31, -0.24, -0.48);
    wand.rotation.set(-0.08, 0.04, -0.05);
    wand.scale.setScalar(0.74);
  }

  return wand;
}

export function createPracticeTarget(index: number): Group {
  const target = new Group();
  target.name = `practice-target-${index}`;

  const column = index % 5;
  const row = Math.floor(index / 5);
  target.position.set((column - 2) * 2.1, 1.65, -7.5 - row * 2.8);

  const bronze = new MeshStandardMaterial({
    color: 0xa87531,
    emissive: 0x3b1d08,
    emissiveIntensity: 0.45,
    roughness: 0.28,
    metalness: 0.78,
  });
  const crystal = createGlowMaterial(0x8d6dff, 2.4);

  const outerRing = new Mesh(new TorusGeometry(0.49, 0.045, 8, 40), bronze);
  outerRing.name = "target-outer-ring";
  target.add(outerRing);

  const innerRing = new Mesh(new TorusGeometry(0.34, 0.026, 7, 32), bronze);
  innerRing.name = "target-inner-ring";
  innerRing.rotation.x = Math.PI / 2;
  target.add(innerRing);

  const core = new Mesh(new OctahedronGeometry(0.22, 1), crystal);
  core.name = "target-crystal";
  core.scale.set(0.8, 1.35, 0.8);
  target.add(core);

  const lowerShard = new Mesh(new ConeGeometry(0.12, 0.32, 6), crystal);
  lowerShard.name = "target-lower-shard";
  lowerShard.position.y = -0.34;
  lowerShard.rotation.z = Math.PI;
  target.add(lowerShard);

  return target;
}

function createProjectileVisualResources() {
  const geometries = {
    sunstrikeCore: new SphereGeometry(0.075, 12, 8),
    sunstrikeTail: new ConeGeometry(0.065, 0.34, 10),
    riftlashCore: new OctahedronGeometry(0.1, 0),
    riftlashRing: new TorusGeometry(0.14, 0.018, 6, 24),
    frostbindCore: new OctahedronGeometry(0.115, 0),
    frostbindHalo: new TorusGeometry(0.16, 0.012, 6, 6),
  };
  const materials = {
    sunstrike: createGlowMaterial(SPELLS[SpellKind.Sunstrike].color, 5.5),
    riftlashCore: createGlowMaterial(SPELLS[SpellKind.Riftlash].color, 5.8),
    riftlashRing: createGlowMaterial(0xff839b, 3.8),
    frostbind: createGlowMaterial(SPELLS[SpellKind.Frostbind].color, 5.2),
  };
  let disposed = false;

  return {
    geometries,
    materials,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      for (const geometry of Object.values(geometries)) {
        geometry.dispose();
      }
      for (const material of Object.values(materials)) {
        material.dispose();
      }
    },
  };
}

type ProjectileVisualResources = ReturnType<
  typeof createProjectileVisualResources
>;

function createSunstrikeVisual(resources: ProjectileVisualResources): Group {
  const visual = new Group();
  visual.name = "spell-projectile-visual-sunstrike";
  visual.add(
    new Mesh(
      resources.geometries.sunstrikeCore,
      resources.materials.sunstrike,
    ),
  );

  const tail = new Mesh(
    resources.geometries.sunstrikeTail,
    resources.materials.sunstrike,
  );
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = 0.19;
  visual.add(tail);
  return visual;
}

function createRiftlashVisual(resources: ProjectileVisualResources): Group {
  const visual = new Group();
  visual.name = "spell-projectile-visual-riftlash";

  const core = new Mesh(
    resources.geometries.riftlashCore,
    resources.materials.riftlashCore,
  );
  core.scale.set(0.7, 0.7, 1.8);
  visual.add(core);
  visual.add(
    new Mesh(
      resources.geometries.riftlashRing,
      resources.materials.riftlashRing,
    ),
  );
  return visual;
}

function createFrostbindVisual(resources: ProjectileVisualResources): Group {
  const visual = new Group();
  visual.name = "spell-projectile-visual-frostbind";

  const crystal = new Mesh(
    resources.geometries.frostbindCore,
    resources.materials.frostbind,
  );
  crystal.scale.set(0.75, 0.75, 1.9);
  visual.add(crystal);

  const halo = new Mesh(
    resources.geometries.frostbindHalo,
    resources.materials.frostbind,
  );
  halo.rotation.z = Math.PI / 4;
  visual.add(halo);
  return visual;
}

function createPooledProjectile(
  resources: ProjectileVisualResources,
  index: number,
): Group {
  const projectile = new Group();
  projectile.name = `${PROJECTILE_POOL_NAME_PREFIX}${index}`;
  projectile.visible = false;

  const visuals = [
    createSunstrikeVisual(resources),
    createRiftlashVisual(resources),
    createFrostbindVisual(resources),
  ];
  for (const visual of visuals) {
    visual.visible = false;
    projectile.add(visual);
  }
  return projectile;
}

function showProjectileVisual(
  projectile: Group,
  type: SpellKindValue,
): void {
  for (let index = 0; index < projectile.children.length; index += 1) {
    projectile.children[index].visible = index === type;
  }
}

export class SpellSystem extends createSystem({
  wands: { required: [Wand] },
  targets: { required: [SpellTarget] },
  monsters: { required: [Monster] },
  projectiles: { required: [SpellProjectile] },
}) {
  private activeSpell: SpellKindValue = SpellKind.Sunstrike;
  private score = 0;
  private pointerCastQueued = false;
  private castCooldownRemaining = 0;
  private reticleHitRemaining = 0;
  private reticleShowingHit = false;
  private projectileSerial = 0;
  private projectileResources: ProjectileVisualResources | null = null;

  private readonly origin = new Vector3();
  private readonly direction = new Vector3();
  private readonly projectilePosition = new Vector3();
  private readonly targetPosition = new Vector3();
  private readonly worldQuaternion = new Quaternion();
  private readonly forward = new Vector3(0, 0, FORWARD_Z);

  private activeSpellElement: HTMLElement | null = null;
  private spellDescriptionElement: HTMLElement | null = null;
  private scoreElement: HTMLElement | null = null;
  private reticleElement: HTMLElement | null = null;

  init() {
    this.activeSpellElement = document.getElementById("active-spell");
    this.spellDescriptionElement = document.getElementById("spell-description");
    this.scoreElement = document.getElementById("targets-score");
    this.reticleElement = document.getElementById("spell-reticle");

    this.input.actions.addBinding(BROWSER_CAST_BINDING);
    this.input.actions.addBinding(XR_CAST_BINDING);
    this.cleanupFuncs.push(() => {
      this.input.actions.removeBinding(BROWSER_CAST_BINDING);
      this.input.actions.removeBinding(XR_CAST_BINDING);
    });

    const canvas = this.renderer.domElement;
    const handlePointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) {
        return;
      }
      if (this.visibilityState.peek() !== VisibilityState.NonImmersive) {
        return;
      }
      this.pointerCastQueued = true;
    };
    canvas.addEventListener("pointerdown", handlePointerDown);
    this.cleanupFuncs.push(() => {
      canvas.removeEventListener("pointerdown", handlePointerDown);
    });

    this.cleanupFuncs.push(
      this.queries.wands.subscribe("qualify", (entity) => {
        this.updateWandVisibility(entity);
      }),
      this.visibilityState.subscribe(() => {
        this.updateAllWandVisibility();
      }),
    );

    this.updateAllWandVisibility();
    this.initializeProjectilePool();
    this.updateSpellUI();
    this.updateScoreUI();
  }

  update(delta: number, time: number) {
    this.updateSpellSelection();
    this.updateCasting(delta);
    this.updateProjectiles(delta, time);
    this.updateTargets(delta, time);
    this.updateReticle(delta);
  }

  private updateSpellSelection() {
    const keyboard = this.input.keyboard;
    if (keyboard.getKeyDown("Digit1") || keyboard.getKeyDown("Numpad1")) {
      this.selectSpell(SpellKind.Sunstrike);
      return;
    }
    if (keyboard.getKeyDown("Digit2") || keyboard.getKeyDown("Numpad2")) {
      this.selectSpell(SpellKind.Riftlash);
      return;
    }
    if (keyboard.getKeyDown("Digit3") || keyboard.getKeyDown("Numpad3")) {
      this.selectSpell(SpellKind.Frostbind);
      return;
    }
    if (keyboard.getKeyDown("KeyQ")) {
      this.selectNextSpell();
      return;
    }
    if (
      this.input.xr.gamepads.right?.getButtonDown(InputComponent.B_Button) ||
      this.input.xr.gamepads.left?.getButtonDown(InputComponent.Y_Button)
    ) {
      this.selectNextSpell();
    }
  }

  private selectNextSpell() {
    if (this.activeSpell === SpellKind.Sunstrike) {
      this.selectSpell(SpellKind.Riftlash);
      return;
    }
    if (this.activeSpell === SpellKind.Riftlash) {
      this.selectSpell(SpellKind.Frostbind);
      return;
    }
    this.selectSpell(SpellKind.Sunstrike);
  }

  private selectSpell(spell: SpellKindValue) {
    if (spell === this.activeSpell) {
      return;
    }
    this.activeSpell = spell;
    this.updateSpellUI();
  }

  private updateCasting(delta: number) {
    this.castCooldownRemaining = Math.max(0, this.castCooldownRemaining - delta);

    const visibility = this.visibilityState.peek();
    let shouldCast = false;
    if (visibility === VisibilityState.NonImmersive) {
      shouldCast =
        this.pointerCastQueued ||
        this.input.actions.getButtonDown(BROWSER_CAST_ACTION);
    } else if (visibility === VisibilityState.Visible) {
      shouldCast =
        this.input.actions.getButtonDown(XR_CAST_ACTION) ||
        (this.input.xr.gamepads.right?.getButtonDown(InputComponent.Trigger) ??
          false);
    }
    this.pointerCastQueued = false;

    if (!shouldCast || this.castCooldownRemaining > 0) {
      return;
    }
    this.castSpell(visibility === VisibilityState.Visible);
    this.castCooldownRemaining = 0.12;
  }

  private castSpell(isXR: boolean) {
    const spell = SPELLS[this.activeSpell];
    const wand = this.findActiveWand(isXR);
    if (wand?.hasComponent(AudioSource)) {
      AudioUtils.play(wand);
    }

    if (isXR) {
      const raySpace = this.player.raySpaces.right;
      raySpace.getWorldPosition(this.origin);
      raySpace.getWorldQuaternion(this.worldQuaternion);
      this.direction
        .set(0, 0, FORWARD_Z)
        .applyQuaternion(this.worldQuaternion)
        .normalize();
      this.origin.addScaledVector(this.direction, 0.16);
    } else {
      this.camera.getWorldDirection(this.direction).normalize();
      this.camera.getWorldPosition(this.origin);

      const tip = wand?.object3D?.getObjectByName("wand-tip");
      if (tip) {
        tip.getWorldPosition(this.origin);
      } else {
        this.origin.addScaledVector(this.direction, 0.42);
      }
    }

    const projectile = this.acquireProjectile();
    const visual = projectile.object3D;
    if (!(visual instanceof Group)) {
      throw new Error("Pooled spell projectile is missing its Group");
    }

    this.projectileSerial += 1;
    projectile.setValue(SpellProjectile, "active", true);
    projectile.setValue(SpellProjectile, "serial", this.projectileSerial);
    projectile.setValue(SpellProjectile, "lifetime", spell.lifetime);
    projectile.setValue(SpellProjectile, "type", this.activeSpell);
    projectile.setValue(SpellProjectile, "damage", spell.damage);
    projectile.setValue(SpellProjectile, "radius", spell.radius);

    const velocity = projectile.getVectorView(SpellProjectile, "velocity");
    velocity[0] = this.direction.x * spell.speed;
    velocity[1] = this.direction.y * spell.speed;
    velocity[2] = this.direction.z * spell.speed;

    visual.position.copy(this.origin);
    visual.scale.setScalar(1);
    visual.quaternion.setFromUnitVectors(this.forward, this.direction);
    showProjectileVisual(visual, this.activeSpell);
    visual.visible = true;
  }

  private initializeProjectilePool() {
    const resources = createProjectileVisualResources();
    this.projectileResources = resources;
    let warmupProjectile: Group | null = null;

    for (let index = 0; index < SPELL_PROJECTILE_POOL_SIZE; index += 1) {
      const visual = createPooledProjectile(resources, index);
      warmupProjectile ??= visual;
      this.world
        .createTransformEntity(visual, {
          parent: this.world.sceneEntity,
          persistent: true,
        })
        .addComponent(SpellProjectile);
    }

    this.cleanupFuncs.push(() => {
      this.destroyProjectilePool();
    });

    if (!warmupProjectile) {
      throw new Error("Spell projectile pool must contain at least one entity");
    }
    warmupProjectile.visible = true;
    for (const visual of warmupProjectile.children) {
      visual.visible = true;
    }
    this.renderer.compile(this.scene, this.camera);
    warmupProjectile.visible = false;
    for (const visual of warmupProjectile.children) {
      visual.visible = false;
    }
  }

  private destroyProjectilePool() {
    const resources = this.projectileResources;
    if (!resources) {
      return;
    }

    for (const projectile of this.queries.projectiles.entities) {
      if (
        projectile.object3D?.name.startsWith(PROJECTILE_POOL_NAME_PREFIX) ===
        true
      ) {
        projectile.destroy();
      }
    }
    resources.dispose();
    this.projectileResources = null;
  }

  private acquireProjectile(): Entity {
    let oldestProjectile: Entity | undefined;
    let oldestSerial = Number.POSITIVE_INFINITY;

    for (const projectile of this.queries.projectiles.entities) {
      if (projectile.getValue(SpellProjectile, "active") !== true) {
        return projectile;
      }

      const serial = projectile.getValue(SpellProjectile, "serial");
      if (serial !== null && serial < oldestSerial) {
        oldestProjectile = projectile;
        oldestSerial = serial;
      }
    }

    if (!oldestProjectile) {
      throw new Error("Spell projectile pool is empty");
    }
    return oldestProjectile;
  }

  private findActiveWand(isXR: boolean) {
    const wands = this.queries.wands.entities;
    for (const wand of wands) {
      if (wand.getValue(Wand, "xr") === isXR) {
        return wand;
      }
    }
    return undefined;
  }

  private updateProjectiles(delta: number, time: number) {
    const projectiles = this.queries.projectiles.entities;
    for (const projectile of projectiles) {
      if (projectile.getValue(SpellProjectile, "active") !== true) {
        continue;
      }

      const object = projectile.object3D;
      const lifetime = projectile.getValue(SpellProjectile, "lifetime");
      if (!object || lifetime === null) {
        continue;
      }

      const nextLifetime = lifetime - delta;
      if (nextLifetime <= 0) {
        this.deactivateProjectile(projectile);
        continue;
      }
      projectile.setValue(SpellProjectile, "lifetime", nextLifetime);

      const velocity = projectile.getVectorView(SpellProjectile, "velocity");
      object.position.x += velocity[0] * delta;
      object.position.y += velocity[1] * delta;
      object.position.z += velocity[2] * delta;

      const type = projectile.getValue(SpellProjectile, "type");
      if (type === SpellKind.Riftlash) {
        object.rotation.z += delta * 10;
      } else if (type === SpellKind.Frostbind) {
        object.rotation.z -= delta * 5;
        const pulse = 0.92 + Math.sin(time * 12 + projectile.index) * 0.12;
        object.scale.setScalar(pulse);
      }

      if (this.hitTarget(projectile)) {
        this.deactivateProjectile(projectile);
      }
    }
  }

  private deactivateProjectile(projectile: Entity) {
    const object = projectile.object3D;
    if (object) {
      object.visible = false;
      object.scale.setScalar(1);
    }
    projectile.setValue(SpellProjectile, "active", false);
    projectile.setValue(SpellProjectile, "lifetime", 0);
    const velocity = projectile.getVectorView(SpellProjectile, "velocity");
    velocity[0] = 0;
    velocity[1] = 0;
    velocity[2] = 0;
  }

  private hitTarget(projectile: Entity): boolean {
    const projectileObject = projectile.object3D;
    const projectileRadius = projectile.getValue(SpellProjectile, "radius");
    if (!projectileObject || projectileRadius === null) {
      return false;
    }
    projectileObject.getWorldPosition(this.projectilePosition);

    const targets = this.queries.targets.entities;
    for (const target of targets) {
      const resetRemaining = target.getValue(SpellTarget, "resetRemaining");
      const targetRadius = target.getValue(SpellTarget, "radius");
      const targetObject = target.object3D;
      if (
        !targetObject ||
        resetRemaining === null ||
        resetRemaining > 0 ||
        targetRadius === null
      ) {
        continue;
      }

      targetObject.getWorldPosition(this.targetPosition);
      const combinedRadius = projectileRadius + targetRadius;
      if (
        this.projectilePosition.distanceToSquared(this.targetPosition) >
        combinedRadius * combinedRadius
      ) {
        continue;
      }

      this.applyHit(target, projectile);
      return true;
    }

    return this.hitMonster(projectile, projectileRadius);
  }

  private hitMonster(projectile: Entity, projectileRadius: number): boolean {
    for (const monster of this.queries.monsters.entities) {
      const dead = monster.getValue(Monster, "dead");
      const monsterRadius = monster.getValue(Monster, "radius");
      const hitCenterY = monster.getValue(Monster, "hitCenterY");
      const monsterObject = monster.object3D;
      if (
        dead === true ||
        monsterRadius === null ||
        hitCenterY === null ||
        !monsterObject
      ) {
        continue;
      }

      monsterObject.getWorldPosition(this.targetPosition);
      this.targetPosition.y += hitCenterY;
      const combinedRadius = projectileRadius + monsterRadius;
      if (
        this.projectilePosition.distanceToSquared(this.targetPosition) >
        combinedRadius * combinedRadius
      ) {
        continue;
      }

      this.applyMonsterHit(monster, projectile);
      return true;
    }

    return false;
  }

  private applyMonsterHit(monster: Entity, projectile: Entity): void {
    const health = monster.getValue(Monster, "health");
    const hitSequence = monster.getValue(Monster, "hitSequence");
    const damage = projectile.getValue(SpellProjectile, "damage");
    const type = projectile.getValue(SpellProjectile, "type");
    if (
      health === null ||
      hitSequence === null ||
      damage === null ||
      type === null
    ) {
      return;
    }

    const remainingHealth = Math.max(0, health - damage);
    monster.setValue(Monster, "health", remainingHealth);
    monster.setValue(Monster, "lastSpell", type);
    monster.setValue(Monster, "hitSequence", hitSequence + 1);
    if (remainingHealth === 0) {
      monster.setValue(Monster, "dead", true);
    }
    this.reticleHitRemaining = 0.14;
  }

  private applyHit(
    target: Entity,
    projectile: Entity,
  ) {
    const health = target.getValue(SpellTarget, "health");
    const damage = projectile.getValue(SpellProjectile, "damage");
    const type = projectile.getValue(SpellProjectile, "type");
    if (health === null || damage === null || type === null) {
      return;
    }

    target.setValue(SpellTarget, "health", Math.max(0, health - damage));
    target.setValue(SpellTarget, "hitRemaining", TARGET_HIT_DURATION);
    target.setValue(SpellTarget, "lastSpell", type);
    this.reticleHitRemaining = 0.14;

    if (target.hasComponent(AudioSource)) {
      AudioUtils.play(target);
    }

    if (type === SpellKind.Riftlash) {
      const velocity = projectile.getVectorView(SpellProjectile, "velocity");
      const horizontalLength = Math.hypot(velocity[0], velocity[2]);
      if (horizontalLength > 0) {
        const knockback = target.getVectorView(SpellTarget, "knockback");
        knockback[0] = (velocity[0] / horizontalLength) * 0.75;
        knockback[1] = 0.18;
        knockback[2] = (velocity[2] / horizontalLength) * 0.75;
      }
    } else if (type === SpellKind.Frostbind) {
      target.setValue(SpellTarget, "frozenRemaining", 1.65);
    }

    if (health - damage > 0) {
      return;
    }
    target.setValue(
      SpellTarget,
      "resetRemaining",
      TARGET_DEFEAT_DURATION,
    );
    if (target.getValue(SpellTarget, "completed") !== true) {
      target.setValue(SpellTarget, "completed", true);
      this.score += 1;
      this.updateScoreUI();
    }
  }

  private updateTargets(delta: number, time: number) {
    const targets = this.queries.targets.entities;
    for (const target of targets) {
      this.updateTarget(target, delta, time);
    }
  }

  private updateTarget(
    target: Entity,
    delta: number,
    time: number,
  ) {
    const object = target.object3D;
    if (!object) {
      return;
    }

    if (target.getValue(SpellTarget, "initialized") !== true) {
      const home = target.getVectorView(SpellTarget, "homePosition");
      home[0] = object.position.x;
      home[1] = object.position.y;
      home[2] = object.position.z;
      target.setValue(SpellTarget, "homeRotationY", object.rotation.y);
      target.setValue(SpellTarget, "initialized", true);
    }

    const home = target.getVectorView(SpellTarget, "homePosition");
    const homeRotationY = target.getValue(SpellTarget, "homeRotationY");
    const resetRemaining = target.getValue(SpellTarget, "resetRemaining");
    if (homeRotationY === null || resetRemaining === null) {
      return;
    }

    if (resetRemaining > 0) {
      const nextReset = resetRemaining - delta;
      if (nextReset <= 0) {
        this.resetTarget(target, homeRotationY);
        return;
      }

      target.setValue(SpellTarget, "resetRemaining", nextReset);
      const scale = Math.max(0.035, nextReset / TARGET_DEFEAT_DURATION);
      object.scale.setScalar(scale);
      object.rotation.y += delta * 8;
      object.rotation.z += delta * 3.5;
      object.position.y = home[1] + (1 - scale) * 0.7;
      return;
    }

    const frozenRemaining = target.getValue(SpellTarget, "frozenRemaining");
    const hitRemaining = target.getValue(SpellTarget, "hitRemaining");
    const lastSpell = target.getValue(SpellTarget, "lastSpell");
    if (
      frozenRemaining === null ||
      hitRemaining === null ||
      lastSpell === null
    ) {
      return;
    }

    const nextFrozen = Math.max(0, frozenRemaining - delta);
    const nextHit = Math.max(0, hitRemaining - delta);
    target.setValue(SpellTarget, "frozenRemaining", nextFrozen);
    target.setValue(SpellTarget, "hitRemaining", nextHit);

    const knockback = target.getVectorView(SpellTarget, "knockback");
    const knockbackDecay = Math.exp(-4.2 * delta);
    knockback[0] *= knockbackDecay;
    knockback[1] *= knockbackDecay;
    knockback[2] *= knockbackDecay;

    const isFrozen = nextFrozen > 0;
    const hoverAmplitude = isFrozen ? 0.018 : 0.085;
    const hoverSpeed = isFrozen ? 0.65 : 1.8;
    object.position.x = home[0] + knockback[0];
    object.position.y =
      home[1] +
      knockback[1] +
      Math.sin(time * hoverSpeed + target.index * 0.83) * hoverAmplitude;
    object.position.z = home[2] + knockback[2];
    object.rotation.y =
      homeRotationY + time * (isFrozen ? 0.08 : 0.55) + target.index * 0.17;

    let scale = isFrozen ? 0.96 : 1;
    if (nextHit > 0) {
      const hitProgress = 1 - nextHit / TARGET_HIT_DURATION;
      scale += Math.sin(hitProgress * Math.PI) * 0.2;
    }
    object.scale.setScalar(scale);

    if (lastSpell === SpellKind.Riftlash && nextHit > 0) {
      object.rotation.z = Math.sin(nextHit * 34) * 0.22;
    } else {
      object.rotation.z *= Math.exp(-10 * delta);
    }
  }

  private resetTarget(
    target: Entity,
    homeRotationY: number,
  ) {
    const object = target.object3D;
    const maxHealth = target.getValue(SpellTarget, "maxHealth");
    if (!object || maxHealth === null) {
      return;
    }

    target.setValue(SpellTarget, "health", maxHealth);
    target.setValue(SpellTarget, "hitRemaining", 0);
    target.setValue(SpellTarget, "frozenRemaining", 0);
    target.setValue(SpellTarget, "resetRemaining", 0);
    const knockback = target.getVectorView(SpellTarget, "knockback");
    knockback[0] = 0;
    knockback[1] = 0;
    knockback[2] = 0;

    const home = target.getVectorView(SpellTarget, "homePosition");
    object.position.set(home[0], home[1], home[2]);
    object.rotation.set(0, homeRotationY, 0);
    object.scale.setScalar(1);
  }

  private updateWandVisibility(wand: Entity) {
    const object = wand.object3D;
    const isXRWand = wand.getValue(Wand, "xr");
    if (!object || isXRWand === null) {
      return;
    }
    const inXR = this.visibilityState.peek() !== VisibilityState.NonImmersive;
    object.visible = isXRWand === inXR;
  }

  private updateAllWandVisibility() {
    const wands = this.queries.wands.entities;
    for (const wand of wands) {
      this.updateWandVisibility(wand);
    }
  }

  private updateSpellUI() {
    const spell = SPELLS[this.activeSpell];
    if (this.activeSpellElement) {
      this.activeSpellElement.textContent = spell.name;
    }
    if (this.spellDescriptionElement) {
      this.spellDescriptionElement.textContent = spell.description;
    }
    if (this.reticleElement) {
      this.reticleElement.dataset.spell = spell.name;
      this.reticleElement.style.setProperty("--spell-color", spell.cssColor);
      this.reticleElement.style.borderColor = spell.cssColor;
      this.reticleElement.style.boxShadow = `0 0 14px ${spell.cssColor}`;
    }
  }

  private updateScoreUI() {
    if (this.scoreElement) {
      this.scoreElement.textContent = `${this.score} / ${this.queries.targets.entities.size}`;
    }
  }

  private updateReticle(delta: number) {
    this.reticleHitRemaining = Math.max(0, this.reticleHitRemaining - delta);
    const showingHit = this.reticleHitRemaining > 0;
    if (showingHit === this.reticleShowingHit) {
      return;
    }
    this.reticleShowingHit = showingHit;
    this.reticleElement?.classList.toggle("hit", showingHit);
  }
}
