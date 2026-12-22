---
title: "Recommended GAS Project File Structure"
document_type: "implementation-reference"
topic: "Unreal Engine Gameplay Ability System"
engine_version_basis: "UE 5.9 concepts; project-specific layout"
keywords: ["folder structure", "C++", "Blueprint", "GameplayAbility", "GameplayEffect", "AttributeSet", "GameplayTag"]
---

# Recommended GAS Project File Structure

## 1. Scope

This document proposes a maintainable **game-project** layout for a project using Unreal Engine GAS.

It is not the directory structure of Epic's engine plugin. The plugin remains under the engine's `GameplayAbilities` plugin. The structure below organizes the project's own integration code, abilities, effects, attributes, tags, calculations, tasks, cues, and tests.

The exact layout should follow the project's module boundaries and content conventions. Do not create empty folders for systems the game does not need.

## 2. Recommended high-level layout

```text
Source/
└── MyGame/
    ├── MyGame.Build.cs
    ├── AbilitySystem/
    │   ├── Core/
    │   │   ├── MyAbilitySystemComponent.h
    │   │   ├── MyAbilitySystemComponent.cpp
    │   │   ├── MyAbilitySystemGlobals.h
    │   │   ├── MyAbilitySystemGlobals.cpp
    │   │   ├── MyGameplayEffectContext.h
    │   │   └── MyGameplayEffectContext.cpp
    │   │
    │   ├── Abilities/
    │   │   ├── MyGameplayAbility.h
    │   │   ├── MyGameplayAbility.cpp
    │   │   ├── AbilityInputConfig.h
    │   │   └── AbilityActivationPolicy.h
    │   │
    │   ├── Attributes/
    │   │   ├── MyAttributeSetBase.h
    │   │   ├── MyAttributeSetBase.cpp
    │   │   ├── HealthAttributeSet.h
    │   │   ├── HealthAttributeSet.cpp
    │   │   ├── CombatAttributeSet.h
    │   │   ├── CombatAttributeSet.cpp
    │   │   ├── ResourceAttributeSet.h
    │   │   └── ResourceAttributeSet.cpp
    │   │
    │   ├── Effects/
    │   │   ├── EffectTypes.h
    │   │   ├── EffectLibrary.h
    │   │   └── EffectLibrary.cpp
    │   │
    │   ├── Executions/
    │   │   ├── DamageExecution.h
    │   │   ├── DamageExecution.cpp
    │   │   ├── HealingExecution.h
    │   │   └── HealingExecution.cpp
    │   │
    │   ├── AbilityTasks/
    │   │   ├── AbilityTask_WaitForTargetConfirm.h
    │   │   └── AbilityTask_WaitForTargetConfirm.cpp
    │   │
    │   ├── GameplayCues/
    │   │   └── GameplayCueNotify_*.h/.cpp
    │   │
    │   ├── Tags/
    │   │   ├── GameplayTagRegistry.h
    │   │   └── GameplayTagRegistry.cpp
    │   │
    │   ├── Interfaces/
    │   │   └── AbilitySystemInterface implementations or project interfaces
    │   │
    │   └── Tests/
    │       ├── AttributeTests.cpp
    │       ├── EffectStackingTests.cpp
    │       └── AbilityLifecycleTests.cpp
    │
    └── Characters/
        ├── MyCharacterBase.h
        └── MyCharacterBase.cpp

Content/
└── Gameplay/
    └── AbilitySystem/
        ├── Abilities/
        │   ├── Combat/
        │   ├── Movement/
        │   ├── Defense/
        │   ├── Magic/
        │   └── Utility/
        │
        ├── Effects/
        │   ├── Damage/
        │   ├── Healing/
        │   ├── Buffs/
        │   ├── Debuffs/
        │   ├── Costs/
        │   ├── Cooldowns/
        │   └── Passives/
        │
        ├── Cues/
        │   ├── Impacts/
        │   ├── Status/
        │   ├── Buffs/
        │   └── Debuffs/
        │
        ├── Data/
        │   ├── AbilitySets/
        │   ├── AbilityLoadouts/
        │   └── EffectCatalogs/
        │
        └── UI/
            ├── Icons/
            └── Materials/
```

`GameplayCueNotify_*` classes may be C++ classes or Blueprint assets. Many Gameplay Abilities, Gameplay Effects, and Gameplay Cues are content assets rather than one C++ source file per feature.

## 3. Folder responsibilities

### `AbilitySystem/Core/`

Contains project-wide GAS integration:
- custom ASC subclass, if the project needs one;
- custom Ability System Globals, if needed;
- custom Gameplay Effect Context, if extra context data is required;
- shared initialization or helper logic.

Do not subclass `UAbilitySystemComponent` merely to create a wrapper around every engine function. Add project-specific behavior only when it has a clear ownership reason.

### `AbilitySystem/Abilities/`

Contains C++ base classes and reusable ability logic:
- project-wide activation conventions;
- common targeting hooks;
- input policy;
- common cancellation and cleanup;
- shared cost/cooldown conventions.

Concrete ability assets can live under `Content/Gameplay/AbilitySystem/Abilities/`.

Avoid creating one C++ class for every ability if a data-authored Gameplay Ability asset can express the behavior safely and clearly.

### `AbilitySystem/Attributes/`

Contains native Attribute Sets and attribute-specific invariants.

Possible grouping:
- Health: health and max health;
- Resources: mana, stamina, energy;
- Combat: attack, armor, critical chance;
- Movement: movement speed or other GAS-represented movement attributes.

Do not create a separate Attribute Set for every single attribute by default. Group related attributes based on ownership, replication, lifecycle, and domain boundaries.

### `AbilitySystem/Effects/`

Contains shared C++ helpers, effect types, or factories if required.

Most concrete Gameplay Effect definitions should be content assets under `Content/Gameplay/AbilitySystem/Effects/`.

Keep the GE asset declarative. Do not use it as an arbitrary script container.

### `AbilitySystem/Executions/`

Contains reusable `UGameplayEffectExecutionCalculation` implementations.

Examples:
- damage mitigation;
- healing derived from source stats;
- shield absorption;
- damage conversion.

Use an execution calculation when the formula requires contextual inputs or several captured attributes. Simple fixed or scalable attribute modifiers do not need a custom execution class.

### `AbilitySystem/AbilityTasks/`

Contains custom `UAbilityTask` implementations when existing tasks do not cover a genuinely reusable asynchronous operation.

Examples:
- wait for a project-specific targeting confirmation;
- wait for a custom interaction protocol;
- coordinate a reusable asynchronous movement operation.

Do not build a custom task for a one-off synchronous operation. Ensure tasks unregister delegates and clean up timers/resources on cancellation and ability end.

### `AbilitySystem/GameplayCues/`

Contains C++ cue notifies or related presentation integration.

Keep cues presentation-focused. A cue may play sounds, particles, camera feedback, or animation reactions, but should not become the authority for damage, rewards, or other game-state mutations.

### `AbilitySystem/Tags/`

Contains native tag references, registration helpers, and project tag conventions where appropriate.

The actual tag dictionary may be configured through Unreal's Gameplay Tags settings and project config/data. Avoid multiple competing sources of truth.

Use a stable hierarchy and document naming rules. For example:
- `State.*`
- `Ability.*`
- `Cooldown.*`
- `Damage.Type.*`
- `Event.*`
- `Data.*`

### `AbilitySystem/Tests/`

Contains automated tests for gameplay rules:
- attribute clamping;
- base/current value behavior;
- effect expiration;
- effect removal;
- stacking and refresh;
- periodic ticks;
- tag grant/removal;
- activation blocking;
- cost/cooldown behavior;
- multiplayer authority and replication where test infrastructure allows.

Tests should verify observable gameplay semantics rather than only testing helper functions.

## 4. Content asset naming conventions

Choose one project-wide convention. Example:

| Asset type | Suggested prefix | Example |
|---|---|---|
| Gameplay Ability | `GA_` | `GA_Fireball` |
| Gameplay Effect | `GE_` | `GE_Buff_Haste` |
| Gameplay Cue | `GCN_` or project convention | `GCN_Status_Poisoned` |
| Attribute Set class | `U...AttributeSet` | `UHealthAttributeSet` |
| Execution Calculation | `ExecCalc_` | `ExecCalc_Damage` |
| Ability Task | `AbilityTask_` | `AbilityTask_WaitForTargetConfirm` |
| Ability Set data asset | `DA_AbilitySet_` | `DA_AbilitySet_Mage` |

Names should describe domain intent. Avoid names that only describe implementation details.

## 5. Example feature placement: poison

A poison feature may be represented as:

```text
Source/MyGame/AbilitySystem/
├── Attributes/
│   └── HealthAttributeSet.h/.cpp
├── Executions/
│   └── DamageExecution.h/.cpp       # only if damage resolution needs it
└── Tags/
    └── GameplayTagRegistry.h/.cpp   # if tags are registered in native code

Content/Gameplay/AbilitySystem/
├── Abilities/
│   └── Magic/
│       └── GA_PoisonBolt
├── Effects/
│   ├── Debuffs/
│   │   └── GE_Poison
│   └── Damage/
│       └── GE_PoisonDamage
└── Cues/
    └── Status/
        └── GCN_Poisoned
```

The exact design depends on whether poison is:
- a single periodic GE;
- a status GE that periodically applies a separate damage GE;
- a stackable effect;
- a source-dependent effect;
- an effect with immunity or cleanse interactions.

Do not create every possible file preemptively. Use the decision process in document 04.

## 6. Example feature placement: dash

```text
Content/Gameplay/AbilitySystem/
├── Abilities/
│   └── Movement/
│       └── GA_Dash
└── Effects/
    ├── Costs/
    │   └── GE_Cost_Stamina_Dash
    └── Cooldowns/
        └── GE_Cooldown_Dash
```

A custom movement component or task may be required depending on the dash's movement semantics. The GE should represent the stamina cost and cooldown; it should not be responsible for moving the character.

## 7. Module dependencies

A game module using GAS commonly needs the relevant Unreal modules in its `.Build.cs`, such as:
- `GameplayAbilities`
- `GameplayTags`
- `GameplayTasks`

The precise dependency list depends on which APIs the module uses and whether dependencies are public or private. Verify against the installed engine version and compile errors; do not copy a dependency list blindly.

Enable the Gameplay Ability System plugin in the project.

## 8. What belongs in C++ vs Blueprint/content?

A useful default:

| Concern | Typical location | Reason |
|---|---|---|
| ASC integration and actor info lifecycle | C++ | Foundational runtime integration |
| Attribute Set declarations | C++ | Attributes are native `UAttributeSet` properties |
| Shared base ability behavior | C++ | Reuse and enforce project conventions |
| One-off ability composition | Blueprint asset or C++ | Choose based on complexity and team workflow |
| GE configuration | GE content asset | Data-driven and designer-friendly |
| Complex reusable damage formula | C++ execution calculation | Typed, testable calculation logic |
| Simple fixed buff | GE asset | No custom code required |
| Custom asynchronous reusable operation | C++ Ability Task | Explicit lifecycle and delegates |
| Visual feedback | Gameplay Cue asset/class | Presentation concerns |
| Tag taxonomy | Project config and/or native references | Shared semantic vocabulary |

Blueprint is not inherently less robust. The decision should be based on complexity, reuse, testability, performance, designer iteration, and project conventions.

## 9. Avoid these structural mistakes

- Putting all abilities, effects, and attributes in one giant class.
- Creating a C++ class for every data-only effect without a reason.
- Putting combat formulas in UI or Gameplay Cue code.
- Making Attribute Sets responsible for inventory, AI, or persistence.
- Creating a custom Ability Task for every ability.
- Duplicating the same damage formula across weapon and spell code.
- Treating tags as unstructured strings scattered throughout the codebase.
- Naming a project folder `GAS` and assuming that makes the code modular.
- Mixing engine plugin source with project-owned integration code.

## 10. References

- Epic Games — [Gameplay Ability System](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-ability-system-for-unreal-engine)
- Epic Games — [Abilities in Lyra](https://dev.epicgames.com/documentation/en-us/unreal-engine/abilities-in-lyra-in-unreal-engine)
- Tranek — [GASDocumentation](https://github.com/tranek/GASDocumentation) (community sample; version-check before copying code)
