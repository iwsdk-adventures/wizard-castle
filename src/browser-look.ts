import { createSystem, VisibilityState } from "@iwsdk/core";

const LOOK_SENSITIVITY = 0.0018;
const MAX_PITCH = Math.PI * 0.48;

export class BrowserLookSystem extends createSystem() {
  private yaw = 0;
  private pitch = 0;
  private dragging = false;
  private pointerX = 0;
  private pointerY = 0;

  init() {
    this.camera.rotation.order = "YXZ";
    this.yaw = this.camera.rotation.y;
    this.pitch = this.camera.rotation.x;

    const canvas = this.renderer.domElement;

    const rotate = (movementX: number, movementY: number) => {
      this.yaw -= movementX * LOOK_SENSITIVITY;
      this.pitch -= movementY * LOOK_SENSITIVITY;
      this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch));
      this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    };

    const onPointerDown = (event: PointerEvent) => {
      if (this.visibilityState.value !== VisibilityState.NonImmersive) {
        return;
      }

      this.dragging = true;
      this.pointerX = event.clientX;
      this.pointerY = event.clientY;

      if (event.pointerType === "mouse" && document.pointerLockElement !== canvas) {
        canvas.requestPointerLock();
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (this.visibilityState.value !== VisibilityState.NonImmersive) {
        return;
      }

      if (document.pointerLockElement === canvas) {
        rotate(event.movementX, event.movementY);
        return;
      }

      if (!this.dragging || event.pointerType === "mouse") {
        return;
      }

      rotate(event.clientX - this.pointerX, event.clientY - this.pointerY);
      this.pointerX = event.clientX;
      this.pointerY = event.clientY;
    };

    const onPointerUp = () => {
      this.dragging = false;
    };

    const preventContextMenu = (event: MouseEvent) => event.preventDefault();

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("contextmenu", preventContextMenu);

    this.cleanupFuncs.push(() => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("contextmenu", preventContextMenu);
    });
  }
}
