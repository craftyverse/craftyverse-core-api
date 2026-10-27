import { buildS3Service, type S3ServiceType } from '@/infrastructure/s3'
import { buildSqsService, type SqsServiceType } from '@/infrastructure/sqs'
import { buildAuthService, type AuthServiceType } from '@/plugins/auth/service'
import { buildDocumentUploaderService, type DocumentUploaderServiceType } from '@/plugins/document-uploader/service'
import { buildEmailService, type EmailServiceType } from '@/plugins/email/service'
import { buildFacultyService } from '@/plugins/faculty/service'
import type { FacultyServiceType } from '@/plugins/faculty/service/faculty.service'
import { buildInstitutionService, type InstitutionServiceType } from '@/plugins/institution/service'
import { buildLocationService, type LocationServiceType } from '@/plugins/location/service'
import { buildSubjectService } from '@/plugins/subject/service'
import type { SubjectServiceType } from '@/plugins/subject/service/subject.service'
import { buildUserService, type UserServiceType } from '@/plugins/user/service'
import type { FastifyBaseLogger, FastifyInstance, FastifyRequest } from 'fastify'

export type ServiceFactories = {
  auth: (logger: FastifyBaseLogger) => AuthServiceType
  user: (logger: FastifyBaseLogger) => UserServiceType
  email: (logger: FastifyBaseLogger) => EmailServiceType
  s3: (logger: FastifyBaseLogger) => S3ServiceType
  sqs: (logger: FastifyBaseLogger) => SqsServiceType
  document: (logger: FastifyBaseLogger) => DocumentUploaderServiceType
  location: (logger: FastifyBaseLogger) => LocationServiceType
  institution: (logger: FastifyBaseLogger) => InstitutionServiceType
  faculty: (logger: FastifyBaseLogger) => FacultyServiceType
  subject: (logger: FastifyBaseLogger) => SubjectServiceType
}

export type ServiceOverrides = Partial<ServiceFactories>

export type RequestServices = {
  auth: AuthServiceType
  user: UserServiceType
  email: EmailServiceType
  s3: S3ServiceType
  sqs: SqsServiceType
  document: DocumentUploaderServiceType
  location: LocationServiceType
  institution: InstitutionServiceType
  faculty: FacultyServiceType
  subject: SubjectServiceType
}

const buildServiceFactories = (overrides: ServiceOverrides = {}): ServiceFactories => ({
  auth: buildAuthService,
  user: buildUserService,
  email: buildEmailService,
  s3: buildS3Service,
  sqs: buildSqsService,
  document: buildDocumentUploaderService,
  location: buildLocationService,
  institution: buildInstitutionService,
  faculty: buildFacultyService,
  subject: buildSubjectService,
  ...overrides,
})

export const decorateServices = (app: FastifyInstance, overrides?: ServiceOverrides) => {
  app.decorate('services', buildServiceFactories(overrides))
}

export const getRequestServices = (request: FastifyRequest): RequestServices => ({
  auth: request.server.services.auth(request.log),
  user: request.server.services.user(request.log),
  email: request.server.services.email(request.log),
  s3: request.server.services.s3(request.log),
  sqs: request.server.services.sqs(request.log),
  document: request.server.services.document(request.log),
  location: request.server.services.location(request.log),
  institution: request.server.services.institution(request.log),
  faculty: request.server.services.faculty(request.log),
  subject: request.server.services.subject(request.log),
})
