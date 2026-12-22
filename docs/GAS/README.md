---
title: "Unreal Gameplay Ability System (GAS) — LLM Documentation Index"
document_type: "index"
topic: "Unreal Engine Gameplay Ability System"
engine_version_basis: "Unreal Engine 5.9 documentation; verify APIs against the project's exact engine version"
audience: ["gameplay programmers", "technical designers", "AI coding assistants"]
language: "en"
---

# Unreal Gameplay Ability System (GAS)

## Purpose

This documentation set explains Unreal Engine's Gameplay Ability System (GAS), its architectural model, a practical project-level source layout, and a repeatable decision process for adding gameplay features.

It is written for both human developers and retrieval-augmented / coding LLM workflows. Each file is self-contained enough to be retrieved independently, while this index defines the canonical terminology and reading order.

## Documents

1. [`01-purpose-and-problems-solved.md`](./01-purpose-and-problems-solved.md) — what GAS is for, which recurring gameplay problems it addresses, and representative features.
2. [`02-architecture-and-runtime-flow.md`](./02-architecture-and-runtime-flow.md) — core runtime objects, responsibilities, ownership, effect lifecycle, execution flow, networking, and design boundaries.
3. [`03-project-file-structure.md`](./03-project-file-structure.md) — a recommended project-level source and content layout, with ownership rules for each folder.
4. [`04-feature-design-decision-tree.md`](./04-feature-design-decision-tree.md) — a decision tree and implementation workflow for deciding which GAS primitive(s) a new feature requires.

## Canonical terminology

Use these meanings consistently:

- **Ability System Component (ASC):** `UAbilitySystemComponent`, the runtime hub that manages an actor's abilities, attributes, active Gameplay Effects, tags, gameplay events, and related GAS state.
- **Gameplay Ability:** `UGameplayAbility`, an action or behavior that can be granted to an actor and activated.
- **Gameplay Effect (GE):** `UGameplayEffect`, a definition describing consequences applied to a target, such as attribute changes, granted tags, duration, periodic behavior, or other configured effect behavior.
- **Gameplay Effect Spec:** `FGameplayEffectSpec`, the runtime application data for a GE definition. It carries context and level-dependent/runtime parameters.
- **Active Gameplay Effect:** the runtime record/handle for an applied effect that remains active (for example, a duration or infinite effect).
- **Attribute:** a numerical gameplay value represented by GAS, usually declared in an `UAttributeSet`.
- **Attribute Set:** a native C++ class derived from `UAttributeSet` that declares and validates related attributes.
- **Gameplay Tag:** a hierarchical, named gameplay label used for state, requirements, blocking, routing, and classification.
- **Gameplay Cue:** a presentation-oriented mechanism for responding to gameplay events/effect states with audiovisual feedback.
- **Ability Task:** an asynchronous task used by an ability to wait for events or coordinate latent gameplay operations.
- **Gameplay Event:** a tag-addressed event with payload data that can trigger or communicate with abilities.
- **Effect Context:** contextual metadata describing an effect application (instigator, causer, hit result, source object, and project-specific context data where appropriate).

## Important scope and accuracy rules

- GAS is a framework, not a complete game architecture. A project still owns its combat rules, inventory, AI, persistence, UI, animation policy, and content authoring conventions.
- The folder structure in document 03 is a recommended **game-project layout**, not a claim about the internal directory structure of Epic's engine plugin.
- Engine APIs and behavior can change between Unreal versions. The documentation basis here is the official Unreal Engine 5.9 documentation available at the time this set was prepared. Confirm signatures and version-specific features in the installed engine headers and plugin source.
- GAS setup requires native code for foundational pieces such as Attribute Sets and project integration. Many Gameplay Ability and Gameplay Effect assets can be authored in Blueprint or data assets, depending on the project.
- Do not assume every GAS operation is client-predictable. Prediction support depends on the operation, execution path, ability configuration, and network policy.
- Do not use a Gameplay Effect as a general-purpose place to put arbitrary gameplay code. Prefer abilities, calculations, components, tasks, or dedicated gameplay services according to responsibility.

## Recommended reading order

Read documents 01 → 02 → 03 → 04 when onboarding. For implementation work, retrieve document 04 first, then retrieve the relevant architecture sections from document 02 and the file ownership guidance from document 03.

## Primary references

- Epic Games, [Gameplay Ability System](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-ability-system-for-unreal-engine)
- Epic Games, [Understanding the Gameplay Ability System](https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-the-unreal-engine-gameplay-ability-system)
- Epic Games, [Gameplay Effects](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine)
- Epic Games, [Gameplay Abilities](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-abilities-in-unreal-engine)
- Epic Games, [Abilities in Lyra](https://dev.epicgames.com/documentation/en-us/unreal-engine/abilities-in-lyra-in-unreal-engine)
- Tranek, [GASDocumentation](https://github.com/tranek/GASDocumentation) — valuable community explanation and sample code; not official Epic documentation and version-specific.
