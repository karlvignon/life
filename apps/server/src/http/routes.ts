import { createRouter } from "@colyseus/core";
import type { Services } from "../services/services";
import { accountEndpoints } from "./account.routes";
import { collectionEndpoints } from "./collection.routes";

/** Tout ce que le serveur répond hors des rooms. */
export function httpRoutes(services: Services) {
  return createRouter({
    ...accountEndpoints(services.auth),
    ...collectionEndpoints(services),
  });
}
