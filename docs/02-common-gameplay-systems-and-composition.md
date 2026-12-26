# Common Gameplay Systems and How They Work Together

## 1. Purpose

This document catalogues common architectural and gameplay systems found in modern games. It explains what each system is good at and how to compose them without creating overlapping ownership.

The word "system" is overloaded. The list below deliberately distinguishes:
- **Architecture styles**: ways to structure code and dependencies.
- **Runtime models**: ways to represent and execute gameplay.
- **Gameplay subsystems**: domains such as combat or inventory.
- **Decision models**: ways to choose an action.
- **Engine frameworks**: reusable implementations supplied by an engine.

Not every project needs every item.

## 2. Common architecture styles and runtime models

### 2.1 OOP
Use for encapsulated objects with identity, behavior, and lifecycle. Examples: a unique boss, a weapon instance, a match controller, or a quest runtime object.

Interaction: OOP objects often expose interfaces and commands to other features. They may own Actor Components or bridge to ECS entities.

### 2.2 Actor-Component / GameObject-Component
Use for world objects composed from engine-managed components such as transform, collision, mesh, audio, and behavior.

Interaction: components cooperate within an Actor/GameObject. Cross-object communication should use interfaces, commands, events, or references with clear ownership. Avoid having every component discover and mutate every other component.

### 2.3 ECS
Use for many entities with similar data and repeated processing. Systems query components and perform operations over matching entities.

Interaction: Actors can represent selected ECS entities; adapters translate between ECS state and presentation. Keep the source of truth explicit.

### 2.4 Data-Oriented Design
Use to improve data locality, iteration, memory layout, and predictable processing. It can be applied without adopting a full ECS.

Interaction: DOD often shapes the internal implementation of simulation features while the rest of the game remains object-oriented.

### 2.5 FSM / HFSM
Use to model legal states and transitions. Examples: weapon ready/reloading, character grounded/airborne, match setup/active/resolution.

Interaction: state transitions can emit domain events. State machines should not become the owner of unrelated values such as inventory or health.

### 2.6 Behavior Trees
Use to compose reactive AI decisions from selectors, sequences, conditions, and tasks.

Interaction: AI tasks issue commands to movement, combat, perception, or interaction features. The behavior tree decides what to attempt; the domain feature validates and executes it.

### 2.7 StateTree
Use for hierarchical state/task logic where state transitions and tasks are central. It can model NPC modes, encounter phases, or interaction workflows.

Interaction: StateTree tasks call feature contracts; events and conditions trigger transitions. Avoid duplicating the same state machine in both a StateTree and custom code.

### 2.8 GOAP
Use when agents need to construct plans from actions with preconditions and effects.

Interaction: the planner selects an action plan; action executors call authoritative gameplay features. The planner should not directly mutate every domain's private state.

### 2.9 Utility AI
Use when an agent scores multiple possible actions and selects the highest-value option.

Interaction: utility scoring reads perception, needs, tactical state, and available actions; the selected action is sent to a command/ability system.

### 2.10 Event-Driven Architecture
Use when multiple systems need to react to a fact without direct dependencies.

Interaction: the owner changes state, then publishes an event such as `DamageApplied`. UI, audio, quests, achievements, and telemetry can subscribe. Events should describe completed facts, not ambiguous requests.

### 2.11 Message-Based Architecture
Use typed messages to communicate across threads, processes, network boundaries, or decoupled modules.

Interaction: messages need explicit delivery guarantees, ordering, ownership, lifetime, and error handling. A message queue is not automatically required for local gameplay.

### 2.12 Command / Query separation
Commands request mutations; queries return information. Use it to clarify which feature is allowed to change state.

Interaction: `InteractWith(target)` is a command; `CanInteract(target)` is a query. The command must validate again because query results can become stale.

### 2.13 Data-Driven Architecture
Use definitions/assets for tunable content: spells, weapons, enemies, cards, loot tables, interaction profiles.

Interaction: a runtime feature reads a definition and creates or updates runtime state. Definitions should generally be immutable during play; runtime instances hold cooldowns, charges, and current health.

### 2.14 Script / Visual Graph Architecture
Use for designer-authored sequences, simple orchestration, and content variation.

Interaction: scripts should call stable feature APIs. Keep critical reusable rules in tested code rather than copying them across many scripts.

### 2.15 Reactive Architecture
Use for derived state and presentation that should update when underlying state changes.

Interaction: UI observes view models or domain events. Reactive presentation should not become the authority for gameplay state.

### 2.16 Specialized frameworks
Examples: Gameplay Ability System, animation state machines, physics, navigation, replication, save systems, audio middleware.

Interaction: specialized frameworks implement a domain capability. A feature owns the rules for when and why to use them.

## 3. Common gameplay domains

- Input: maps device input to player intent.
- Movement: validates and applies locomotion.
- Camera: translates player/AI view intent into camera behavior.
- Interaction: discovers nearby targets, evaluates eligibility, executes interaction.
- Combat: hit validation, damage calculation, blocking, armor, death.
- Abilities: activation, costs, cooldowns, cancellation, execution lifecycle.
- Status Effects: timed modifiers, stacking, expiration, periodic effects.
- Inventory / Equipment: item ownership, slots, capacity, equip rules.
- AI: perception, decision-making, action execution.
- Spawning: creates entities and assigns initial configuration.
- Progression: experience, unlocks, levels, rewards.
- Quest / Objective: tracks progress from gameplay facts.
- Match / Turn Rules: phases, legal actions, win/loss conditions.
- UI / Presentation: communicates state and gathers user intent.
- Save / Load: serializes durable state and reconstructs runtime state.
- Networking: authority, replication, prediction, reconciliation.
- Audio / VFX / Animation: presentation reactions and timing.

## 4. Recommended communication vocabulary

Use distinct terms consistently:

| Mechanism | Meaning | Example |
|---|---|---|
| Command | Request that an owner attempt a mutation | `RequestReload` |
| Query | Ask for current information | `GetAvailableAmmo` |
| Event | Fact that has already happened | `ReloadCompleted` |
| Interface | Stable capability contract | `IInteractable` |
| Data definition | Immutable authored configuration | `FireballDefinition` |
| Runtime state | Mutable state of one instance | `CurrentCooldown` |
| Message | Typed envelope for decoupled or asynchronous delivery | `DamageMessage` |

Do not publish an event called `TryDamage` if it is actually a request. Use a command for intent and an event for the accepted result.

## 5. Example composition: spell casting

```text
Input
  -> Ability Command: RequestCast(Fireball)
      -> Ability Feature
          -> Validate state, cost, cooldown, target rules
          -> Start ability lifecycle (FSM / Ability Framework)
          -> Spawn projectile (Actor or ECS entity)
              -> Movement / Collision
                  -> Hit event
                      -> Combat Feature
                          -> Damage calculation
                          -> Health owner applies damage
                          -> DamageApplied event
                              -> Status Effects
                              -> UI / Audio / VFX
                              -> Quest / Achievement
```

Ownership:
- Ability feature owns activation and cooldown lifecycle.
- Resource feature owns mana/stamina.
- Combat feature owns damage rules.
- Health feature owns health value and death threshold.
- Projectile owns its travel state, or an ECS movement system owns it.
- Presentation reacts to events and reads the relevant state.

## 6. Example composition: interaction

```text
Input: Interact
  -> Interaction Feature
      -> Query candidate targets (overlap, trace, spatial query)
      -> Rank/select target
      -> Query eligibility
      -> Send Interact command to target contract
          -> Door / Chest / Terminal feature
              -> Validate and mutate its own state
              -> Publish DoorOpened / ChestLooted / TerminalUsed
                  -> Animation / Audio / UI / Quest
```

The Interaction feature should not know how every door, chest, or terminal is implemented. It knows a stable contract.

## 7. Example composition: enemy AI

```text
Perception
  -> Blackboard / World Facts
      -> Behavior Tree / StateTree / Utility Selector
          -> Selected intent
              -> Movement command
              -> Ability / Combat command
              -> Interaction command
                  -> Authoritative feature validates and executes
```

AI decides what it wants to do. Movement and combat own how the action is carried out and whether it is valid.

## 8. Integration patterns

### Direct interface call
Best for synchronous, targeted interactions where the caller needs an immediate answer.

### Command handler
Best when a feature owns validation and mutation, and callers should not touch its state.

### Domain event
Best for one completed fact with multiple independent listeners.

### Orchestrator
Best for a multi-step use case that intentionally coordinates several features, such as resolving a turn or completing a boss phase.

### Adapter
Best when bridging two models, such as ECS simulation to Actor presentation, or engine input to domain commands.

## 9. Avoiding common composition failures

- Do not let UI, AI, and animation all mutate the same health value.
- Do not make a global event bus the only way to understand execution order.
- Do not use events for operations that require an immediate success/failure response.
- Do not allow feature A to reach into feature B's private data structures.
- Do not let a planner bypass domain validation.
- Do not duplicate the same state machine in multiple frameworks.
- Do not assume asynchronous messages arrive in the order sent unless the transport guarantees it.
- Do not let presentation timing determine authoritative simulation outcomes unless explicitly designed as a gameplay rule.

## 10. Unreal Engine reference mapping

- Gameplay Framework: Actors, Pawns, Controllers, GameMode, GameState, PlayerState, Subsystems.
- Actor Components: reusable Actor behavior such as movement, inventory, or attribute management.
- GAS: abilities, attributes, effects, tags, costs, cooldowns, animation and replication integration.
- StateTree / Behavior Trees: hierarchical state and reactive AI decisions.
- Mass Entity / Mass Gameplay: data-oriented entity simulation, representation, spawning, LOD and replication features.

Official documentation:
- https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-framework-in-unreal-engine
- https://dev.epicgames.com/documentation/en-us/unreal-engine/components-in-unreal-engine
- https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-ability-system-for-unreal-engine
- https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine
- https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine
