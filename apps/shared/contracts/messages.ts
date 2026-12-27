import type { ClearMapDto } from "./messages/clearMap.message";
import type { CreateCardDto } from "./messages/createCard.message";
import type { DiscardCardDto } from "./messages/discardCard.message";
import type { GiveCardDto } from "./messages/giveCard.message";
import type { PlayCardDto } from "./messages/playCard.message";
import type { RemoveCardDto } from "./messages/removeCard.message";
import type { SetCardRulesDto } from "./messages/setCardRules.message";
import type { SetSpeedDto } from "./messages/setSpeed.message";
import type { SetWaypointDto } from "./messages/setWaypoint.message";
import type { SetWeatherOverrideDto } from "./messages/setWeatherOverride.message";
import type { StartMatchDto } from "./messages/startMatch.message";
import type { TakeSeatDto } from "./messages/takeSeat.message";

/**
 * Messages qu'un client envoie à sa room de partie : leur nom, et la forme
 * que le serveur en exige. Un message d'une autre forme déconnecte son
 * émetteur.
 */
export interface ClientMessages {
  // Avant le lancement
  takeSeat: TakeSeatDto;
  startMatch: StartMatchDto;
  // En partie
  playCard: PlayCardDto;
  createCard: CreateCardDto;
  discardCard: DiscardCardDto;
  setWaypoint: SetWaypointDto;
  // Réglages : un serveur de développement seulement
  clearMap: ClearMapDto;
  setSpeed: SetSpeedDto;
  setCardRules: SetCardRulesDto;
  setWeatherOverride: SetWeatherOverrideDto;
  giveCard: GiveCardDto;
  removeCard: RemoveCardDto;
}

export type ClientMessageName = keyof ClientMessages;
