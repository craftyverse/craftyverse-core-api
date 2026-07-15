import { type Static, Type } from '@sinclair/typebox'

export const ConfigSchema = Type.Object({
  general: Type.Object({
    port: Type.Integer({ minimum: 1, maximum: 65535 }),
  }),
  env: Type.Object({
    name: Type.Union([
      Type.Literal('local'),
      Type.Literal('test'),
      Type.Literal('staging'),
      Type.Literal('production'),
    ]),
  }),
  db: Type.Object({
    url: Type.String(),
  }),
  security: Type.Object({
    serviceToken: Type.String({ minLength: 1 }),
  }),
  users: Type.Object({
    auth0: Type.Object({
      domain: Type.String({ minLength: 1 }),
      clientId: Type.String({ minLength: 1 }),
      clientSecret: Type.String({ minLength: 1 }),
      audience: Type.String({ minLength: 1 }),
    }),
  }),
  services: Type.Object({
    email: Type.Object({
      host: Type.String(),
      port: Type.Number(),
      secure: Type.Boolean(),
      username: Type.String(),
      password: Type.String(),
      from: Type.String(),
      name: Type.String(),
    }),
  }),
})

export type ConfigType = Static<typeof ConfigSchema>
