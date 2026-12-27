import { describe, expect, it } from "vitest";
import { GameClient } from "@/client/code/App/GameClient";
import { CardRulesResource } from "@/client/code/Cards/main";
import {
  DevSettingsResource,
  type DevSettings,
} from "@/client/code/Core/Contracts/DevSettings.contract";
import { WeatherSnapshotResource } from "@/client/code/Core/Contracts/Weather.contract";
import { FakePlatform } from "@/client/code/Core/Runtime/FakePlatform";
import { SimulationSpeedResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { DevUiEvents } from "@/client/code/DevTools/Resources/DevUiEvents.resource";
import {
  DevUIMetrics,
  DevUIMetricsResource,
} from "@/client/code/DevTools/Resources/DevUIMetrics.resource";
import {
  createDevUIPanelState,
  DevUIPanelStateResource,
} from "@/client/code/DevTools/Resources/DevUIPanelState.resource";
import { DevUIViewDataResource } from "@/client/code/DevTools/Resources/DevUIViewData.resource";
import {
  DevUIExtractionSystem,
  extractDevUI,
} from "@/client/code/DevTools/Systems/DevUIExtraction.system";
import { DevUIInputSystem } from "@/client/code/DevTools/Systems/DevUIInput.system";
import {
  MAX_OVERRIDE_DEGREES,
  MAX_OVERRIDE_WIND_STRENGTH,
  MIN_OVERRIDE_DEGREES,
  MIN_OVERRIDE_WIND_STRENGTH,
} from "@/client/code/DevTools/Types/DevUI.type";
import type { GameCommand } from "@/client/code/Net/main";
import { WeatherOverrideResource } from "@/client/code/Weather/main";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import { MAXIMUM_CARD_CAPACITY } from "@/shared/content/loots";
import { LocalSession } from "../../LocalSession";

const SPEED = { minSpeed: 0, maxSpeed: 20, initialSpeed: 1 };
const MID_WIND = (MIN_OVERRIDE_WIND_STRENGTH + MAX_OVERRIDE_WIND_STRENGTH) / 2;

/** Une partie locale qui retient les commandes que le client lui envoie. */
class RecordedSession extends LocalSession {
  readonly sent: GameCommand[] = [];

  override send(command: GameCommand): void {
    this.sent.push(command);
    super.send(command);
  }
}

/**
 * Le panneau sans Pixi, sur un client relié à une partie locale : ses
 * entrées, son extraction, et les vrais propriétaires de ce qu'il demande
 * (la vitesse, les règles de cartes et la météo sont au moteur).
 */
function setup(devSettings: Partial<DevSettings> = {}) {
  const session = new RecordedSession({ match: { simulation: SPEED } });
  const client = new GameClient(new FakePlatform(), { devSettings }, session);
  const { runtime } = client;
  const { world } = runtime;
  const metrics = new DevUIMetrics();
  const events = DevUiEvents.install(world);
  runtime
    .addResource(DevUIPanelStateResource, createDevUIPanelState())
    .addResource(DevUIMetricsResource, metrics)
    .addResource(DevUIViewDataResource, extractDevUI(world, metrics))
    .addSystem(new DevUIInputSystem())
    .addSystem(new DevUIExtractionSystem());
  // La partie telle qu'elle commence.
  client.frame(0);
  return {
    session,
    events,
    /** Une frame du client : le moteur n'avance pas. */
    frame: () => client.frame(0),
    /**
     * Ce que le panneau vient de demander part vers le moteur, le moteur
     * fait un pas, et le client en reçoit le résultat.
     */
    act(): void {
      client.frame(0);
      session.step();
      client.frame(0);
    },
    cardRules: world.resources.get(CardRulesResource),
    settings: world.resources.get(DevSettingsResource),
    speed: world.resources.get(SimulationSpeedResource),
    override: () => world.resources.get(WeatherOverrideResource).value,
    weather: () => world.resources.get(WeatherSnapshotResource),
    view: () => world.resources.get(DevUIViewDataResource),
  };
}

describe("DevUIInputSystem", () => {
  it("changes nothing without any intent", () => {
    const { act, override, session, settings, speed } = setup();
    const before = { ...settings };

    act();

    expect(settings).toEqual(before);
    expect(speed.stepsPerSecond).toBe(SPEED.initialSpeed);
    expect(override()).toBeNull();
    expect(session.sent).toEqual([]);
  });

  it("folds and reopens its panel, without asking the game anything", () => {
    const { events, frame, session, view } = setup();
    expect(view().open).toBe(true);

    events.emit("panel:toggle", { open: false });
    frame();
    expect(view().open).toBe(false);

    events.emit("panel:toggle", { open: true });
    frame();
    expect(view().open).toBe(true);
    expect(session.sent).toEqual([]);
  });

  it("folds the behaviors without folding the settings", () => {
    const { events, frame, session, view } = setup();
    expect(view()).toMatchObject({ open: true, behaviorsOpen: true });

    events.emit("behaviors:toggle", { open: false });
    frame();
    expect(view()).toMatchObject({ open: true, behaviorsOpen: false });

    events.emit("behaviors:toggle", { open: true });
    events.emit("panel:toggle", { open: false });
    frame();
    expect(view()).toMatchObject({ open: false, behaviorsOpen: true });
    expect(session.sent).toEqual([]);
  });

  it("asks the game for behavior cards of the chosen capacity", () => {
    const { events, frame, session, view } = setup();
    const { id: cardId } = LOOT_CARDS[0]!;
    expect(view().behaviorCapacity).toBe(1);

    events.emit("behavior:give", { cardId });
    frame();
    events.emit("behaviors:capacity", { capacity: 2 });
    events.emit("behavior:give", { cardId });
    frame();

    expect(view().behaviorCapacity).toBe(2);
    const give = { kind: "give-card", playerId: expect.anything(), cardId };
    expect(session.sent).toEqual([
      { ...give, capacity: 1 },
      { ...give, capacity: 2 },
    ]);
  });

  it("keeps the capacity among those a card can have", () => {
    const { events, frame, view } = setup();
    for (const [asked, kept] of [
      [MAXIMUM_CARD_CAPACITY + 1, MAXIMUM_CARD_CAPACITY],
      [0, 1],
    ] as const) {
      events.emit("behaviors:capacity", { capacity: asked });
      frame();
      expect(view().behaviorCapacity).toBe(kept);
    }
  });

  it("asks the game to take a behavior card back", () => {
    const { events, frame, session } = setup();

    events.emit("behavior:remove", { cardId: "loot:poison:1#1" });
    frame();

    expect(session.sent).toEqual([
      {
        kind: "remove-card",
        playerId: expect.anything(),
        cardId: "loot:poison:1#1",
      },
    ]);
  });

  it("asks the game for a speed inside the simulation bounds", () => {
    const { act, events, speed, view } = setup();

    events.emit("speed:change", { normalized: 0.5 });
    act();
    expect(speed.stepsPerSecond).toBe((SPEED.minSpeed + SPEED.maxSpeed) / 2);
    expect(view().speed).toEqual({
      value: speed.stepsPerSecond,
      normalized: 0.5,
    });

    events.emit("speed:change", { normalized: 7 });
    act();
    expect(speed.stepsPerSecond).toBe(SPEED.maxSpeed);

    events.emit("speed:change", { normalized: 0 });
    act();
    expect(speed.stepsPerSecond).toBe(SPEED.minSpeed);
  });

  it("writes the display toggles it owns into the dev settings", () => {
    const { events, frame, session, settings, view } = setup();

    events.emit("reproductibility-map:toggle", { enabled: true });
    events.emit("team-colors:toggle", { enabled: true });
    frame();

    expect(settings).toMatchObject({
      reproductibilityMapEnabled: true,
      teamColorsEnabled: true,
    });
    expect(view()).toMatchObject({
      reproductibilityMapEnabled: true,
      teamColorsEnabled: true,
    });

    events.emit("team-colors:toggle", { enabled: false });
    frame();
    expect(settings.teamColorsEnabled).toBe(false);
    expect(settings.reproductibilityMapEnabled).toBe(true);
    expect(view().teamColorsEnabled).toBe(false);
    // Ce sont des réglages d'affichage : le moteur n'en entend rien.
    expect(session.sent).toEqual([]);
  });

  it("shows a setting that starts enabled as checked", () => {
    const { frame, view } = setup({ teamColorsEnabled: true });

    // Dès l'enregistrement, avant la première frame.
    expect(view()).toMatchObject({
      teamColorsEnabled: true,
      reproductibilityMapEnabled: false,
    });

    frame();
    expect(view().teamColorsEnabled).toBe(true);
  });

  it("asks the game to change the cost rule instead of writing it", () => {
    const { cardRules, events, frame, session, view } = setup();

    events.emit("card-stamina-cost:toggle", { disabled: true });
    frame();

    expect(cardRules.staminaCostsDisabled).toBe(false);
    // La case suit la règle de la partie, pas le clic.
    expect(view().cardStaminaCostsDisabled).toBe(false);
    expect(session.sent).toEqual([
      { kind: "set-rules", rules: { staminaCostsDisabled: true } },
    ]);

    // Le moteur l'accepte : la règle revient avec l'état de la partie.
    session.step();
    frame();
    expect(cardRules.staminaCostsDisabled).toBe(true);
    expect(view().cardStaminaCostsDisabled).toBe(true);
  });

  it("asks the game for an override with denormalized slider values", () => {
    const { act, events, override, view, weather } = setup();

    events.emit("weather-override:toggle", { enabled: true });
    events.emit("weather-override:wind-change", { windStrength: 0.5 });
    events.emit("weather-override:degrees-change", { degrees: 1 });
    act();

    expect(override()).toEqual({
      enabled: true,
      windStrength: MID_WIND,
      degrees: MAX_OVERRIDE_DEGREES,
    });
    expect(weather()).toMatchObject({
      windStrength: MID_WIND,
      degrees: MAX_OVERRIDE_DEGREES,
    });
    expect(view()).toMatchObject({
      weatherOverrideEnabled: true,
      windStrength: { value: MID_WIND, normalized: 0.5 },
      degrees: { value: MAX_OVERRIDE_DEGREES, normalized: 1 },
    });
  });

  it("switches the override on from the weather of the moment", () => {
    const { act, events, override, weather } = setup();
    const live = weather();

    events.emit("weather-override:toggle", { enabled: true });
    act();

    expect(override()).toEqual({
      enabled: true,
      windStrength: live.windStrength,
      degrees: live.degrees,
    });
  });

  it("keeps the override values when it is switched off", () => {
    const { act, events, override, session, view, weather } = setup();
    const live = weather();
    events.emit("weather-override:toggle", { enabled: true });
    events.emit("weather-override:degrees-change", { degrees: 0 });
    act();
    const applied = override();
    expect(session.sent).toHaveLength(1);

    // Sans nouvelle intention, rien n'est redemandé au moteur.
    act();
    expect(override()).toEqual(applied);
    expect(session.sent).toHaveLength(1);

    events.emit("weather-override:toggle", { enabled: false });
    act();
    expect(override()).toEqual({
      enabled: false,
      windStrength: live.windStrength,
      degrees: MIN_OVERRIDE_DEGREES,
    });
    // Les curseurs reviennent sur la météo saisonnière.
    expect(weather().degrees).toBe(live.degrees);
    expect(view()).toMatchObject({
      weatherOverrideEnabled: false,
      degrees: { value: live.degrees },
    });
  });
});
