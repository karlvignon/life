import {
  auth,
  loginEndpoint,
  registerEndpoint,
  userdataEndpoint,
} from "@colyseus/auth";
import type { AuthService } from "../services/account/auth.service";

/**
 * Routes de compte, hors partie :
 *
 * - `POST /auth/register` `{ email, password, options: { displayName } }` ;
 * - `POST /auth/login` `{ email, password }` ;
 * - `GET /auth/userdata`, avec le jeton en `Authorization: Bearer`.
 *
 * Les deux premières répondent `{ user, token }`, la troisième `{ user }`.
 * Un refus répond 401 `{ error }`, un code de `AUTH_ERROR`.
 *
 * Ce sont les routes de `@colyseus/auth`, que le SDK du client sait appeler.
 * Celles qu'il propose en plus (connexion anonyme, mot de passe oublié,
 * OAuth) ne sont pas montées : un joueur a toujours un compte.
 */
export function accountEndpoints(service: AuthService) {
  // `@colyseus/auth` lit ses réglages dans ce singleton, à chaque requête.
  Object.assign(auth.settings, service.callbacks);
  return {
    register: registerEndpoint(),
    login: loginEndpoint(),
    userdata: userdataEndpoint(),
  };
}
