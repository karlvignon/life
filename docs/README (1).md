# Hybrid, Feature-Oriented Game Architecture

## Purpose
This documentation explains how to organize a game around cohesive gameplay features while allowing each feature to use the most appropriate implementation model: object-oriented gameplay objects, Actor-Component composition, ECS, state machines, behavior trees, event-driven communication, data-driven definitions, and specialized frameworks.

The examples are illustrative architecture exercises, not claims about the private source-code architecture of the named commercial games.

## Files
1. `01-feature-oriented-hybrid-architecture.md` — definition, boundaries, and composition of architectural models.
2. `02-common-gameplay-systems-and-composition.md` — common systems and how they communicate and depend on each other.
3. `03-architecture-examples-by-game-genre.md` — worked examples for a hack-and-slash, an FPS, and a digital board game.
4. `04-designing-a-feature-from-a-simple-idea.md` — a repeatable method for turning a gameplay idea into a feature design.

## Core principles
- Organize the codebase around player-facing capabilities and gameplay domains, not only technical types.
- Select implementation models per problem; do not force every feature into ECS or OOP.
- Keep one authoritative owner for each piece of mutable gameplay state.
- Make dependencies and data flow explicit.
- Prefer stable contracts between features over direct access to implementation details.
- Use events for facts that have happened, commands for requested actions, and queries for information.
- Treat networking, save/load, replay, and determinism as design constraints when relevant, not late add-ons.
- Separate gameplay rules from presentation whenever practical.

## Engine context
The documentation is engine-agnostic, with Unreal Engine 5 concepts used as concrete examples. In Unreal, the Gameplay Framework, Actor Components, Gameplay Ability System, StateTree, Behavior Trees, and Mass Entity are complementary tools, not mutually exclusive project-wide architectures.

## Terminology
- **Feature**: a cohesive player-facing or gameplay capability with clear responsibility and contracts.
- **System**: a runtime mechanism that performs a focused responsibility.
- **Architecture style**: a way of structuring code and runtime behavior, such as OOP, ECS, or event-driven architecture.
- **Framework**: reusable engine or project infrastructure that provides conventions and runtime services.
- **Integration contract**: the explicit commands, events, queries, interfaces, or data structures through which features interact.
- **Authoritative state**: the single source of truth for a mutable value or rule.

## Official references
- Unreal Gameplay Framework: https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-framework-in-unreal-engine
- Unreal Actor Components: https://dev.epicgames.com/documentation/en-us/unreal-engine/components-in-unreal-engine
- Unreal Gameplay Ability System: https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-ability-system-for-unreal-engine
- Unreal Gameplay Ability System overview: https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-the-unreal-engine-gameplay-ability-system
- Unreal StateTree: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine
- Unreal Mass Gameplay: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine
- Unity modular architecture and ScriptableObjects: https://unity.com/how-to/get-started-with-scriptableobjects-demo
- Unity ScriptableObject reference: https://docs.unity.com/en-us/engine/6000.5/manual/scripting/fundamental-unity-types/class-scriptable-object

## Versioning and evidence
Engine APIs and editor workflows evolve. Validate exact APIs against the project's engine version. The architectural examples in this pack are recommendations and should not be mistaken for engine requirements or reverse-engineered descriptions of commercial games.
