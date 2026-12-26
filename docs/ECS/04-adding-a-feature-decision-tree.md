---
document_type: decision-guide
engine_basis: Unreal Engine 5.9 concepts; verify version-specific APIs
keywords:
- ECS feature design
- decision tree
- Fragment
- Processor
- Trait
- Tag
- Entity Config
- Observer
- Signal
- Subsystem
title: How to Design and Implement a New ECS Feature
topic: Entity Component System; Unreal Mass Entity
---

# How to Design and Implement a New ECS Feature

## 1. Purpose

Use this guide whenever a developer or coding LLM is asked to add a
gameplay capability to an ECS-based Unreal project.

Identify: - which data must exist; - which systems process it; - how
entities acquire the capability; - how state changes and lifecycle
events are handled; - which features or engine systems must integrate; -
whether Mass Entity is the correct representation.

Do not automatically create a Fragment, Processor, Trait, and Subsystem
for every feature. Start with behavior and data flow.

## 2. First question: should this feature use ECS?

``` text
START: Describe gameplay behavior and expected entity count
|
|-- Large population of similar simulation entities?
|      |-- YES --> Mass Entity is a strong candidate.
|      |-- NO  --> Continue.
|
|-- Benefit from batch processing over shared data layouts?
|      |-- YES --> Consider Mass Entity.
|      |-- NO  --> Continue.
|
|-- Highly interactive, Actor-centric, animation-heavy, or tightly coupled
|   to existing UObject/Actor lifecycle?
|      |-- YES --> Consider Actor / Actor Component, or a hybrid.
|      |-- NO  --> Evaluate project conventions and measured workload.
|
|-- Mostly external I/O, UI, persistence, or orchestration?
|      |-- YES --> A subsystem/service or existing domain architecture may fit better.
|      |-- NO  --> ECS may be appropriate if its data-flow model is clear.
|
END: Choose Mass Entity only when its data-oriented composition model
     provides a real architectural or performance benefit.
```

Do not migrate an entire game into Mass solely for architectural
uniformity.

## 3. Core feature decision tree

``` text
START: Define observable feature behavior
|
|-- Does it require new per-entity data?
|      |
|      |-- YES --> Define Fragment(s).
|      |           |
|      |           |-- Categorical state with no payload?
|      |           |       |-- YES --> Tag (zero-data Fragment).
|      |           |       |-- NO  --> Data Fragment.
|      |           |
|      |           |-- Shared by every entity in a chunk?
|      |                   |-- YES --> Consider Chunk Fragment.
|      |                   |-- NO  --> Keep it per-entity.
|      |
|      |-- NO --> Can it operate on existing data?
|                  |-- YES --> Do not add a Fragment unnecessarily.
|                  |-- NO  --> Revisit the data model.
|
|-- Does it perform ongoing or batch logic?
|      |-- YES --> Processor with an explicit Entity Query.
|      |-- NO  --> Reaction to structural add/remove operation?
|                    |-- YES --> Observer Processor.
|                    |-- NO  --> Notification to request processing?
|                                  |-- YES --> Mass Signal, if appropriate.
|                                  |-- NO  --> Owning subsystem/integration layer.
|
|-- Must entities receive this capability through composition?
|      |-- YES --> Trait to configure required Fragments and setup;
|      |           add it to relevant Entity Config/template.
|      |-- NO  --> Appropriate runtime creation/configuration pathway.
|
|-- Shared world-level state or service required?
|      |-- YES --> Consider World Subsystem or feature-owned service.
|      |-- NO  --> Keep state in Fragments or local Processor configuration.
|
|-- Actor/UI/animation/physics/network/persistence integration required?
       |-- YES --> Define explicit adapter/bridge and ownership boundary.
       |-- NO  --> Keep feature inside Mass simulation.
```

A feature can use several branches. This tree selects primitives based
on responsibility, not a requirement to use every primitive.

## 4. Decision questions in detail

### 4.1 Should this value be a Fragment?

Create a Fragment when the value: - belongs to one entity; - is read or
written by one or more Processors; - is needed for query filtering or
batch processing; - has a defined lifecycle; - is not better owned by an
Actor, subsystem, or external domain model.

Examples: health, velocity, current target, desired movement, resource
amount, status duration, pending damage request.

Do not create a Fragment for a temporary local calculation, a value used
only inside one Processor invocation, shared world state, UI-only state,
or data owned by another authoritative subsystem.

Search the project and engine for an equivalent before creating a new
Fragment.

### 4.2 Should this state be a Tag?

Use a Tag when presence/absence is sufficient to express categorical
state: dead, player-controlled, needs initialization, invulnerable.

Use a Fragment when state needs data: stun remaining time, poison stack
count, target score, armor value.

Do not use Tags for high-frequency numeric state. Structural Tag changes
can move entities between archetypes.

### 4.3 Should this be a Chunk Fragment?

Use a Chunk Fragment only when data is genuinely shared at chunk scope
or meaningful at chunk granularity. Do not use it as a shortcut for
globally shared data; world-level shared services usually belong in a
subsystem.

### 4.4 Should this behavior be a Processor?

Use a Processor when behavior processes batches of entities, has clear
Fragment/Tag requirements, belongs to the Mass simulation pipeline, and
can be expressed independently from one specific Actor instance.

Examples: update velocity, resolve damage, decrement status timers,
evaluate target candidates, regenerate resources.

Keep Processors focused. A Processor should not become a large
coordinator for unrelated features.

### 4.5 Should this be an Observer Processor?

Use an Observer when work should happen in response to a structural
operation: - a Fragment is added or removed; - a Tag is added or
removed.

Examples: initialize external registration when an entity becomes
damageable, unregister a target when an entity is destroyed, react when
`DeadTag` is added.

Do not use an Observer for every-frame updates.

### 4.6 Should this use a Mass Signal?

Use a Signal when the requirement is to notify an entity that it needs
processing or should be woken.

Signals fit event-like wake-up behavior in a primarily
pull/query-oriented system. A Signal is not a general-purpose message
carrying arbitrary payload data. Put payload in a Fragment or use an
appropriate event/request mechanism.

### 4.7 Should this use a Trait?

Use a Trait when a capability must be added to an entity configuration
in a reusable way.

A Trait commonly adds/configures required Fragments and associated
feature setup. Examples include movement, avoidance, perception, and
damageable capabilities.

Do not create a Trait for every Fragment. A Trait should represent a
coherent capability or composition unit.

### 4.8 Should this use an Entity Config?

Use an Entity Config when defining reusable entity compositions,
especially for spawnable variants: base crowd agent, guard, archer,
armored guard.

Use config inheritance only when the parent/child relationship is
conceptually stable and makes the final composition easier to
understand.

### 4.9 Should this use a Subsystem?

Use a subsystem for shared state or services whose lifetime is broader
than one entity: world-level spatial registry, coordination of external
Actors and Mass entities, feature-owned lookup/index, or world-level
integration service.

Do not put per-entity state in a subsystem. Do not create a subsystem
just to avoid passing a dependency explicitly.

## 5. Feature design workflow

### Step 1 --- Describe behavior, not implementation

Example:

> A crowd agent can be poisoned for 6 seconds. Every second it receives
> damage based on the attacker's poison power. Reapplication refreshes
> duration but does not increase damage. Poison immunity prevents
> application. A visual status indicator is shown while the effect is
> active.

### Step 2 --- Extract data and lifecycle

Data: - current health; - pending poison application/request; - poison
duration remaining; - poison damage magnitude or source parameters; -
poison immunity state; - status classification.

Lifecycle: - application; - periodic tick; - refresh; - expiration; -
cleanse/removal; - death; - source despawn; - visual synchronization.

### Step 3 --- Identify existing ownership

Inspect existing Health Fragment and owner, damage request/result
contract, status representation, tag taxonomy, relevant Processors and
execution phases, entity Trait/configuration, Actor/presentation bridge,
and tests.

Do not duplicate a shared concept because it lives in another folder.

### Step 4 --- Map requirements to primitives

  -----------------------------------------------------------------------
  Requirement                         Likely primitive
  ----------------------------------- -----------------------------------
  Health value                        Existing or new Health Fragment

  Poison status duration              Status Fragment

  Poison immunity                     Tag or immunity Fragment, depending
                                      on required data

  Periodic damage                     Processor

  Application/refresh request         Request Fragment or established
                                      event pathway

  Wake target for processing          Signal, if appropriate

  Add poison capability to entity     Trait and Entity Config, if
  composition                         configured capability

  Register/unregister on state change Observer Processor

  Shared poison lookup/service        Subsystem only if shared state is
                                      needed

  Visual status                       Presentation bridge / Actor
                                      component / Mass Representation
  -----------------------------------------------------------------------

This is a possible design, not a mandatory list. A small feature may
need only an existing Fragment and one Processor.

### Step 5 --- Define Processor ownership and execution order

For each Processor, write: - purpose; - required Fragments; - optional
Fragments; - excluded Tags; - read access; - write access; - output
ownership; - execution phase/order dependencies; - parallelization
constraints; - invalid/missing-data behavior.

Example:

``` text
PoisonTickProcessor
Purpose:
  Apply periodic poison damage to eligible entities.

Required:
  - PoisonStatusFragment
  - HealthFragment

Optional:
  - PoisonResistanceFragment

Excluded:
  - DeadTag
  - PoisonImmuneTag

Reads:
  - PoisonStatusFragment
  - PoisonResistanceFragment

Writes:
  - HealthFragment
  - PoisonStatusFragment

Structural changes:
  - Queue PoisonedTag removal when the status expires.
```

Do not allow multiple Processors to write the same output without
explicit order or merge semantics.

### Step 6 --- Define structural transitions

List every composition change: which Fragment/Tag is added or removed,
what triggers it, whether it uses a command buffer, and which observers
react.

Keep structural changes intentional and avoid needless archetype churn.

### Step 7 --- Define integration boundaries

Ask: - Does a traditional Actor initiate the feature? - Does the feature
update an Actor or visual representation? - Does UI need to observe
it? - Is GAS involved? - Is the server authoritative? - How is state
replicated or reconstructed? - Does save/persistence need to store it?

Use explicit adapters/contracts rather than arbitrary access from Mass
Processors into unrelated systems.

### Step 8 --- Implement a vertical slice

Implement the smallest complete path: 1. entity has required
composition; 2. request/application enters the system; 3. query matches
intended entities; 4. Processor updates data; 5. expiration/removal
works; 6. external representation is updated if needed; 7. tests verify
behavior.

Do not build a generalized framework before validating the concrete
feature.

### Step 9 --- Test behavior and performance

Functional tests: - eligible and ineligible entities; - missing optional
data; - immunity; - expiration; - refresh/reapplication; - simultaneous
requests; - death/removal; - entity destruction; - structural
transition; - observer side effects; - Actor synchronization; -
multiplayer authority/replication.

Performance tests: - representative entity count; - realistic archetype
distribution; - query match rate; - chunk iteration cost; - structural
change frequency; - Actor/representation synchronization cost; - memory
footprint.

### Step 10 --- Document the feature contract

Record purpose, owned Fragments and Tags, Processors and query
requirements, Trait/Entity Config integration, structural changes,
subsystem dependencies, read/write ownership,
Actor/UI/network/persistence integration, tests, and performance
assumptions.

## 6. Common feature patterns

### Simple movement

Use Transform, Velocity or DesiredMovement Fragments, a movement
Processor, and a movement Trait if configured through Entity Configs. Do
not create a subsystem unless shared world-level state is needed.

### Health regeneration

Use the existing Health Fragment, regeneration rate/timer data if
required, and a regeneration Processor. A Tag may represent
disabled/dead state. Avoid adding a Trait if entities already receive
health through another configuration unit.

### Death transition

Use Health Fragment, Dead Tag, a Processor to detect the transition,
command buffer to add the Tag/remove active capabilities, and an
Observer for cleanup reactions if needed. Define whether health may
become negative and which system owns death transition.

### Target selection

Use perception/candidate data Fragments, target Fragment, query-driven
scoring/selection Processors, Signals if refresh is event-triggered, and
a subsystem only if a shared spatial index is required.

### Temporary status effect

Use a status Fragment for magnitude/source/duration, a Tag for
categorical state if other queries need it, a Processor for periodic
update/expiration, command buffer for structural transitions, Observer
for lifecycle side effects, and presentation bridge for visuals.

### Large crowd simulation

Use compact Fragments for transform, velocity, intent, and state;
narrow-query Processors; Traits to compose
movement/avoidance/perception; Entity Configs for variants; and Mass
subsystems/representation where appropriate. Profile before custom
storage or scheduling.

## 7. Anti-patterns

Avoid: - behavior inside Fragments; - one Processor owning an entire
gameplay domain; - one giant Fragment for all state; - excessive tiny
Fragments without access-pattern justification; - Tags for frequently
changing numeric state; - unsafe structural changes during query
iteration; - Observer Processors for continuous updates; - Signals as
payload-rich event bus; - per-entity mutable state in Processor
members; - multiple uncontrolled writers to the same Fragment; -
arbitrary Actor lookups in hot loops; - one Subsystem per feature; -
duplicated shared Fragments; - circular feature dependencies; - assuming
Mass automatically solves replication or networking.

## 8. Definition of done

An ECS feature is ready when: - Mass Entity is justified for the
workload; - data ownership is explicit; - Fragments and Tags have clear
semantics; - Processors have narrow responsibilities and accurate
queries; - read/write ownership and ordering are defined; - Trait/Entity
Config composition is correct where applicable; - structural changes use
safe Mass mechanisms; - observers/signals are used only for suitable
lifecycle/notification behavior; - Actor/UI/network/persistence
boundaries are explicit; - tests cover lifecycle edge cases; -
performance is measured with representative data; - module/plugin
dependencies remain acyclic.

## 9. Coding LLM implementation prompt

``` text
You are implementing a feature in an existing Unreal Engine project using Mass Entity.

Before coding:
1. Identify the exact Unreal Engine version.
2. Inspect existing Mass Fragments, Tags, Processors, Traits, Entity Configs,
   Observers, Signals, Subsystems, and feature/module boundaries.
3. Identify existing data contracts before creating new types.
4. Describe the feature's data flow and lifecycle.
5. Use the ECS decision tree to choose the smallest appropriate set of primitives.
6. Follow existing project naming, query, scheduling, and command-buffer conventions.

Feature behavior:
[Describe observable behavior.]

Requirements:
- Entity types/compositions:
- Data required:
- State/tags:
- Processing logic:
- Application/request pathway:
- Structural transitions:
- Expiration/removal:
- Read/write ownership:
- Execution order:
- Actor/UI/animation integration:
- Networking/authority:
- Persistence:
- Performance expectations:
- Acceptance tests:

Deliver:
1. A short architecture decision explaining why each ECS primitive is needed.
2. The exact files/assets to add or modify.
3. The implementation.
4. Tests for normal flow and lifecycle edge cases.
5. A dependency and data-ownership summary.
6. Performance risks and profiling plan.

Do not create duplicate Fragments or Tags. Do not put gameplay behavior in Fragments.
Do not store per-entity mutable state in Processor members. Do not perform unsafe
structural changes during query iteration. Use the Mass command/deferred-operation
mechanism where required. Do not introduce a Subsystem, Trait, Observer, or Signal
unless its responsibility is justified. Do not assume Mass provides networking,
persistence, or Actor synchronization automatically.
```

## 10. References

-   Epic --- [Mass Entity
    Overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-entity-in-unreal-engine)
-   Epic --- [Mass Gameplay
    Overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine)
-   Epic --- [Mass Entity
    API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity)
-   Epic ---
    [FMassEntityQuery](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity/FMassEntityQuery)
-   Epic ---
    [UMassObserverProcessor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity/UMassObserverProcessor)
-   Epic --- [Game Features and Modular
    Gameplay](https://dev.epicgames.com/documentation/en-us/unreal-engine/game-features-and-modular-gameplay-in-unreal-engine)
