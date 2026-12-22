# Feature-Oriented and Hybrid Game Architecture

## 1. Definition

A **feature-oriented architecture** organizes a game codebase around cohesive gameplay capabilities and domains. A feature owns the rules, state, configuration, runtime logic, presentation hooks, and tests required for one recognizable capability.

Examples:
- Player Movement
- Interaction
- Combat
- Abilities
- Status Effects
- Inventory
- Enemy AI
- Dialogue
- Quest Tracking
- Match Rules
- Card Resolution

A **hybrid architecture** means that the project deliberately combines multiple programming and runtime models. Each feature uses the model that best fits its behavior, scale, lifecycle, authoring needs, and performance constraints.

Feature-oriented describes **how the project is partitioned**. Hybrid describes **which implementation models are used inside and across those partitions**. They are complementary, not competing, concepts.

## 2. Why combine them?

No single model is optimal for every game problem.

- OOP is useful for identity-rich objects with complex lifecycles and encapsulated behavior.
- Actor-Component composition is useful for world objects that need transforms, collision, rendering, audio, or engine integration.
- ECS is useful for processing large populations of similar entities through data-oriented queries and batch systems.
- State machines model mutually exclusive modes and lifecycle transitions.
- Behavior trees and planners model decisions and goal selection.
- Event-driven communication reduces direct coupling between features.
- Data-driven definitions let designers configure content without changing core algorithms.
- Specialized frameworks can solve difficult domains such as abilities, animation, physics, navigation, or networking.

The correct question is not "Which architecture should the whole game use?" It is "Which model best expresses this feature's rules and runtime constraints?"

## 3. Feature boundaries

A feature should have:
- A clear purpose and explicit non-goals.
- A well-defined owner for its authoritative state.
- A public contract: commands, events, queries, interfaces, or stable data types.
- Internal implementation details hidden from unrelated features.
- Configuration and content definitions separated from runtime state.
- Tests for rules and important integration paths.
- Documented dependencies.

A feature is not necessarily a single class, Actor, ECS Processor, plugin, or folder. It is a cohesive unit of responsibility. It may contain several of those things.

## 4. Example project decomposition

```text
Game/
  Core/
    Contracts/
    Events/
    Time/
    Save/
    Networking/
  Features/
    Player/
      Input/
      Movement/
      Camera/
    Interaction/
    Combat/
    Abilities/
    StatusEffects/
    Inventory/
    Enemies/
      AI/
      Spawning/
    Progression/
    UI/
  Adapters/
    Unreal/
    MassEntity/
    Audio/
    Animation/
```

This is a conceptual layout, not a mandatory folder structure. In Unreal, a feature may be a module or plugin; in Unity, it may be an assembly/namespace/package; in another engine, it may be a module or bounded code area.

## 5. Architectural models commonly combined

### Object-Oriented Programming (OOP)
Encapsulates state and behavior in objects. Useful for unique entities, domain services, long-lived objects, and complex lifecycle logic. Avoid turning every gameplay concept into a deep inheritance hierarchy.

### Actor-Component model
Composes world objects from an Actor/GameObject and attached components. Useful for physical objects and engine-integrated behavior. Keep components cohesive; avoid one giant "God Actor".

### Entity Component System (ECS)
Stores entity state in components/fragments and runs systems/processors over matching entities. Useful for large populations and data-oriented simulation. ECS is not automatically the best place for every unique or highly interactive object.

### Data-Oriented Design (DOD)
Optimizes data layout and access patterns around the operations performed. ECS is one possible DOD architecture; DOD can also be used inside ordinary classes or systems.

### Finite State Machines (FSM) and Hierarchical FSMs
Represent a subject's mutually exclusive states and legal transitions. Useful for weapon states, traversal modes, turn phases, boss phases, and interaction lifecycle. Avoid encoding every independent boolean as a separate state.

### Behavior Trees
Represent reactive decision logic as conditions and composable tasks. Useful for NPC behavior that selects actions based on changing world conditions.

### StateTree / hierarchical task-state models
Combine hierarchical states, conditions, tasks, and transitions. Useful when an agent or gameplay object has structured modes and actions. Choose one decision framework per AI domain unless there is a clear reason to combine them.

### Goal-Oriented Action Planning (GOAP) and Utility AI
GOAP searches for action sequences that satisfy goals; Utility AI scores candidate actions. Useful for agents with flexible goals or competing priorities. These models are usually unnecessary for simple scripted enemies.

### Event-Driven Architecture
Features publish facts that happened; interested features subscribe. Useful for decoupled reactions such as UI updates, audio, achievements, quest progress, and analytics. Avoid using events as an untraceable substitute for direct ownership or command flow.

### Command / Query separation
Commands request a state change; queries ask for information. This distinction clarifies authority and makes debugging, networking, and testing easier. Full CQRS infrastructure is rarely necessary for ordinary gameplay.

### Message-Based Architecture
Features exchange typed messages through a dispatcher, queue, or engine messaging layer. Useful for asynchronous or decoupled communication. Define delivery, ordering, lifetime, and failure semantics.

### Script- or graph-based logic
Visual scripts, gameplay graphs, and embedded scripts allow rapid authoring and iteration. Useful for designer-authored sequences and content-specific rules. Keep reusable invariants in tested code rather than duplicating them in many graphs.

### Data-Driven Architecture
Behavior is parameterized by assets, tables, resources, or definitions. Useful for spells, weapons, enemies, cards, items, and balancing. Separate immutable definitions from mutable runtime instances.

### Reactive Architecture
Systems respond to changes in state or streams of events. Useful for UI, reactive presentation, and asynchronous workflows. Do not confuse reactive UI updates with authoritative gameplay simulation.

### Specialized gameplay frameworks
Examples include Unreal Gameplay Ability System (GAS), animation graphs, physics, navigation, replication, and Mass Gameplay. Use them for the domain they solve; do not treat them as a complete architecture for the whole game.

## 6. How models are articulated

A robust hybrid project usually has the following flow:

```text
Player Input / AI Decision
        |
        v
Feature Command or Ability Activation
        |
        v
Authoritative Gameplay Rules
        |
        +----> State Machine / Ability Lifecycle
        |
        +----> ECS Processor / Actor Component / Domain Service
        |
        v
Authoritative State Change
        |
        +----> Domain Event (fact that happened)
        |          +--> UI
        |          +--> Audio / VFX / Animation
        |          +--> Quest / Achievement
        |          +--> Analytics
        |
        +----> Replication / Save / Replay (when required)
```

Important distinctions:
- A **command** expresses intent: `RequestCastSpell`.
- A **decision** validates whether the intent is allowed: resources, cooldown, state, range, authority.
- A **state transition** records the accepted change: `Casting -> ProjectileSpawned`.
- An **event** announces a fact: `SpellCast`.
- A **presentation reaction** displays the result but does not silently become a second gameplay authority.

## 7. Dependency rules

Recommended default rules:
1. Features may depend on stable contracts from other features, not their private implementation.
2. Shared Core contains only genuinely cross-cutting primitives and contracts.
3. Avoid circular feature dependencies. Use an orchestrator, a domain event, or a narrower contract to break cycles.
4. A mutable value has one authoritative owner.
5. Presentation reads state or reacts to events; it should not independently decide gameplay outcomes.
6. Prefer explicit command/query interfaces for critical gameplay flows. Use events for fan-out reactions.
7. Do not introduce a global event bus for every method call.
8. Keep engine adapters at boundaries so domain rules can be tested independently where practical.

## 8. Choosing a model

| Problem shape | Likely fit |
|---|---|
| One unique hero with rich lifecycle | Actor/OOP + components |
| Thousands of simple agents | ECS / DOD |
| Mutually exclusive modes | FSM / StateTree |
| Reactive NPC decision tree | Behavior Tree |
| Flexible goal planning | GOAP |
| Competing action priorities | Utility AI |
| Ability with costs, cooldowns, cancellation, effects | Ability framework / dedicated ability feature |
| UI reacts to gameplay facts | Event-driven / reactive UI |
| Designer-authored spell definitions | Data-driven assets |
| Cross-feature request | Command / interface |
| Cross-feature notification | Domain event |

## 9. Anti-patterns

- "Everything must be ECS" or "everything must be an Actor".
- Features organized only by technical file type, with no cohesive domain ownership.
- One manager/service that owns unrelated gameplay domains.
- Global mutable state accessed by every feature.
- Events that hide required ordering or make critical flows impossible to trace.
- Duplicate authoritative values across ECS fragments, Actors, UI models, and save data.
- A shared Core that becomes a dumping ground.
- Excessive abstraction before the game has demonstrated a real need.

## 10. Unreal Engine mapping

Unreal's Gameplay Framework explicitly provides complementary classes such as Actors, Actor Components, Controllers, Pawns, GameMode, GameState, PlayerState, and Subsystems. Actor Components can encapsulate movement, inventory, or attribute management. GAS coordinates abilities, attributes, effects, animation, and replication. StateTree and Behavior Trees address decision/state logic. Mass Entity and Mass Gameplay support data-oriented entity simulation and representation.

These tools can coexist in one feature-oriented project. Their presence does not imply that the entire game must use one of them.

## 11. References

- Unreal Gameplay Framework: https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-framework-in-unreal-engine
- Unreal Components: https://dev.epicgames.com/documentation/en-us/unreal-engine/components-in-unreal-engine
- Unreal GAS overview: https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-the-unreal-engine-gameplay-ability-system
- Unreal StateTree: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine
- Unreal Mass Gameplay: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine
- Unity modular architecture: https://unity.com/how-to/get-started-with-scriptableobjects-demo
