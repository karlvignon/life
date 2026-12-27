import { describe, expect, it, vi } from "vitest";
import { GameClient } from "@/client/code/App/GameClient";
import { PreSimulationStage } from "@/client/code/Core/Contracts/Simulation.contract";
import { RecordingScheduler } from "@/client/code/Core/ECS/Testing/AccessRecorder";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { World } from "@/client/code/Core/ECS/World";
import { FakePlatform } from "@/client/code/Core/Runtime/FakePlatform";
import { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { LocalSession } from "../LocalSession";
import { BUSY_GAME, BUSY_SCRIPT, BUSY_SCRIPT_TICKS } from "../Net/busyGame";
import { SERVICE_COVERAGE } from "./serviceCoverage";

// Un test de règles : ses propres cartes et son propre barème.
vi.mock(
  "@/shared/content/cards/CardCostTable",
  () => import("@/shared/content/Testing/ruleCardCosts"),
);
vi.mock("@/shared/content/cards/Card.catalog", async (original) =>
  (await import("@/shared/content/Testing/ruleCards")).withRuleCards(
    await original(),
  ),
);

/**
 * Contrat de frame du client : l'ordre de ses systèmes, la façon dont il est
 * obtenu, et qui écrit quoi. Un échec ici signale un changement
 * d'architecture, pas un détail : on met le contrat à jour en connaissance de
 * cause.
 *
 * La présentation (renderers Pixi) n'est pas couverte : elle ne s'instancie
 * pas hors navigateur. Les règles du jeu non plus : elles sont dans le moteur
 * du serveur, dont l'ordre d'un pas se lit dans `GameEngine.step`.
 */
function createClient() {
  const world = new World();
  const scheduler = new RecordingScheduler().attach(world);
  const session = new LocalSession(BUSY_GAME);
  const client = new GameClient(
    new FakePlatform(320, 240),
    { devOptions: { display: { devUi: true, displayChunkRender: true } } },
    session,
    new GameRuntime(world, scheduler),
  );
  return { client, session, scheduler };
}

/** La feature propriétaire d'un système est le préfixe de son nom. */
function featureOf(systemName: string): string {
  return systemName.slice(0, systemName.indexOf("."));
}

/**
 * Valeurs écrites par plus d'une feature. Chaque entrée est une exception
 * assumée : un contrat fait pour ça. En ajouter une se justifie ici.
 */
const KNOWN_SHARED_WRITERS: Record<string, string[]> = {
  // Journal des attributs changés : la réplication y consigne ce qu'elle
  // reçoit, l'extraction de la carte le vide pour redessiner.
  "attributes.change-log": ["map", "net"],
  // File des commandes du joueur : les entrées de Cards la remplissent,
  // l'envoi de Net la vide.
  "cards.command-queue": ["cards", "net"],
};

describe("frame contract of the client", () => {
  it("runs the client systems in this order", () => {
    const { scheduler } = createClient();

    expect(
      scheduler.describe().map(({ phase, name }) => `${phase} › ${name}`),
    ).toEqual([
      "Input › core.input",
      "Input › player.selection",
      "Input › map.camera-input",
      "Input › map.grid-layout",
      "Input › map.hover-input",
      "Input › map.waypoint-input",
      "Input › cards.selection-input",
      "Input › cards.play-input",
      "Input › cards.creator-input",
      // Ce que l'autorité a envoyé, avant tout ce qui le lit.
      "PreSimulation › net.replication-apply",
      // La saison se déduit du cycle reçu.
      "PreSimulation › season.progress",
      // Ce que le joueur a demandé pendant la frame part vers l'autorité.
      "PreSimulation › net.command-uplink",
      // Réactions aux faits reçus pendant la frame.
      "PostSimulation › cards.selection-reset",
      "RenderExtraction › map.render-extraction",
      "RenderExtraction › map.seed-range-extraction",
      "RenderExtraction › map.spores-extraction",
      "RenderExtraction › map.waypoint-extraction",
      "RenderExtraction › map.tile-info-extraction",
      "RenderExtraction › map.debug-overlay-extraction",
      "RenderExtraction › loots.pickups-extraction",
      "Render › core.render-timer",
      "Render › core.event-flush",
      "Render › core.frame-end",
    ]);
  });

  it("orders features with named stages, never with private numbers", () => {
    const { scheduler } = createClient();
    const stages = new Set<number>(Object.values(PreSimulationStage));

    const offenders = scheduler
      .describe()
      .filter(({ name }) => featureOf(name) !== "core")
      .filter(({ priority }) => priority !== undefined)
      .filter(
        ({ phase, priority }) =>
          phase !== SystemPhase.PreSimulation || !stages.has(priority!),
      )
      .map(({ name, priority }) => `${name} (${priority})`);

    expect(offenders).toEqual([]);
  });

  it("names every system after its feature", () => {
    const { scheduler } = createClient();

    for (const { name } of scheduler.describe()) {
      expect(name).toMatch(/^[a-z]+\.[a-z-]+$/);
    }
  });

  it("lets a single feature write each value, known exceptions aside", () => {
    const { scheduler } = createClient();
    const writers = new Map<string, Set<string>>();
    for (const { name, writes } of scheduler.describe()) {
      for (const { description } of writes) {
        const features = writers.get(description) ?? new Set();
        writers.set(description, features.add(featureOf(name)));
      }
    }
    const shared = Object.fromEntries(
      [...writers]
        .filter(([, features]) => features.size > 1)
        .map(([type, features]) => [type, [...features].sort()] as const),
    );

    expect(shared).toEqual(KNOWN_SHARED_WRITERS);
  });

  it("touches nothing a system has not declared", () => {
    const { client, session, scheduler } = createClient();

    // Une partie qui touche à tout : cellules, modificateurs, cartes créées,
    // météo, carte vidée.
    for (let tick = 1; tick <= BUSY_SCRIPT_TICKS; tick += 1) {
      for (const command of BUSY_SCRIPT[tick] ?? []) session.send(command);
      client.frame(session.tickMs);
    }

    expect(session.engine.state.board.lifeSequence).toBeGreaterThan(50);
    expect(
      scheduler.recorder.undeclaredAccesses(scheduler, SERVICE_COVERAGE),
    ).toEqual([]);
  });
});
