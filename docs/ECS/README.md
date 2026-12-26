---
audience:
- gameplay engineers
- technical architects
- AI coding assistants
document_type: index
engine_basis: Unreal Engine 5.9 documentation
language: en
title: Entity Component System (ECS) --- Documentation Index
topic: Entity Component System; Unreal Engine Mass Entity
---

# Entity Component System (ECS) --- Documentation Index

## Scope

This documentation explains general ECS principles using **Unreal Engine
Mass Entity** as its concrete implementation reference. It separates
general ECS principles, Mass Entity mechanisms, and project-level
architecture conventions.

## Documents

1.  `01-why-use-ecs.md` --- purpose, problems solved, trade-offs, and
    feature examples.
2.  `02-ecs-architecture-and-runtime.md` --- ECS model, Mass Entity
    architecture, runtime processing, composition changes, lifecycle,
    and integration boundaries.
3.  `03-ecs-feature-file-structure.md` --- recommended feature-first
    source/content layout, module/plugin boundaries, and ownership
    rules.
4.  `04-adding-a-feature-decision-tree.md` --- decision tree and
    workflow for designing a new ECS feature.

## Canonical terminology

-   **Entity:** identity representing one instance of a thing.
-   **Fragment:** Mass Entity's primary per-entity data element;
    data-only.
-   **Tag:** zero-data Fragment whose presence/absence expresses state
    or category.
-   **Chunk Fragment:** data associated with a chunk rather than one
    entity.
-   **Archetype:** group of entities with identical Fragment/Tag
    composition.
-   **Chunk:** memory batch holding entities with the same archetype.
-   **Processor:** Mass Entity system abstraction that processes batches
    of matching entities.
-   **Entity Query:** declaration of Fragment, Tag, and subsystem
    requirements.
-   **Trait:** reusable configuration unit contributing Fragments and
    feature setup.
-   **Entity Config:** asset describing a composition of Traits used to
    build an entity template.
-   **Command Buffer:** deferred mechanism for safely applying entity
    operations and structural changes.
-   **Observer Processor:** Processor notified when specified entity
    operations occur.
-   **Signal:** lightweight notification requesting or triggering
    processing; not a general payload-rich event bus.

## Critical rules

1.  Entities and Fragments are data, not behavior containers.
2.  Processors contain behavior and should generally be stateless with
    respect to individual entities.
3.  Queries should declare the minimum data and subsystem requirements
    needed.
4.  Use Mass-supported deferred operations for structural changes during
    processing.
5.  Group code by domain capability, then by ECS primitive.
6.  Share common Fragment types through deliberate shared modules, not
    circular feature dependencies.
7.  Do not force every gameplay object into Mass; Actors and Components
    remain appropriate for interactive and engine-integrated objects.
8.  ECS enables data-oriented processing but does not guarantee every
    workload becomes faster.

## Reading order

Onboarding: documents 01 → 02 → 03 → 04. For implementation work, start
with document 04, then consult documents 02 and 03.

## Official references

-   Epic --- [Mass Entity
    Overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-entity-in-unreal-engine)
-   Epic --- [Mass Gameplay
    Overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine)
-   Epic --- [Mass Entity
    API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity)
-   Epic --- [MassEntityQuery
    API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/MassEntity/FMassEntityQuery)
-   Epic --- [Game Features and Modular
    Gameplay](https://dev.epicgames.com/documentation/en-us/unreal-engine/game-features-and-modular-gameplay-in-unreal-engine)
-   Epic --- [Unreal Engine
    Modules](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules)

## Version policy

The concrete Unreal references are based on Unreal Engine 5.9
documentation. Mass Entity APIs and plugin organization can evolve.
Inspect the exact engine version's headers, API docs, samples, and
project code before implementation.
