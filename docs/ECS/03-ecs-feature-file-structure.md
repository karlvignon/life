---
document_type: implementation-reference
engine_basis: Unreal Engine 5.9 documentation; project-level
  recommendation
keywords:
- feature-first
- folder structure
- module
- plugin
- Public
- Private
- Fragments
- Processors
- Traits
- Entity Config
title: Recommended ECS Feature File and Folder Structure
topic: Entity Component System; Unreal Mass Entity
---

# Recommended ECS Feature File and Folder Structure

## 1. Scope and principles

This document proposes a **feature-first** organization for a project
using Unreal Mass Entity.

Epic documents Mass Entity concepts and Unreal's module/plugin
structure, but it does not prescribe one universal folder tree for every
Mass feature. This layout is a project convention designed for feature
ownership, local reasoning, low accidental coupling, parallel
development, explicit public/private APIs, and discoverability.

Primary rule:

> Organize by gameplay capability first, then by ECS primitive.

Prefer `Combat/Damage/Processors` over a global
`Processors/Combat/Damage` tree when the goal is to keep a feature's
implementation together.

## 2. Recommended project layout

For a medium or large project, use plugin or module boundaries for
independently owned features.

``` text
MyGame/
├── MyGame.uproject
├── Plugins/
│   ├── ECSCore/
│   │   ├── ECSCore.uplugin
│   │   └── Source/ECSCore/
│   │       ├── ECSCore.Build.cs
│   │       ├── Public/
│   │       │   ├── Data/
│   │       │   ├── Tags/
│   │       │   ├── Interfaces/
│   │       │   └── Subsystems/
│   │       └── Private/
│   │           ├── Data/
│   │           ├── Tags/
│   │           ├── Subsystems/
│   │           └── ECSCoreModule.cpp
│   └── GameFeatures/
│       └── Feature_Combat/
│           ├── Feature_Combat.uplugin
│           ├── Config/
│           ├── Source/Feature_Combat/
│           │   ├── Feature_Combat.Build.cs
│           │   ├── Public/Combat/
│           │   │   ├── Damage/
│           │   │   │   ├── Fragments/
│           │   │   │   ├── Tags/
│           │   │   │   └── Interfaces/
│           │   │   └── Targeting/
│           │   └── Private/Combat/
│           │       ├── Damage/
│           │       │   ├── Processors/
│           │       │   ├── Traits/
│           │       │   ├── Observers/
│           │       │   └── Subsystems/
│           │       └── Targeting/
│           └── Content/Gameplay/Combat/
│               ├── EntityConfigs/
│               ├── Traits/
│               ├── Data/
│               ├── Effects/
│               ├── Cues/
│               └── UI/
└── Source/MyGame/
    ├── MyGame.Build.cs
    ├── Public/
    └── Private/
```

This is a reference layout, not a requirement to create every directory.
Create only folders that contain real project-owned types or assets.

## 3. Why separate ECSCore from gameplay features?

A shared ECS core module should contain only genuinely shared, stable
concepts.

Potential contents: - common Fragment types used by multiple features; -
shared Tag definitions; - project-level Mass
initialization/integration; - shared interfaces; - generic utility
functions; - carefully justified cross-feature subsystems.

Do not put feature-specific damage, inventory, movement, or AI behavior
into ECSCore merely because several features use it.

A useful dependency direction:

``` text
Feature_Combat ─────┐
Feature_Movement ───┼──> ECSCore
Feature_Perception ─┘
```

Avoid circular dependencies between features. If two features need to
communicate, prefer a shared data contract in ECSCore, a request/result
Fragment, a narrow interface, a higher-level orchestration feature, or a
documented subsystem boundary.

Do not create a generic `Common` dumping ground. Every shared type needs
a semantic owner.

## 4. Domain-first organization inside a feature

Example: Combat feature.

``` text
Feature_Combat/
├── Public/Combat/
│   ├── Damage/
│   │   ├── Fragments/
│   │   ├── Tags/
│   │   └── Interfaces/
│   ├── Health/
│   │   ├── Fragments/
│   │   └── Tags/
│   └── Targeting/
│       ├── Fragments/
│       └── Interfaces/
└── Private/Combat/
    ├── Damage/
    │   ├── Processors/
    │   ├── Traits/
    │   ├── Observers/
    │   └── Tests/
    ├── Health/
    │   ├── Processors/
    │   ├── Traits/
    │   ├── Observers/
    │   └── Tests/
    └── Targeting/
        ├── Processors/
        ├── Traits/
        └── Tests/
```

The Public/Private split reflects actual module API exposure: -
`Public`: headers other modules must include. - `Private`:
implementation details used only inside this module.

Do not expose every Fragment publicly by default. A Fragment is part of
the module API if other modules need to declare queries or access it. If
only internal Processors use it, keep it private.

## 5. Directory responsibilities

### Fragments

Contains per-entity data structures.

Examples: `HealthFragment.h`, `PendingDamageFragment.h`,
`DamageSourceFragment.h`, `TargetFragment.h`.

Rules: - data only; - clear initialization; - explicit units and value
ranges; - no hidden ownership of gameplay behavior; - no redundant data
without a performance or semantic reason.

### Tags

Contains Mass Tag types and declarations.

Examples: `DeadTag`, `InvulnerableTag`, `NeedsTargetRefreshTag`.

Use a Tag for categorical state. Avoid Tags for values that change
continuously.

### Processors

Contains Mass Processor implementations.

Examples: `DamageResolutionProcessor.cpp`,
`DeathDetectionProcessor.cpp`, `HealthRegenerationProcessor.cpp`.

Each Processor should have one coherent responsibility, an explicit
query, clear read/write ownership, defined execution dependencies where
required, and tests for observable behavior.

### Traits

Contains custom Mass Trait classes when a feature needs to
contribute/configure Fragments and related setup.

Traits should describe a capability's composition/configuration, not
become a hidden location for all feature logic. Inspect built-in Mass
traits before creating custom ones.

### Observers

Contains Observer Processors for structural operations such as
adding/removing Fragments or Tags.

Use observers for lifecycle reactions, registration, and cleanup. Do not
use them for continuous updates.

### Subsystems

Contains feature-level shared services only when the feature needs state
or operations that do not belong to one entity.

Examples: a world-scoped target registry, feature-owned spatial lookup
service, or coordination service for external Actor integration.

Do not add a subsystem simply to make a function globally accessible.

### EntityConfigs

Contains Mass Entity Config assets that assemble Traits into entity
templates.

Examples: `DA_CrowdAgent_Base`, `DA_CrowdAgent_Guard`,
`DA_CrowdAgent_Archer`.

Use parent configs to share stable compositions. Avoid deep inheritance
chains that obscure the final composition.

### Data

Contains feature tuning data, tables, registries, or project-specific
configuration assets. Keep authored values separate from algorithmic
implementation where designers need iteration.

### Tests

Contains tests for Fragment initialization, query inclusion/exclusion,
Processor calculations, structural transitions, observer behavior,
expiration, feature interaction, and server/client behavior where
applicable.

## 6. Public API and cross-feature data contracts

Cross-feature Fragments are a common source of coupling.

Example: Combat needs to read a Movement-owned `VelocityFragment`.

Before sharing a type, decide: 1. Which feature owns the semantic
meaning? 2. Which module owns the C++ type? 3. Is the data truly generic
or does it belong to one domain? 4. Which systems may write it? 5. Who
owns its lifecycle? 6. Is the dependency one-way?

Options:

**A. Shared core contract:** move a genuinely generic type into ECSCore
if several features need it and it has stable semantics.

**B. Feature-owned public type:** keep the type in its owning feature's
Public API and let consumers depend on that feature in one direction.

**C. Request/result contract:** use a shared request/result Fragment or
event-like data contract when features should communicate without
depending on each other's implementation.

Avoid duplicating semantically identical Fragments. Avoid a `Common`
folder that becomes an unowned dumping ground.

## 7. Example: Damage feature

``` text
Feature_Combat/
├── Public/Combat/Damage/
│   ├── Fragments/
│   │   ├── HealthFragment.h
│   │   └── PendingDamageFragment.h
│   └── Tags/
│       └── InvulnerableTag.h
└── Private/Combat/Damage/
    ├── Processors/
    │   ├── DamageResolutionProcessor.cpp
    │   └── DeathDetectionProcessor.cpp
    ├── Traits/
    │   └── DamageableTrait.cpp
    ├── Observers/
    │   └── DeadTagObserver.cpp
    └── Tests/
        └── DamageFeatureTests.cpp

Content/Gameplay/Combat/
├── EntityConfigs/
├── Traits/
└── Data/
```

The exact Fragment placement depends on whether Health is owned by
Combat, a separate Vitality feature, or ECSCore. Choose one owner and
document it.

## 8. Example: Movement feature

``` text
Feature_Movement/
├── Public/Movement/Fragments/
│   ├── DesiredMovementFragment.h
│   └── MovementModeFragment.h
└── Private/Movement/
    ├── Processors/
    │   ├── SteeringProcessor.cpp
    │   ├── AvoidanceProcessor.cpp
    │   └── MovementIntegrationProcessor.cpp
    ├── Traits/
    └── Tests/

Content/Gameplay/Movement/
├── EntityConfigs/
└── Data/
```

Use built-in Mass Movement capabilities when they fit. Do not recreate
built-in functionality without a project-specific reason.

## 9. Unreal module and plugin rules

Unreal modules are compile-time building blocks for code organization.
They provide dependency declarations and Public/Private boundaries.

Plugins can contain code and content. For a content-bearing plugin,
configure the plugin descriptor appropriately, including
`CanContainContent` where needed.

Game Feature Plugins and Modular Gameplay provide runtime feature
activation/deactivation and extension points. They are separate from ECS
itself.

Distinguish: - **ECS composition:** which data an entity has. -
**Feature/plugin modularity:** which code/content package exists, is
loaded, or activated. - **Module dependencies:** which C++ APIs can
depend on one another.

Do not confuse these layers.

## 10. Naming conventions

Choose and enforce one convention.

  Element               Suggested naming
  --------------------- ------------------------------
  Fragment              `FHealthFragment`
  Tag                   `FDeadTag`
  Processor             `UDamageResolutionProcessor`
  Trait                 `UDamageableTrait`
  Entity Config asset   `DA_EntityConfig_CrowdGuard`
  Feature plugin        `Feature_Combat`
  Subsystem             `UCombatWorldSubsystem`

Follow reflected-type naming and existing project style. Do not rename
engine concepts to imitate another ECS framework.

## 11. Structural anti-patterns

Avoid: - one global Fragments folder when feature ownership becomes
unclear; - one global Processors folder with no domain grouping; -
putting all shared types into ECSCore; - circular feature
dependencies; - exposing private implementation headers; - creating one
subsystem per Processor; - putting gameplay logic in Fragments; -
putting all behavior into Traits; - custom Traits when built-in Traits
already fit; - empty folders created speculatively; - assuming a Game
Feature Plugin automatically creates an ECS feature.

## 12. References

-   Epic --- [Unreal Engine
    Modules](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules)
-   Epic ---
    [Plugins](https://dev.epicgames.com/documentation/en-us/unreal-engine/plugins-in-unreal-engine)
-   Epic --- [Game Features and Modular
    Gameplay](https://dev.epicgames.com/documentation/en-us/unreal-engine/game-features-and-modular-gameplay-in-unreal-engine)
-   Epic --- [Game Framework Component
    Manager](https://dev.epicgames.com/documentation/en-us/unreal-engine/game-framework-component-manager-in-unreal-engine)
-   Epic --- [Mass Entity
    Overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-entity-in-unreal-engine)
