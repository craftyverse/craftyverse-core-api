import { config } from '@/config/env'
import { ManagementClient } from 'auth0'

const auth0Client = new ManagementClient({
  domain: config.users.auth0.domain,
  clientId: config.users.auth0.clientId,
  clientSecret: config.users.auth0.clientSecret,
})
