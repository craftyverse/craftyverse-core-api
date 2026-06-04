import fastifyCookie from "@fastify/cookie";
import cors from "@fastify/cors";
import fastify from "fastify";
import AutoLoad from "@fastify/autoload";
import { fileURLToPath } from "node:url";
import { join } from "path";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export const createApp = async () => {
  const app = fastify({
    bodyLimit: 2 * 1024 * 1024,
    logger: true,
  });

  app.register(cors, {
    origin: true,
    credentials: true,
  });

  app.register(fastifyCookie);

  /** AutoLoad **/
  // Do not touch the following lines
  // This loads all plugins defined in the plugins directory.
  await app.register(AutoLoad, {
    dir: join(__dirname, "plugins"),
    dirNameRoutePrefix: false,
    ignorePattern: /(\(no-autoload\)(\/|$)|\.test\.(ts|js)x?$)/,
  });

  return app;
};
