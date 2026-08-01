import {
  ACESFilmicToneMapping,
  AssetManifest,
  AssetType,
  AudioSource,
  DirectionalLight,
  DomeGradient,
  EnvironmentType,
  FogExp2,
  LocomotionEnvironment,
  PCFSoftShadowMap,
  PlaybackMode,
  RayInteractable,
  SessionMode,
  VisibilityState,
  World,
} from "@iwsdk/core";

import { Broom, BroomSystem, createBroom } from "./broom.js";
import { BrowserLookSystem } from "./browser-look.js";
import {
  createCastle,
  createCastleCollisionEnvironment,
  createCastleMaterials,
} from "./castle.js";
import {
  createPracticeTarget,
  createWand,
  SpellSystem,
  SpellTarget,
  Wand,
} from "./spells.js";
import { MonsterSystem, spawnInferi } from "./monsters.js";

const assets: AssetManifest = {
  stoneBase: texture("stone-bricks-wall-04_baseColor.png"),
  stoneNormal: texture("stone-bricks-wall-04_normal.png"),
  stoneRoughness: texture("stone-bricks-wall-04_roughness.png"),
  stoneAO: texture("stone-bricks-wall-04_ambientOcclusion.png"),

  roofBase: texture("roof-tiles-10_baseColor.png"),
  roofNormal: texture("roof-tiles-10_normal.png"),
  roofRoughness: texture("roof-tiles-10_roughness.png"),
  roofAO: texture("roof-tiles-10_ambientOcclusion.png"),
  roofMetallic: texture("roof-tiles-10_metallic.png"),

  woodBase: texture("wood-planks-14_baseColor.png"),
  woodNormal: texture("wood-planks-14_normal.png"),
  woodRoughness: texture("wood-planks-14_roughness.png"),
  woodAO: texture("wood-planks-14_ambientOcclusion.png"),
  woodMetallic: texture("wood-planks-14_metallic.png"),

  cobbleBase: texture("cobblestone-02_baseColor.png"),
  cobbleNormal: texture("cobblestone-02_normal.png"),
  cobbleRoughness: texture("cobblestone-02_roughness.png"),

  grassBase: texture("grass-with-rocks-01_baseColor.png"),
  grassNormal: texture("grass-with-rocks-01_normal.png"),
  grassRoughness: texture("grass-with-rocks-01_roughness.png"),
  grassAO: texture("grass-with-rocks-01_ambientOcclusion.png"),

  castSound: {
    url: "./sound-effects/spirit-blast-magic-lantern-fire-sound-effect-mystical-whoosh-and-crackle-ethereal-energy.mp3",
    type: AssetType.Audio,
    priority: "critical",
  },
  impactSound: {
    url: "./sound-effects/explosion-small.mp3",
    type: AssetType.Audio,
    priority: "critical",
  },
};

function texture(fileName: string) {
  return {
    // Document-relative so the build also runs when mounted under a subpath.
    url: `./${fileName}`,
    type: AssetType.Texture,
    priority: "critical" as const,
  };
}

async function start() {
  const container = document.querySelector<HTMLDivElement>("#scene-container");
  if (!container) {
    throw new Error("Missing #scene-container");
  }

  const world = await World.create(container, {
    assets,
    render: {
      camera: { position: [0, 1.65, 0] },
      near: 0.06,
      far: 180,
      defaultLighting: false,
    },
    xr: {
      sessionMode: SessionMode.ImmersiveVR,
      offer: "once",
      features: { handTracking: true, layers: false },
    },
    features: {
      locomotion: {
        useWorker: false,
        initialPlayerPosition: [0, 0.3, 18],
        browserControls: true,
        enableJumping: true,
      },
      grabbing: false,
      physics: false,
      sceneUnderstanding: false,
      environmentRaycast: false,
    },
  });

  world.renderer.toneMapping = ACESFilmicToneMapping;
  world.renderer.toneMappingExposure = 0.9;
  world.renderer.shadowMap.enabled = true;
  world.renderer.shadowMap.type = PCFSoftShadowMap;
  world.scene.fog = new FogExp2(0x0b1020, 0.0115);

  world.activeLevel.value.addComponent(DomeGradient, {
    sky: [0.015, 0.025, 0.08, 1],
    equator: [0.07, 0.09, 0.16, 1],
    ground: [0.025, 0.03, 0.045, 1],
    intensity: 0.8,
  });

  const castle = createCastle(createCastleMaterials());
  configureMoonShadows(castle.root.getObjectByName("Moonlight"));
  world.createTransformEntity(castle.root);
  world
    .createTransformEntity(createCastleCollisionEnvironment())
    .addComponent(LocomotionEnvironment, { type: EnvironmentType.STATIC });

  for (let index = 0; index < castle.targetPositions.length; index += 1) {
    const target = createPracticeTarget(index);
    target.position.copy(castle.targetPositions[index]);
    world
      .createTransformEntity(target)
      .addComponent(RayInteractable)
      .addComponent(SpellTarget)
      .addComponent(AudioSource, {
        src: "impactSound",
        volume: 0.38,
        positional: true,
        refDistance: 2,
        maxDistance: 28,
        playbackMode: PlaybackMode.Overlap,
        maxInstances: 3,
      });
  }

  world
    .createTransformEntity(createWand(false), {
      parent: world.cameraEntity,
      persistent: true,
    })
    .addComponent(Wand, { xr: false })
    .addComponent(AudioSource, {
      src: "castSound",
      volume: 0.34,
      positional: false,
      playbackMode: PlaybackMode.Overlap,
      maxInstances: 4,
    });

  world
    .createTransformEntity(createWand(true), {
      parent: world.playerSpaceEntities.gripSpaces.right,
      persistent: true,
    })
    .addComponent(Wand, { xr: true })
    .addComponent(AudioSource, {
      src: "castSound",
      volume: 0.4,
      positional: true,
      refDistance: 0.8,
      maxDistance: 12,
      playbackMode: PlaybackMode.Overlap,
      maxInstances: 4,
    });

  const courtyardBroom = createBroom();
  courtyardBroom.position.copy(castle.broomPosition);
  world
    .createTransformEntity(courtyardBroom)
    .addComponent(RayInteractable)
    .addComponent(Broom, { mountedView: false, homeY: castle.broomPosition.y });

  world
    .createTransformEntity(createBroom(true), {
      parent: world.cameraEntity,
      persistent: true,
    })
    .addComponent(Broom, { mountedView: true });

  world
    .registerSystem(BrowserLookSystem)
    .registerSystem(SpellSystem)
    .registerSystem(MonsterSystem)
    .registerSystem(BroomSystem);

  await spawnInferi(world, castle.monsterPaths);

  setupXRButton(world);
  revealExperience();

}

function configureMoonShadows(object: ReturnType<World["scene"]["getObjectByName"]>) {
  if (!(object instanceof DirectionalLight)) {
    return;
  }

  object.castShadow = true;
  object.shadow.mapSize.set(1024, 1024);
  object.shadow.camera.left = -24;
  object.shadow.camera.right = 24;
  object.shadow.camera.top = 24;
  object.shadow.camera.bottom = -24;
  object.shadow.camera.near = 1;
  object.shadow.camera.far = 70;
  object.shadow.bias = -0.0008;
}

function setupXRButton(world: World) {
  const button = document.querySelector<HTMLButtonElement>("#enter-xr");
  if (!button) {
    return;
  }

  button.addEventListener("click", () => {
    if (world.visibilityState.peek() === VisibilityState.NonImmersive) {
      world.launchXR();
      return;
    }
    world.exitXR();
  });

  world.visibilityState.subscribe((state) => {
    button.textContent =
      state === VisibilityState.NonImmersive
        ? "Enter immersive mode"
        : "Exit immersive mode";
  });
}

function revealExperience() {
  requestAnimationFrame(() => {
    document.querySelector("#loading")?.classList.add("ready");
  });
}

void start().catch((error: unknown) => {
  console.error("Failed to summon the castle", error);
  const loading = document.querySelector<HTMLElement>("#loading");
  if (loading) {
    loading.textContent = "The castle could not be summoned · check the console";
  }
});
