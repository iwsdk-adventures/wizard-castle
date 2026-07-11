import {
  type Entity,
  Mesh,
  Types,
  Vector3,
  type World,
  createComponent,
  createSystem,
} from "@iwsdk/core";

import { InferiCharacter } from "./characters/inferi-character.js";

type InferiUpdateInput = Parameters<InferiCharacter["update"]>[1];

const MAX_MONSTERS = 3;
const MONSTER_HEALTH = 4;
const MONSTER_RADIUS = 0.72;
const MONSTER_HIT_CENTER_Y = 1;
const PLAYER_HEAD_HEIGHT = 1.6;
const SAME_FLOOR_TOLERANCE = 1.35;
const CHASE_DISTANCE = 9;
const ATTACK_DISTANCE = 1.7;
const ATTACK_IMPACT_DISTANCE = 2.15;
const ATTACK_COOLDOWN = 1.45;
const ENDPOINT_REACHED_DISTANCE = 0.3;
const PATROL_LANE_PADDING = 0.7;
const PLAYER_LANE_MARGIN = 0.8;

const CHASE_DISTANCE_SQUARED = CHASE_DISTANCE * CHASE_DISTANCE;
const ATTACK_DISTANCE_SQUARED = ATTACK_DISTANCE * ATTACK_DISTANCE;
const ATTACK_IMPACT_DISTANCE_SQUARED =
  ATTACK_IMPACT_DISTANCE * ATTACK_IMPACT_DISTANCE;
const ENDPOINT_REACHED_DISTANCE_SQUARED =
  ENDPOINT_REACHED_DISTANCE * ENDPOINT_REACHED_DISTANCE;

export const Monster = createComponent("Monster", {
  health: { type: Types.Float32, default: MONSTER_HEALTH },
  maxHealth: { type: Types.Float32, default: MONSTER_HEALTH },
  radius: { type: Types.Float32, default: MONSTER_RADIUS },
  hitCenterY: { type: Types.Float32, default: MONSTER_HIT_CENTER_Y },
  lastSpell: { type: Types.Int8, default: -1 },
  hitSequence: { type: Types.Int32, default: 0 },
  handledHitSequence: { type: Types.Int32, default: 0 },
  dead: { type: Types.Boolean, default: false },
  deathRequested: { type: Types.Boolean, default: false },
  patrolA: { type: Types.Vec3, default: [0, 0, 0] },
  patrolB: { type: Types.Vec3, default: [0, 0, 0] },
  patrolMin: { type: Types.Vec3, default: [0, 0, 0] },
  patrolMax: { type: Types.Vec3, default: [0, 0, 0] },
  patrolEndpoint: { type: Types.Int32, default: 1 },
  attackCooldown: { type: Types.Float32, default: 0 },
  attackEffects: { type: Types.Int32, default: 0 },
});

export async function spawnInferi(
  world: World,
  paths: readonly (readonly Vector3[])[],
): Promise<void> {
  let spawned = 0;

  for (const path of paths) {
    if (spawned >= MAX_MONSTERS) {
      break;
    }
    if (path.length < 2) {
      throw new Error("An Inferi patrol path needs at least two points");
    }

    const patrolA = path[0];
    const patrolB = path[path.length - 1];
    const attackPlayerPosition = new Vector3();
    const attackMonsterPosition = new Vector3();
    const initialVelocity = new Vector3();
    let patrolMinX = Number.POSITIVE_INFINITY;
    let patrolMinZ = Number.POSITIVE_INFINITY;
    let patrolMaxX = Number.NEGATIVE_INFINITY;
    let patrolMaxZ = Number.NEGATIVE_INFINITY;
    for (const point of path) {
      patrolMinX = Math.min(patrolMinX, point.x);
      patrolMinZ = Math.min(patrolMinZ, point.z);
      patrolMaxX = Math.max(patrolMaxX, point.x);
      patrolMaxZ = Math.max(patrolMaxZ, point.z);
    }
    patrolMinX -= PATROL_LANE_PADDING;
    patrolMinZ -= PATROL_LANE_PADDING;
    patrolMaxX += PATROL_LANE_PADDING;
    patrolMaxZ += PATROL_LANE_PADDING;
    let needsPlacement = true;
    let monsterEntity: Entity | undefined;

    const applyMotionOutput = (
      desiredVelocity: Vector3,
      delta: number,
      movingCharacter: InferiCharacter,
    ) => {
      if (needsPlacement) {
        movingCharacter.position.copy(patrolA);
        needsPlacement = false;
      }
      movingCharacter.position.addScaledVector(desiredVelocity, delta);
      movingCharacter.position.x = Math.max(
        patrolMinX,
        Math.min(patrolMaxX, movingCharacter.position.x),
      );
      movingCharacter.position.z = Math.max(
        patrolMinZ,
        Math.min(patrolMaxZ, movingCharacter.position.z),
      );
    };

    const character = await InferiCharacter.create({
      applyMotionOutput,
      onAttackImpact: (_event, attackingCharacter) => {
        if (!monsterEntity) {
          throw new Error("Inferi attack fired before its entity was created");
        }

        world.camera.getWorldPosition(attackPlayerPosition);
        attackingCharacter.getWorldPosition(attackMonsterPosition);
        const sameFloor =
          Math.abs(
            attackPlayerPosition.y -
              PLAYER_HEAD_HEIGHT -
              attackMonsterPosition.y,
          ) <= SAME_FLOOR_TOLERANCE;
        const horizontalX = attackPlayerPosition.x - attackMonsterPosition.x;
        const horizontalZ = attackPlayerPosition.z - attackMonsterPosition.z;
        const playerIsInRange =
          sameFloor &&
          horizontalX * horizontalX + horizontalZ * horizontalZ <=
            ATTACK_IMPACT_DISTANCE_SQUARED;

        if (!playerIsInRange) {
          return;
        }

        const attackEffects = monsterEntity.getValue(Monster, "attackEffects");
        if (attackEffects === null) {
          throw new Error("Inferi is missing its attack effect counter");
        }
        monsterEntity.setValue(Monster, "attackEffects", attackEffects + 1);
      },
    });

    character.name = `Inferi-${spawned + 1}`;
    configureMonsterShadows(character);
    applyMotionOutput(initialVelocity, 0, character);

    monsterEntity = world.createTransformEntity(character, {
      parent: world.sceneEntity,
    });
    monsterEntity.addComponent(Monster, {
      health: MONSTER_HEALTH,
      maxHealth: MONSTER_HEALTH,
      radius: MONSTER_RADIUS,
      hitCenterY: MONSTER_HIT_CENTER_Y,
      patrolA: [patrolA.x, patrolA.y, patrolA.z],
      patrolB: [patrolB.x, patrolB.y, patrolB.z],
      patrolMin: [patrolMinX, patrolA.y, patrolMinZ],
      patrolMax: [patrolMaxX, patrolA.y, patrolMaxZ],
      patrolEndpoint: 1,
      attackCooldown: spawned * 0.28,
    });

    spawned += 1;
  }
}

export class MonsterSystem extends createSystem({
  monsters: { required: [Monster] },
}) {
  private playerHeadPosition!: Vector3;
  private monsterPosition!: Vector3;
  private moveDirection!: Vector3;
  private headDirection!: Vector3;
  private updateInput!: InferiUpdateInput;
  private destroyedCharacters!: WeakSet<InferiCharacter>;
  private monsterStatusElement: HTMLElement | null = null;
  private displayedAliveCount = -1;

  init() {
    this.playerHeadPosition = new Vector3();
    this.monsterPosition = new Vector3();
    this.moveDirection = new Vector3();
    this.headDirection = new Vector3();
    this.updateInput = {
      aimDirection: null,
      moveDirection: null,
      headDirection: null,
      isRunning: false,
      isRevived: false,
    };
    this.destroyedCharacters = new WeakSet();
    this.monsterStatusElement = document.getElementById("monster-status");

    this.cleanupFuncs.push(
      this.queries.monsters.subscribe("disqualify", (entity) => {
        this.destroyCharacter(entity);
      }),
      () => {
        for (const entity of this.queries.monsters.entities) {
          this.destroyCharacter(entity);
        }
      },
    );
  }

  update(delta: number) {
    const monsters = this.queries.monsters.entities;
    if (monsters.size === 0) {
      this.updateMonsterStatus(0);
      return;
    }

    this.player.head.getWorldPosition(this.playerHeadPosition);
    let aliveCount = 0;

    for (const entity of monsters) {
      if (this.updateMonster(entity, delta)) {
        aliveCount += 1;
      }
    }

    this.updateMonsterStatus(aliveCount);
  }

  private updateMonster(entity: Entity, delta: number): boolean {
    const character = requireInferiCharacter(entity);
    const health = requireNumber(entity, "health");
    const isDead = entity.getValue(Monster, "dead") === true || health <= 0;

    if (isDead && entity.getValue(Monster, "dead") !== true) {
      entity.setValue(Monster, "dead", true);
    }

    this.handleSpellReaction(entity, character, isDead);

    if (isDead) {
      this.updateCharacter(character, delta, null, null, false);
      return false;
    }

    const nextCooldown = Math.max(
      0,
      requireNumber(entity, "attackCooldown") - delta,
    );
    entity.setValue(Monster, "attackCooldown", nextCooldown);

    character.getWorldPosition(this.monsterPosition);
    this.headDirection
      .copy(this.playerHeadPosition)
      .sub(this.monsterPosition);
    this.headDirection.y = 0;

    const horizontalDistanceSquared = this.headDirection.lengthSq();
    const playerFloorY = this.playerHeadPosition.y - PLAYER_HEAD_HEIGHT;
    const playerIsOnSameFloor =
      Math.abs(playerFloorY - this.monsterPosition.y) <= SAME_FLOOR_TOLERANCE;
    const patrolMin = entity.getVectorView(Monster, "patrolMin");
    const patrolMax = entity.getVectorView(Monster, "patrolMax");
    const playerIsNearPatrolLane =
      this.playerHeadPosition.x >= patrolMin[0] - PLAYER_LANE_MARGIN &&
      this.playerHeadPosition.x <= patrolMax[0] + PLAYER_LANE_MARGIN &&
      this.playerHeadPosition.z >= patrolMin[2] - PLAYER_LANE_MARGIN &&
      this.playerHeadPosition.z <= patrolMax[2] + PLAYER_LANE_MARGIN;
    const shouldChase =
      playerIsOnSameFloor &&
      playerIsNearPatrolLane &&
      horizontalDistanceSquared <= CHASE_DISTANCE_SQUARED;

    if (shouldChase) {
      this.updateChase(
        entity,
        character,
        horizontalDistanceSquared,
        nextCooldown,
        delta,
      );
      return true;
    }

    this.updatePatrol(entity, character, delta);
    return true;
  }

  private updateChase(
    entity: Entity,
    character: InferiCharacter,
    horizontalDistanceSquared: number,
    cooldown: number,
    delta: number,
  ) {
    if (this.headDirection.lengthSq() > 0) {
      this.headDirection.normalize();
    }

    if (horizontalDistanceSquared <= ATTACK_DISTANCE_SQUARED) {
      if (cooldown <= 0) {
        character.requestAction("attack");
        entity.setValue(Monster, "attackCooldown", ATTACK_COOLDOWN);
      }

      this.updateCharacter(
        character,
        delta,
        null,
        this.headDirection,
        false,
      );
      return;
    }

    this.moveDirection.copy(this.headDirection);
    this.updateCharacter(
      character,
      delta,
      this.moveDirection,
      this.headDirection,
      true,
    );
  }

  private updatePatrol(
    entity: Entity,
    character: InferiCharacter,
    delta: number,
  ) {
    const endpoint = requireNumber(entity, "patrolEndpoint");
    const patrolTarget = entity.getVectorView(
      Monster,
      endpoint === 0 ? "patrolA" : "patrolB",
    );

    this.moveDirection.set(
      patrolTarget[0] - character.position.x,
      0,
      patrolTarget[2] - character.position.z,
    );

    if (this.moveDirection.lengthSq() <= ENDPOINT_REACHED_DISTANCE_SQUARED) {
      entity.setValue(Monster, "patrolEndpoint", endpoint === 0 ? 1 : 0);
      this.updateCharacter(character, delta, null, null, false);
      return;
    }

    this.moveDirection.normalize();
    this.headDirection.copy(this.moveDirection);
    this.updateCharacter(
      character,
      delta,
      this.moveDirection,
      this.headDirection,
      false,
    );
  }

  private handleSpellReaction(
    entity: Entity,
    character: InferiCharacter,
    isDead: boolean,
  ) {
    const hitSequence = requireNumber(entity, "hitSequence");
    const handledHitSequence = requireNumber(entity, "handledHitSequence");
    if (hitSequence !== handledHitSequence) {
      entity.setValue(Monster, "handledHitSequence", hitSequence);
      if (!isDead) {
        character.requestAction("hit");
      }
    }

    if (!isDead || entity.getValue(Monster, "deathRequested") === true) {
      return;
    }

    character.requestAction("die");
    entity.setValue(Monster, "deathRequested", true);
  }

  private updateMonsterStatus(aliveCount: number) {
    if (aliveCount === this.displayedAliveCount) {
      return;
    }
    this.displayedAliveCount = aliveCount;

    if (!this.monsterStatusElement) {
      return;
    }
    if (aliveCount === 0) {
      this.monsterStatusElement.textContent = "Castle cleared";
      return;
    }

    this.monsterStatusElement.textContent = `${aliveCount} ${
      aliveCount === 1 ? "Inferi remains" : "Inferi remain"
    }`;
  }

  private updateCharacter(
    character: InferiCharacter,
    delta: number,
    moveDirection: Vector3 | null,
    headDirection: Vector3 | null,
    isRunning: boolean,
  ) {
    this.updateInput.moveDirection = moveDirection;
    this.updateInput.headDirection = headDirection;
    this.updateInput.isRunning = isRunning;
    character.update(delta, this.updateInput);
  }

  private destroyCharacter(entity: Entity) {
    const character = entity.object3D;
    if (
      !(character instanceof InferiCharacter) ||
      this.destroyedCharacters.has(character)
    ) {
      return;
    }

    character.destroy();
    this.destroyedCharacters.add(character);
  }
}

function configureMonsterShadows(character: InferiCharacter) {
  character.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }
    object.castShadow = false;
    object.receiveShadow = true;
  });
}

function requireInferiCharacter(entity: Entity): InferiCharacter {
  const object = entity.object3D;
  if (!(object instanceof InferiCharacter)) {
    throw new Error(`Monster entity ${entity.index} is not an InferiCharacter`);
  }
  return object;
}

type NumericMonsterField =
  | "health"
  | "hitSequence"
  | "handledHitSequence"
  | "patrolEndpoint"
  | "attackCooldown"
  | "attackEffects";

function requireNumber(entity: Entity, field: NumericMonsterField): number {
  const value = entity.getValue(Monster, field);
  if (value === null) {
    throw new Error(`Monster entity ${entity.index} is missing ${field}`);
  }
  return value;
}
