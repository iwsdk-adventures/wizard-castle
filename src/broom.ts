import {
  BoxGeometry,
  ConeGeometry,
  createComponent,
  createSystem,
  CylinderGeometry,
  Group,
  InputComponent,
  LocomotionSystem,
  Mesh,
  MeshStandardMaterial,
  Pressed,
  Quaternion,
  TorusGeometry,
  Types,
  Vector3,
  VisibilityState,
} from "@iwsdk/core";

export const Broom = createComponent("Broom", {
  mountedView: { type: Types.Boolean, default: false },
  homeY: { type: Types.Float32, default: 0 },
});

const UP = new Vector3(0, 1, 0);
const FLIGHT_SPEED = 8;
const BOOST_SPEED = 14;

export function createBroom(mountedView = false) {
  const broom = new Group();
  broom.name = mountedView ? "MountedBroom" : "CourtyardBroom";

  const wood = new MeshStandardMaterial({
    color: 0x5a2f18,
    roughness: 0.65,
    metalness: 0.05,
  });
  const twig = new MeshStandardMaterial({
    color: 0x8b552a,
    roughness: 0.95,
  });
  const brass = new MeshStandardMaterial({
    color: 0xc49b42,
    roughness: 0.32,
    metalness: 0.72,
  });

  const handle = new Mesh(new CylinderGeometry(0.025, 0.035, 1.75, 10), wood);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = -0.05;
  handle.castShadow = true;
  broom.add(handle);

  const brush = new Mesh(new ConeGeometry(0.23, 0.62, 12, 1, true), twig);
  brush.rotation.x = -Math.PI / 2;
  brush.position.z = 1.03;
  brush.castShadow = true;
  broom.add(brush);

  for (let index = 0; index < 8; index += 1) {
    const bristle = new Mesh(new BoxGeometry(0.018, 0.018, 0.58), twig);
    const angle = (index / 8) * Math.PI * 2;
    bristle.position.set(Math.cos(angle) * 0.1, Math.sin(angle) * 0.1, 1.04);
    bristle.rotation.set(Math.sin(angle) * 0.1, Math.cos(angle) * 0.1, 0);
    broom.add(bristle);
  }

  const binding = new Mesh(new TorusGeometry(0.12, 0.026, 6, 16), brass);
  binding.rotation.x = Math.PI / 2;
  binding.position.z = 0.72;
  broom.add(binding);

  const footrest = new Mesh(new BoxGeometry(0.52, 0.035, 0.045), brass);
  footrest.position.set(0, -0.08, 0.2);
  broom.add(footrest);

  if (mountedView) {
    broom.position.set(0.28, -0.52, -1.05);
    broom.rotation.x = -0.08;
    broom.scale.setScalar(0.78);
    broom.visible = false;
  } else {
    broom.rotation.z = Math.PI / 2;
  }

  return broom;
}

export class BroomSystem extends createSystem({
  brooms: { required: [Broom] },
  selectedBrooms: { required: [Broom, Pressed] },
}) {
  private riding = false;
  private flightPosition!: Vector3;
  private velocity!: Vector3;
  private desiredVelocity!: Vector3;
  private forward!: Vector3;
  private right!: Vector3;
  private viewQuaternion!: Quaternion;

  init() {
    this.flightPosition = new Vector3();
    this.velocity = new Vector3();
    this.desiredVelocity = new Vector3();
    this.forward = new Vector3();
    this.right = new Vector3();
    this.viewQuaternion = new Quaternion();

    this.queries.brooms.subscribe("qualify", (entity) => {
      if (entity.getValue(Broom, "mountedView") === true) {
        return;
      }
      const object = entity.object3D;
      if (object) {
        entity.setValue(Broom, "homeY", object.position.y);
      }
    });

    this.queries.selectedBrooms.subscribe("qualify", (entity) => {
      if (entity.getValue(Broom, "mountedView") !== true) {
        this.mount();
      }
    });
  }

  update(delta: number, time: number) {
    if (!this.riding) {
      this.animatePickup(time);
      if (this.input.keyboard.getKeyDown("KeyB")) {
        this.mount();
      }
      return;
    }

    this.updateFlight(delta);
  }

  private mount() {
    if (this.riding) {
      return;
    }

    this.riding = true;
    this.flightPosition.copy(this.player.position);
    this.flightPosition.y += 0.45;
    this.velocity.set(0, 0, 0);

    this.world.getSystem(LocomotionSystem)?.stop();

    for (const entity of this.queries.brooms.entities) {
      const object = entity.object3D;
      if (!object) {
        continue;
      }
      object.visible = entity.getValue(Broom, "mountedView") === true;
    }

    const status = document.getElementById("broom-status");
    if (status) {
      status.textContent = "Broom mounted · WASD steer · Space / Shift climb";
    }
  }

  private animatePickup(time: number) {
    for (const entity of this.queries.brooms.entities) {
      if (entity.getValue(Broom, "mountedView") === true) {
        continue;
      }
      const object = entity.object3D;
      if (!object) {
        continue;
      }
      const homeY = entity.getValue(Broom, "homeY") ?? object.position.y;
      object.position.y = homeY + Math.sin(time * 1.8) * 0.06;
      object.rotation.y = Math.sin(time * 0.65) * 0.08;
    }
  }

  private updateFlight(delta: number) {
    const keyboard = this.input.keyboard;
    let forwardInput = Number(keyboard.getKeyPressed("KeyW")) - Number(keyboard.getKeyPressed("KeyS"));
    let strafeInput = Number(keyboard.getKeyPressed("KeyD")) - Number(keyboard.getKeyPressed("KeyA"));
    let climbInput = Number(keyboard.getKeyPressed("Space")) - Number(keyboard.getKeyPressed("ShiftLeft"));

    const leftStick = this.input.xr.gamepads.left?.getAxesValues(InputComponent.Thumbstick);
    const rightStick = this.input.xr.gamepads.right?.getAxesValues(InputComponent.Thumbstick);
    if (leftStick) {
      forwardInput -= leftStick.y;
      strafeInput += leftStick.x;
    }
    if (rightStick) {
      climbInput -= rightStick.y;
    }

    if (this.visibilityState.value === VisibilityState.NonImmersive) {
      this.camera.getWorldDirection(this.forward);
    } else {
      this.player.head.getWorldQuaternion(this.viewQuaternion);
      this.forward.set(0, 0, -1).applyQuaternion(this.viewQuaternion);
    }

    this.right.crossVectors(this.forward, UP).normalize();
    const speed = keyboard.getKeyPressed("ControlLeft") ? BOOST_SPEED : FLIGHT_SPEED;

    this.desiredVelocity
      .copy(this.forward)
      .multiplyScalar(forwardInput)
      .addScaledVector(this.right, strafeInput)
      .addScaledVector(UP, climbInput);

    if (this.desiredVelocity.lengthSq() > 1) {
      this.desiredVelocity.normalize();
    }
    this.desiredVelocity.multiplyScalar(speed);

    const response = 1 - Math.exp(-5 * delta);
    this.velocity.lerp(this.desiredVelocity, response);
    this.flightPosition.addScaledVector(this.velocity, delta);
    this.flightPosition.y = Math.max(1.2, Math.min(42, this.flightPosition.y));
    this.player.position.copy(this.flightPosition);

    for (const entity of this.queries.brooms.entities) {
      if (entity.getValue(Broom, "mountedView") !== true) {
        continue;
      }
      const object = entity.object3D;
      if (!object) {
        continue;
      }
      object.rotation.z = -strafeInput * 0.12;
      object.rotation.x = -0.08 + climbInput * 0.06;
    }
  }
}
