# craftyverse-core-api

This is the backbone APIs that power all of the systems in Craftyverse ecosystem

## Docker development

With the infrastructure stack already running and `craftyverse-infrastructure`
checked out beside this repository, rebuild the core API image and recreate its
container from this repository:

```sh
pnpm docker:rebuild
```

Use this after changing dependencies, the Dockerfile, or configuration copied into
the image. Changes inside `src/` reload automatically. The command only recreates
`core-api`; its dependencies must already be running.

## Environment

Environment variables are loaded from `.env.<NODE_CONFIG_ENV>` first, then `.env`.
Real shell environment variables take precedence over values from dotenv files.

For local development, `pnpm run dev:local` sets `NODE_CONFIG_ENV=local`, so the app
loads `.env.local`.

Example files:

- `.env.local` for local development
- `.env.staging` when `NODE_CONFIG_ENV=staging`
- `.env.production` when `NODE_CONFIG_ENV=production`
