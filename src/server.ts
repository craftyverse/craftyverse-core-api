import { createApp } from "@/app";
import { env } from "@/config/env";

const startServer = async () => {
  const app = await createApp();

  try {
    await app.listen({ port: env.port, host: "::" });
    app.log.info(`Server listening on port ${env.port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

startServer();
