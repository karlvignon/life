---
document_type: architecture-reference
engine_basis: Unreal Engine 5.9 documentation
keywords:
- entity
- fragment
- tag
- chunk fragment
- archetype
- chunk
- processor
- query
- trait
- entity config
- command buffer
- observer
- signal
title: ECS Architecture and Unreal Mass Entity Runtime
topic: Entity Component System; Unreal Mass Entity
---

# ECS Architecture and Unreal Mass Entity Runtime

## 1. Architectural model

A classic ECS separates:

``` text
Entity = identity
Component = data
System = behavior
```

Unreal Mass Entity implements a data-oriented version:

``` text
World
└── MassEntitySubsystem
    └── MassEntityManager
        ├── Archetypes
        │   └── Chunks
        │       ├── Entity IDs
        │       ├── Fragment columns
        │       ├── Tag composition
        │       └── Chunk Fragments
        └── Entity Templates / Configurations

Mass Processing
├── Processor A -> Entity Query -> matching chunk batches
├── Processor B -> Entity Query -> matching chunk batches
└── Processor C -> Entity Query -> matching chunk batches

Feature Configuration
└── Traits -> Fragments and feature setup -> Entity Configs
```

This is a conceptual map. The engine contains additional registries,
execution contexts, observers, signals, scheduling, and integration
infrastructure.

## 2. Core concepts

### Entity

An Entity is an identity, not a gameplay object with methods. In Mass
Entity, entity identity is represented by Mass entity handles/IDs
managed by `FMassEntityManager`. Capabilities are determined by the
entity's Fragment and Tag composition.

``` text
Entity: CrowdAgent_001
Composition:
- Transform
- Velocity
- Health
- Team
- CrowdAgentTag
```

Entities can change composition at runtime. A structural change can move
an entity to another archetype.

### Fragment

A Fragment is Mass Entity's primary per-entity data element. Examples
include transform, velocity, health, target identity, movement intent,
cooldown timer, and simulation state.

A Fragment should contain data, not behavior. Prefer cohesive data with
a clear owner, explicit initialization, documented units/ranges, and no
unnecessary references in hot data paths.

Avoid giant Fragments for unrelated domains, excessive scalar Fragments
without an access-pattern reason, and storing derived data that can be
cheaply recomputed unless profiling justifies caching.

### Tag

A Mass Tag is a zero-data Fragment. Presence/absence represents
categorical state: dead, player-controlled, needs-retargeting,
invulnerable.

Use a Fragment when state needs data, such as stun remaining time,
poison stack count, target score, or armor value. Tags affect
composition; frequent add/remove operations can cause structural
changes.

### Chunk Fragment

A Chunk Fragment belongs to a chunk rather than one entity. Use it for
data shared by all entities in a chunk or meaningful at chunk
granularity. Do not use it for ordinary per-entity health or velocity.

### Archetype

An Archetype groups entities with identical Fragment/Tag composition.

``` text
Archetype A: [Transform, Velocity, Health]
Archetype B: [Transform, Velocity, Health, DeadTag]
Archetype C: [Transform, Health, StaticAgentTag]
```

A structural composition change moves an entity between archetypes.
Archetypes are not gameplay classes or feature folders.

### Chunk

Entities in an archetype are stored in chunks. A chunk contains a batch
of entities with the same composition and associated Fragment storage.
Processors operate on batches rather than requiring a separate
object-method call for every entity. Do not hardcode assumptions about
chunk capacity.

### Processor

A Processor is Mass Entity's system abstraction. It contains processing
logic and declares data requirements through queries and subsystem
requirements.

Typical responsibilities: update movement, calculate damage, regenerate
health, evaluate perception, expire statuses, select targets, or
synchronize simulation with presentation.

Processors should generally be stateless with respect to individual
entities. Persistent per-entity state belongs in Fragments. Shared
service state belongs in an appropriate subsystem. Processor members may
hold configuration or cached query state where appropriate, but must not
accidentally store one entity's mutable state.

### Entity Query

A Processor uses an Entity Query to declare its composition
requirements.

``` text
Required: Transform, Velocity
Optional: MovementIntent
Excluded: DisabledTag, DeadTag
```

Mass queries support required/optional/excluded data requirements and
subsystem requirements. Exact declarations and access modes depend on
engine version.

Queries should request only data actually used, express optional data
explicitly, exclude ineligible entities, declare read/write access
accurately, and avoid broad matches without reason.

A query is not just a filter: declared data access also informs
processing and scheduling constraints.

### Trait

A Mass Trait is a reusable configuration unit contributing Fragments and
feature setup to an entity configuration. Examples include movement,
avoidance, look-at, and StateTree integration.

A Trait is not a runtime System. It helps assemble an entity template so
the entity has data and setup required for a capability. Inspect
built-in Mass traits before creating custom ones.

### Entity Config and Entity Template

Mass Entity Config assets describe a composition of Traits used to build
an entity template. Configs can inherit from parent configs and extend
or override feature composition.

``` text
DA_CrowdAgent_Base
├── TransformTrait
├── MovementTrait
└── HealthTrait

DA_CrowdAgent_Guard (inherits Base)
├── TeamTrait
├── PerceptionTrait
└── WeaponTrait
```

Use inheritance only when the parent/child composition is conceptually
stable and understandable.

### Mass Command Buffer

Changing an entity's Fragment/Tag composition can move it to another
archetype. Doing so directly during an active processing iteration can
invalidate iteration assumptions.

Mass Entity provides deferred command-buffer operations. Use the
supported command/deferred-operation path for structural changes made
during processing: adding/removing Tags or Fragments, destroying
entities, or changing composition.

Ordinary writes to already-present Fragment values are different from
structural changes.

### Entity View

Processors normally process entities in query batches. To inspect
another entity not in the current batch, use Mass Entity's supported
Entity View APIs. Do not retain raw pointers or assume another entity's
Fragment storage remains stable.

### Observer Processor

An Observer Processor reacts to specific entity operations, such as a
Fragment or Tag being added or removed.

Use it for initialization, registration/unregistration, status
transition reactions, or cleanup. Do not use it instead of a regular
Processor for continuous simulation.

### Signals

Mass Signals provide a lightweight notification that an entity needs
processing or should be woken. They are useful in a primarily
pull/query-oriented system.

A Signal is not a general event bus with arbitrary payload. Store
required payload in a Fragment or use an appropriate project data
pathway.

### Subsystems

Mass uses World-scoped subsystems, including the Mass Entity subsystem
hosting the default entity manager for a World. Other Mass-related
subsystems provide services such as spawning, representation, movement,
signals, StateTree, and SmartObjects.

Use a subsystem for shared state/service with a broader lifetime than
one entity. Do not turn every feature helper into a global subsystem.

## 3. Runtime processing flow

A simplified processing cycle:

1.  The World advances and Mass processing is scheduled.
2.  Processors become eligible according to execution configuration and
    dependencies.
3.  Each Processor evaluates its Entity Query against compatible
    archetypes.
4.  Matching chunks are processed in batches.
5.  The Processor reads/writes declared Fragment data.
6.  Structural changes are queued through command-buffer/deferred
    operations.
7.  Deferred commands are applied at the appropriate processing
    boundary.
8.  Changed entities are associated with corresponding archetypes.
9.  Observers or other systems react to relevant operations.
10. Representation/presentation systems synchronize simulation with
    Actors or visuals where configured.

This is conceptual. Verify actual processor groups, phases,
dependencies, parallel scheduling, and command-buffer flush points
against the project's Mass configuration and engine version.

## 4. Example: movement pipeline

Data: Transform, Velocity, DesiredMovement, optional avoidance state.

Processors: 1. `DesiredMovementProcessor` calculates intent. 2.
`SteeringProcessor` derives steering force. 3. `AvoidanceProcessor`
adjusts direction/velocity. 4. `MovementIntegrationProcessor` updates
velocity and transform. 5. Representation logic updates the visible
Actor or instance.

Each Processor has a narrow responsibility and declares its data
requirements. Avoid multiple Processors writing the same Fragment
without explicit ordering and ownership rules.

## 5. Example: damage pipeline

Data: Health, PendingDamage, Armor, optional resistance data, Dead Tag.

Possible pipeline: 1. A collision, weapon, or ability system creates a
damage request. 2. The request is recorded through the project's chosen
data path. 3. `DamageResolutionProcessor` queries entities with
PendingDamage and Health. 4. It reads optional Armor/Resistance. 5. It
computes damage and writes Health. 6. It consumes/clears the request
according to its lifecycle. 7. It queues a Dead Tag or other composition
change if health reaches zero. 8. An observer or follow-up Processor
handles death transition and external cleanup.

Define how multiple requests are accumulated, whether order matters, how
sources are attributed, and which machine is authoritative.

## 6. Data ownership and access rules

For each Fragment, document: - owning feature; - systems allowed to read
it; - system owning writes; - replication/synchronization status; -
persistence status; - hot-path relevance; - whether it is optional or
mandatory for an entity archetype.

A useful default is **single-writer ownership**. Multiple readers are
usually straightforward; multiple writers require explicit ordering,
merge semantics, or staged outputs.

## 7. Structural changes vs ordinary updates

**Value update:** modify a field in a Fragment already present on the
entity (velocity, timer, health, target score).

**Structural update:** add/remove Fragment or Tag types (DeadTag,
PoisonedTag, TemporaryStatusFragment).

Structural changes affect archetype membership and should use the
Mass-supported deferred/command-buffer mechanism when performed during
processing. Minimize unnecessary structural churn. If a state changes
every frame, a numeric/state field may be more appropriate than
repeatedly adding/removing Tags.

## 8. Integration with Unreal Actors

Mass Entity is not a replacement for all Actors.

A common hybrid: - Mass entities represent large populations or
data-oriented simulation agents. - Actors represent player characters,
complex interactive objects, or selected visible representations. - Mass
Representation or project-specific bridge systems map simulation
entities to visual representations. - Actor/Component events feed data
into Mass through explicit adapters. - Mass outputs update
Actors/instances through a deliberate synchronization stage.

Avoid arbitrary Actor lookups in hot Processor loops. Keep Actor
interaction at explicit integration boundaries.

## 9. Multiplayer and authority

Do not assume Mass Entity automatically provides the complete
replication model the game needs.

Define: - authoritative simulation machine; - entity identity across
machines; - replicated/reconstructed Fragments; - client prediction, if
any; - relationship between Actor representations and server entities; -
spawn/despawn and relevancy; - late-join reconstruction.

The correct strategy depends on game and engine version. Use relevant
Mass networking/replication facilities available in the target version
and test server/client behavior.

## 10. Scheduling and performance

-   Declare accurate read/write requirements.
-   Keep Processor responsibilities narrow.
-   Avoid unnecessary structural changes.
-   Avoid large unrelated Fragments that every query must carry.
-   Avoid expensive per-entity UObject/Actor lookups in hot loops.
-   Batch work where possible.
-   Use signals/observers when their semantics fit instead of broad
    polling.
-   Profile query matching, chunk iteration, synchronization, and
    representation costs.
-   Measure with representative entity counts and compositions.

ECS is data-oriented design, not an automatic performance guarantee.

## 11. References

-   Epic --- [Mass Entity
    Overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-entity-in-unreal-engine)
-   Epic --- [Mass Gameplay
    Overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine)
-   Epic --- [Mass Entity
    API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity)
-   Epic ---
    [FMassEntityManager](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity/FMassEntityManager)
-   Epic ---
    [FMassEntityQuery](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity/FMassEntityQuery)
-   Epic ---
    [UMassObserverProcessor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity/UMassObserverProcessor)
