# craftyverse-core-api

This is the backbone APIs that power all of the systems in Craftyverse ecosystem

## Environment

Environment variables are loaded from `.env.<NODE_CONFIG_ENV>` first, then `.env`.
Real shell environment variables take precedence over values from dotenv files.

For local development, `pnpm run dev:local` sets `NODE_CONFIG_ENV=local`, so the app
loads `.env.local`.

Example files:

- `.env.local` for local development
- `.env.staging` when `NODE_CONFIG_ENV=staging`
- `.env.production` when `NODE_CONFIG_ENV=production`
