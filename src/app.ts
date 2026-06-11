import fastifyCookie from "@fastify/cookie";
import cors from "@fastify/cors";
import fastify, { type FastifyBaseLogger, type FastifyServerOptions } from "fastify";
import AutoLoad from "@fastify/autoload";
import { fileURLToPath } from "node:url";
import { join } from "path";
import accessTokenRouteLogging from "@/plugins/auth/hooks/auth.hook";
import { buildAuthService } from "@/plugins/auth/service";
import type { AuthService } from "@/plugins/auth/service/auth.service";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export type ServiceFactories = {
  auth: (logger: FastifyBaseLogger) => AuthService
}

type CreateAppOptions = FastifyServerOptions & {
  services?: Partial<ServiceFactories>
}

/**
 * Creates and configures the Fastify application instance.
 *
 * Registers shared middleware and autoloads feature plugins from the plugins directory.
 *
 * @returns A configured Fastify application ready to listen or be injected in tests.
 */
export const createApp = async (options: CreateAppOptions = {}) => {
  const { services: serviceOverrides = {}, ...fastifyOptions } = options
  const services: ServiceFactories = {
    auth: buildAuthService,
    ...serviceOverrides,
  }

  const app = fastify({
    bodyLimit: 2 * 1024 * 1024,
    logger: true,
    ...fastifyOptions,
  });

  app.register(cors, {
    origin: true,
    credentials: true,
  });

  app.register(fastifyCookie);
  app.register(accessTokenRouteLogging);
  app.decorate("services", services);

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
