import { createGameServer } from "./app.config";
import { readServerEnv } from "./ServerEnv";
import { openDatabase } from "./services/db/client";
import { createServices } from "./services/services";

const env = readServerEnv();
const { db } = openDatabase(env.databaseUrl);
const server = createGameServer({
  dev: env.dev,
  services: createServices({ db, jwtSecret: env.jwtSecret }),
});

await server.listen(env.port, env.host);
console.log(
  `life server listening on ${env.host}:${env.port}${env.dev ? " (dev)" : ""}`,
);
