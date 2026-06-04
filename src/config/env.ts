import { existsSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const configEnv = process.env.NODE_CONFIG_ENV ?? process.env.NODE_ENV ?? "local";

const loadEnvFile = (fileName: string) => {
  const envPath = path.resolve(process.cwd(), fileName);

  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, quiet: true });
  }
};

loadEnvFile(`.env.${configEnv}`);
loadEnvFile(".env");

const parsePort = (value: string | undefined) => {
  const port = Number(value ?? 3000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${value}`);
  }

  return port;
};

export const env = {
  nodeConfigEnv: configEnv,
  port: parsePort(process.env.PORT),
};
