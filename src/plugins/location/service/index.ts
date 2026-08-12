import { createLocationService } from '@/plugins/location/service/location.service'
import type { FastifyBaseLogger } from 'fastify'

export type { LocationServiceType } from '@/plugins/location/service/location.service'
export const buildLocationService = (logger: FastifyBaseLogger) => createLocationService(logger)
