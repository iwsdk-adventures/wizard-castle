import { Group, type Vector3 } from '@iwsdk/core'
import { loadCharacterModel, type CharacterModel } from '@pmndrs/viverse'
import {
  CharacterBehaviorInterpreter,
  type CharacterBehavior,
  type CharacterBehaviorEffectEvent,
  type ActionRequestName,
  type InterpreterUpdateInput,
} from '@drawcall/acta'

export const characterBehavior = {
  "type": "stateMachine",
  "initialState": "idle",
  "states": {
    "idle": {
      "characterBehavior": {
        "type": "loop",
        "characterBehavior": {
          "type": "animation",
          "url": "./humanoid-animation/quaternius-ual2-zombie-idle-loop.glb"
        }
      },
      "transitions": {
        "walk": {
          "type": "and",
          "conditions": [
            {
              "type": "isTrue",
              "input": "isMoving"
            },
            {
              "type": "not",
              "condition": {
                "type": "isTrue",
                "input": "isRunning"
              }
            }
          ]
        },
        "run": {
          "type": "and",
          "conditions": [
            {
              "type": "isTrue",
              "input": "isMoving"
            },
            {
              "type": "isTrue",
              "input": "isRunning"
            }
          ]
        },
        "attack": {
          "type": "action",
          "buffer": 0.2,
          "input": "attack"
        },
        "hit": {
          "type": "action",
          "buffer": 0.3,
          "input": "hit"
        },
        "death": {
          "type": "action",
          "buffer": 0.5,
          "input": "die"
        }
      }
    },
    "walk": {
      "characterBehavior": {
        "type": "loop",
        "characterBehavior": {
          "type": "animation",
          "movement": {
            "allowedDirections": [
              "forward"
            ],
            "speed": 1.15
          },
          "url": "./humanoid-animation/quaternius-ual2-zombie-walk-fwd-loop.glb"
        }
      },
      "transitions": {
        "idle": {
          "type": "not",
          "condition": {
            "type": "isTrue",
            "input": "isMoving"
          }
        },
        "run": {
          "type": "isTrue",
          "input": "isRunning"
        },
        "attack": {
          "type": "action",
          "buffer": 0.2,
          "input": "attack"
        },
        "hit": {
          "type": "action",
          "buffer": 0.3,
          "input": "hit"
        },
        "death": {
          "type": "action",
          "buffer": 0.5,
          "input": "die"
        }
      }
    },
    "run": {
      "characterBehavior": {
        "type": "loop",
        "characterBehavior": {
          "type": "animation",
          "movement": {
            "allowedDirections": [
              "forward"
            ],
            "speed": 2.7
          },
          "url": "./humanoid-animation/quaternius-ual2-zombie-run-fwd-loop.glb"
        }
      },
      "transitions": {
        "idle": {
          "type": "not",
          "condition": {
            "type": "isTrue",
            "input": "isMoving"
          }
        },
        "walk": {
          "type": "and",
          "conditions": [
            {
              "type": "isTrue",
              "input": "isMoving"
            },
            {
              "type": "not",
              "condition": {
                "type": "isTrue",
                "input": "isRunning"
              }
            }
          ]
        },
        "attack": {
          "type": "action",
          "buffer": 0.2,
          "input": "attack"
        },
        "hit": {
          "type": "action",
          "buffer": 0.3,
          "input": "hit"
        },
        "death": {
          "type": "action",
          "buffer": 0.5,
          "input": "die"
        }
      }
    },
    "attack": {
      "characterBehavior": {
        "type": "animation",
        "effects": [
          {
            "at": 0.58,
            "name": "attackImpact"
          }
        ],
        "url": "./humanoid-animation/quaternius-ual2-zombie-scratch.glb"
      },
      "onComplete": "idle",
      "transitions": {
        "hit": {
          "type": "action",
          "buffer": 0.3,
          "input": "hit"
        },
        "death": {
          "type": "action",
          "buffer": 0.5,
          "input": "die"
        }
      }
    },
    "hit": {
      "characterBehavior": {
        "type": "animation",
        "url": "./humanoid-animation/quaternius-ual2-hit-knockback.glb"
      },
      "onComplete": "idle",
      "transitions": {
        "death": {
          "type": "action",
          "buffer": 0.5,
          "input": "die"
        }
      }
    },
    "death": {
      "characterBehavior": {
        "type": "animation",
        "url": "./humanoid-animation/quaternius-ual1-death01.glb"
      },
      "onComplete": "down"
    },
    "down": {
      "characterBehavior": {
        "type": "loop",
        "characterBehavior": {
          "type": "wait",
          "seconds": 1
        }
      },
      "transitions": {
        "idle": {
          "type": "isTrue",
          "input": "isRevived"
        }
      }
    }
  }
} as const satisfies CharacterBehavior

type Behavior = typeof characterBehavior

// Provide these hooks at create(...). Information flows input -> Acta -> physics: you pass movement
// intent to update(); Acta turns the active animation into desiredVelocity and calls applyMotionOutput,
// where you feed it to your character controller (e.g. BvhCharacterPhysics). Effects fire gameplay
// moments. Never move the character from raw input, and never run model.mixer.
export type InferiCharacterOptions = {
  applyMotionOutput: (desiredVelocity: Vector3, delta: number, character: InferiCharacter) => void
  onAttackImpact: (event: CharacterBehaviorEffectEvent, character: InferiCharacter) => void
}

export class InferiCharacter extends Group {
  readonly model: CharacterModel
  private interpreter!: CharacterBehaviorInterpreter<Behavior>

  protected constructor(model: CharacterModel) {
    super()
    this.model = model
    this.add(model.scene)
  }

  static async loadModel() {
    const model = await loadCharacterModel(
      "./humanoid-model/undead%20zombie%20character%20with%20pale%20decayed%20skin%20cloudy%20eyes%20torn%20everyday%20clothes%20patchy%20hair%20and%20hollow%20cheeks.glb",
      'gltf',
      undefined,
      undefined,
      undefined,
      undefined,
      true,
    )
    return model
  }

  static async create(options: InferiCharacterOptions) {
    return InferiCharacter.createFromModel(await InferiCharacter.loadModel(), options)
  }

  static async createFromModel(model: CharacterModel, options: InferiCharacterOptions) {
    const character = new InferiCharacter(model)
    character.interpreter = await CharacterBehaviorInterpreter.create(characterBehavior, model, {
      effects: {
        attackImpact: (event) => options.onAttackImpact(event, character),
      },
      motion: (desiredVelocity, delta) => options.applyMotionOutput(desiredVelocity, delta, character),
    })
    return character
  }

  update(delta: number, input: InterpreterUpdateInput<Behavior>) {
    this.interpreter.update(delta, input)
  }

  requestAction(action: ActionRequestName<Behavior>) {
    this.interpreter.requestAction(action)
  }

  destroy() {
    this.interpreter.destroy()
  }
}

// const character = await InferiCharacter.create({ /* see InferiCharacterOptions */ })
// scene.add(character)
// character.update(delta, { moveDirection, aimDirection, headDirection, ...stateInputs }); character.requestAction(...)
// moveDirection is the movement intent: its length is the amount (0..1), null/zero is not moving.

