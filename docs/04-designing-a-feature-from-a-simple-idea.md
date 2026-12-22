# Designing a Gameplay Feature from a Simple Idea

## 1. Purpose

This document defines a repeatable process for turning a short gameplay idea into an implementation-ready feature design.

Example ideas:
- "I want to implement spells in my game."
- "Only one character moves on a 2D plane."
- "I want my 3D character to interact by pressing E near selected objects."

The goal is not to immediately choose ECS, Actors, or a framework. First clarify behavior, state, ownership, scale, and constraints. Then select the simplest suitable implementation model.

## 2. The feature-design sequence

```text
Player-facing idea
  -> Define observable behavior
  -> Identify domain concepts and state
  -> Define rules and lifecycle
  -> Identify owners and collaborators
  -> Identify runtime constraints
  -> Choose implementation model(s)
  -> Define public contract
  -> Define data and presentation
  -> Define tests and acceptance criteria
  -> Implement vertical slice
```

## 3. Step 1 — Rewrite the idea as observable behavior

Avoid starting with classes or technologies.

Write:
- Who initiates the behavior?
- What does the player do?
- What should happen?
- Under which conditions?
- What should happen when it fails?
- What feedback does the player receive?

Example: "I want spells" is too broad.

A first behavior statement could be:
"When the player presses the spell input, the game attempts to cast the equipped spell. If the player has enough mana, the spell is off cooldown, and the target is valid, the spell executes. Otherwise, the cast is rejected and the UI communicates why."

This is testable and reveals dependencies.

## 4. Step 2 — Identify domain concepts

List nouns and verbs from the behavior.

For a spell feature:
- Nouns: Spell Definition, Spell Instance, Caster, Target, Resource, Cooldown, Projectile, Effect.
- Verbs: Learn, Equip, Request Cast, Validate, Spend, Start, Cancel, Complete, Apply Effect.

For proximity interaction:
- Nouns: Player, Interactable, Interaction Candidate, Interaction Prompt, Interaction Context.
- Verbs: Detect, Select, Validate, Display, Request Interaction, Execute, Complete.

For 2D movement:
- Nouns: Character, Input Intent, Velocity, Acceleration, Collision Shape, Movement Mode.
- Verbs: Read Input, Accelerate, Move, Resolve Collision, Change Mode.

Do not automatically turn every noun into a class. These are domain concepts, not a prescribed class list.

## 5. Step 3 — Identify authoritative state

For every mutable value, answer: which feature owns it?

| State | Likely owner |
|---|---|
| Current mana | Resource / Attributes feature |
| Spell cooldown | Ability feature or cooldown subsystem |
| Active cast phase | Ability execution |
| Current health | Health feature |
| Current interaction target | Interaction feature |
| Door open/closed state | Door / Interactable feature |
| Character position and velocity | Movement feature / physics authority |
| Selected UI prompt | Presentation layer, derived from interaction state |

There must be one authoritative owner for each mutable value. Other systems may cache or display derived copies, but they must not independently mutate the authoritative value.

## 6. Step 4 — Define lifecycle and state transitions

Write the lifecycle before implementation.

Example spell lifecycle:
```text
Idle
  -> Requested
  -> Validating
  -> Casting
  -> Executing
  -> Completed
  -> Idle

Casting / Executing
  -> Interrupted
  -> Cancelled
  -> Idle
```

Possible rejection paths:
- Insufficient resource.
- Cooldown active.
- Invalid target.
- Caster dead or stunned.
- Another exclusive ability is active.

Example interaction lifecycle:
```text
NoCandidate
  -> CandidateDetected
  -> CandidateSelected
  -> PromptVisible
  -> InteractionRequested
  -> Validated
  -> Executed
  -> Completed
  -> CandidateSelected / NoCandidate
```

Example 2D movement lifecycle:
- Usually no complex FSM is needed for a basic prototype.
- Add modes only when behavior differs: grounded, airborne, climbing, stunned, dead.
- Do not create a state machine with a separate state for every input direction.

## 7. Step 5 — Identify collaborators and contracts

Distinguish:
- Commands: requests to perform an action.
- Queries: requests for current information.
- Events: notifications that a fact has occurred.
- Interfaces: stable capabilities a target exposes.
- Data definitions: authored immutable configuration.
- Runtime state: mutable per-instance values.

Example spell contracts:
```text
Command:
  RequestCast(casterId, spellId, targetData)

Queries:
  CanCast(casterId, spellId, targetData)
  GetSpellCooldown(casterId, spellId)

Events:
  CastStarted(casterId, spellId)
  CastRejected(casterId, spellId, reason)
  SpellCast(casterId, spellId)
  SpellInterrupted(casterId, spellId)
```

A `CanCast` query is advisory; the `RequestCast` command must validate again because the state may change between the query and command.

Example interaction contract:
```text
Interface:
  IInteractable
    GetInteractionOptions(context)
    CanInteract(context)
    Interact(context)

Command:
  RequestInteraction(playerId, targetId, optionId)

Events:
  InteractionStarted
  InteractionCompleted
  InteractionRejected
```

The Interaction feature discovers and selects targets. The target feature owns its behavior. A door decides how it opens; a terminal decides how it activates.

## 8. Step 6 — Choose the simplest suitable implementation model

Use this decision guide.

### Decision tree

```text
Does the feature process a large population of similar entities?
  YES -> Is batch processing/data locality a real requirement?
           YES -> Consider ECS / DOD.
           NO  -> Actor/Component or simpler loops may be sufficient.
  NO  -> Is it a unique object with identity and a rich lifecycle?
           YES -> OOP / Actor / Component is a strong default.
           NO  -> Is it mostly rules over structured domain data?
                    YES -> Domain model / service / data-oriented function.
                    NO  -> Continue.

Does it have mutually exclusive modes and transitions?
  YES -> FSM / HFSM / StateTree.
  NO  -> Do not add a state machine by default.

Does it select actions based on changing world conditions?
  YES -> Behavior Tree, Utility AI, GOAP, or StateTree, according to complexity.
  NO  -> Direct rules or explicit commands may be enough.

Do multiple independent features need to react to a completed fact?
  YES -> Domain event.
  NO  -> Direct interface or command may be simpler.

Does designers need to tune many content variants?
  YES -> Data-driven definitions/assets.
  NO  -> Keep configuration simple.
```

This tree is a heuristic, not a mandatory architecture generator. More than one model may be appropriate inside a feature.

## 9. Worked example A — "I want to implement spells"

### 9.1 Start with a minimum viable scope
Do not begin with a universal spell framework. Define one representative spell and its requirements.

Example:
- Player casts a Fireball.
- Costs mana.
- Has a cooldown.
- Spawns a projectile.
- Projectile moves forward and collides.
- A valid hit applies damage.
- Casting can be interrupted before projectile spawn.

### 9.2 Feature decomposition
- Ability Feature: activation, validation, lifecycle, cancellation, cooldown.
- Resource Feature: mana ownership and spending.
- Projectile Feature: projectile lifecycle, movement, collision.
- Combat Feature: damage calculation.
- Health Feature: target health and death.
- Presentation: animation, VFX, audio, UI.

### 9.3 Model selection
- Spell definition: data-driven asset.
- Ability execution: ability framework or OOP object with explicit state.
- Hero: Actor/Character.
- Projectile: Actor for a small number of rich projectiles; ECS entity for very large populations of simple projectiles, if justified.
- Damage: domain command and rules service.
- UI/VFX/audio: event-driven presentation.

In Unreal, GAS is a strong candidate when abilities need costs, cooldowns, tags, asynchronous tasks, cancellation, animation coordination, and replication. It is not mandatory for a tiny single-player prototype.

### 9.4 Execution flow
```text
Input
  -> RequestCast(Fireball)
  -> Ability validates caster, resource, cooldown, target
  -> Resource spends mana
  -> Ability enters Casting
  -> Animation / cast task
  -> Ability spawns projectile
  -> Projectile moves and detects hit
  -> ApplyDamage command
  -> Combat calculates damage
  -> Health applies damage
  -> DamageApplied event
  -> UI / audio / VFX / AI / quest react
```

### 9.5 Acceptance criteria
- Cannot cast while dead or under a blocking state.
- Cannot cast without sufficient mana.
- Cooldown begins at the explicitly chosen design moment.
- Interrupted casts do not spawn the projectile.
- A projectile hit applies damage exactly once.
- Damage attribution identifies the caster.
- UI feedback reflects authoritative state.
- Multiplayer authority and prediction are specified if multiplayer is in scope.

## 10. Worked example B — "Only one character moves on a 2D plane"

### 10.1 Clarify what "moves" means
Questions:
- Top-down or side-scroller?
- Keyboard, controller, touch, or AI?
- Physics-based movement or direct kinematic movement?
- Is there collision with walls and other bodies?
- Is movement grid-based or continuous?
- Is multiplayer required?
- Does the character have jump, dash, knockback, or movement modes?

### 10.2 Minimal architecture
For one character, do not introduce ECS merely because the feature is called movement.

Likely structure:
- Input adapter maps device input to a 2D movement intent.
- Character/Actor owns identity and lifecycle.
- Movement component or movement feature owns velocity and position updates.
- Physics/collision engine resolves blocking and contacts.
- Animation/presentation reads movement state.
- Camera follows the character.

### 10.3 Flow
```text
Keyboard / Gamepad
  -> Input Mapping
  -> MoveIntent(Vector2)
  -> Movement Feature
  -> Acceleration / Speed / Collision Rules
  -> Physics or Kinematic Movement
  -> Updated Transform and Velocity
  -> Animation / Camera / Audio presentation
```

### 10.4 State ownership
- Input owns current device intent, not world position.
- Movement owns desired velocity and movement mode.
- Physics owns collision resolution when using a physics-driven model.
- Transform is updated by the selected movement/physics authority.
- Animation derives locomotion parameters from movement state.

### 10.5 When to add complexity
Add an FSM when movement modes have different rules. Add a network prediction model when multiplayer requires responsive local movement. Consider ECS only if the game later simulates many similar moving entities and profiling supports the change.

### 10.6 Acceptance criteria
- Diagonal movement speed is handled intentionally.
- Movement is frame-rate independent or fixed-step as required.
- Collision prevents movement through blockers.
- Input cancellation stops or decelerates according to the design.
- Camera and animation do not become competing movement authorities.

## 11. Worked example C — "Press E near selected 3D objects to interact"

### 11.1 Clarify behavior
- What counts as nearby: sphere overlap, capsule, distance, or camera trace?
- Can several objects be nearby?
- How is the best candidate selected?
- Are interactions contextual (open, read, pick up)?
- Can an interaction be blocked by distance, line of sight, inventory, player state, or a required key?
- Can an interaction take time or be interrupted?
- Is the interaction authoritative on server?

### 11.2 Feature decomposition
- Input Feature: maps E to `Interact`.
- Interaction Feature: discovers candidates, selects one, displays prompt, routes command.
- Interactable contract: stable interface implemented by doors, chests, terminals, pickups.
- Target feature: owns the target's actual behavior and state.
- UI Feature: displays prompt and feedback.
- Presentation: animation, audio, VFX.

### 11.3 Model selection
- Player: Actor/Character.
- Interactable objects: Actors with an `Interactable` component or interface.
- Candidate detection: overlap volume, trace, or spatial query.
- Selection: deterministic scoring function (distance, view angle, priority).
- Execution: command to target contract.
- Prompt: reactive presentation derived from selected candidate.

### 11.4 Flow
```text
Player enters detection range
  -> Interaction Feature discovers candidate
  -> Candidate selection chooses one target
  -> UI displays target prompt
  -> Player presses E
  -> RequestInteraction(target, option)
  -> Target validates current conditions
  -> Target mutates its own state
  -> InteractionCompleted event
  -> UI / animation / audio / quest react
```

### 11.5 Important design rule
The Interaction Feature should not contain special-case code for every door, chest, terminal, or NPC. It handles discovery, selection, and routing. Each target feature owns its own interaction rules.

### 11.6 Acceptance criteria
- Only eligible targets can be selected.
- Selection is stable when multiple targets are nearby.
- Prompt disappears when the target is no longer valid.
- Pressing E revalidates range and eligibility.
- A target cannot execute the same one-shot interaction twice.
- The target owns its resulting state.
- Multiplayer authority is explicit if applicable.

## 12. Step 7 — Define data, runtime state, and presentation separately

For each feature, classify information:

| Category | Example | Mutability |
|---|---|---|
| Definition | Fireball base cost, icon, projectile class | Usually immutable at runtime |
| Instance state | Remaining cooldown, current charges | Mutable |
| Shared rules | Damage formula, interaction priority | Code or configured rule |
| Presentation data | Prompt text, sound, VFX reference | Authored/configurable |
| Derived view state | Current prompt visibility | Recomputed or cached |

Avoid storing mutable instance state in a shared asset definition.

## 13. Step 8 — Plan tests before implementation

At minimum, define:
- Pure rule tests: cost, cooldown, range, legal state transitions.
- State ownership tests: only the owner mutates its state.
- Integration tests: commands cross feature boundaries correctly.
- Failure-path tests: invalid target, interruption, unavailable resource.
- Lifecycle tests: creation, cancellation, destruction, save/load.
- Network tests when multiplayer is in scope.
- Performance tests when scale is a stated requirement.

## 14. Step 9 — Implement a vertical slice

Recommended implementation order:
1. One concrete use case.
2. Authoritative state owner.
3. Command and validation path.
4. Successful state transition.
5. Presentation feedback.
6. Failure paths.
7. Data-driven variation.
8. Additional scale/performance optimization.
9. Multiplayer, save/load, replay integration as required.

Do not build a generic framework until at least one real feature demonstrates which abstractions are needed.

## 15. Feature design template

```markdown
# Feature: <Name>

## Player-facing behavior
<What the player can observe and do>

## Scope
### Included
- ...
### Excluded
- ...

## Rules and edge cases
- ...

## Authoritative state
- <State>: owned by <Feature>

## Lifecycle
- States:
- Transitions:
- Cancellation/failure:

## Public contract
### Commands
- ...
### Queries
- ...
### Events
- ...
### Interfaces
- ...

## Collaborating features
- ...

## Implementation model
- OOP / Actor-Component / ECS / FSM / Behavior Tree / Data-driven / Events / Other
- Why this model fits:
- Alternatives rejected and why:

## Data
- Definitions:
- Runtime state:
- Presentation data:

## Networking / persistence
- Authority:
- Replication:
- Save/load:
- Determinism:

## Tests and acceptance criteria
- ...

## Dependencies
- ...
```

## 16. LLM implementation instruction

When asking an LLM coding agent to implement a feature, provide:
1. This feature design.
2. The repository's existing architecture and conventions.
3. The engine version and target platforms.
4. The feature's public contracts and state ownership.
5. Explicit constraints (networking, save/load, performance, determinism, tools).

Ask the agent to inspect existing patterns before creating new abstractions. Require it to explain the proposed feature boundary and data flow before modifying files. It must not introduce ECS, a global event bus, a generic ability framework, or a new manager without a concrete requirement.

## 17. Unreal Engine references

- Gameplay Framework: https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-framework-in-unreal-engine
- Components: https://dev.epicgames.com/documentation/en-us/unreal-engine/components-in-unreal-engine
- GAS overview: https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-the-unreal-engine-gameplay-ability-system
- Gameplay Ability class: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-abilities-in-unreal-engine
- StateTree: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine
- Mass Gameplay: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine
