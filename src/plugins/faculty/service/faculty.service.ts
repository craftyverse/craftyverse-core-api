import { transformFaculty, transformFacultyListItem } from '@/dto/faculty-response'
import { throwPostgresHttpError } from '@/errors/postgres-error'
import { facultyRepository } from '@/models/repositories'
import { queryFacultyListWithCounts } from '@/plugins/faculty/queries/list-faculty-query/list-faculty.query'
import { FACULTY_CONSTRAINT_MAP } from '@/plugins/faculty/service/faculty-database.error'
import { CommonTypes, CoreTypes } from '@craftyverse/types'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'

export interface FacultyServiceType {
  createFaculty: (params: CoreTypes.faculty.CreateFacultyRequest) => Promise<CommonTypes.Faculty>
  listFaculties: (args: {
    query: CoreTypes.faculty.ListFacultyQueryString
    param: CoreTypes.faculty.ListFacultyParam
  }) => Promise<CoreTypes.faculty.ListFacultyReply>
  updateFaculty: (request: CoreTypes.faculty.UpdateFacultyRequest) => Promise<CoreTypes.faculty.UpdateFacultyReply>
  retrieveFaculty: (id: string) => Promise<CommonTypes.Faculty>
}

export const createFacultyService = (logger: FastifyBaseLogger): FacultyServiceType => {
  const createFaculty: FacultyServiceType['createFaculty'] = async (
    request: CoreTypes.faculty.CreateFacultyRequest,
  ): Promise<CommonTypes.Faculty> => {
    if (!request) {
      const message = 'Recieved incorrect request'
      logger.error({ message })
      throw createHttpError.BadRequest(message)
    }

    try {
      const faculty = facultyRepository.create(request)
      const response = await facultyRepository.save(faculty)
      const savedFaculty = await facultyRepository.findOneOrFail({
        where: { id: response.id },
        relations: { institution: { location: true }, createdBy: true },
      })
      return transformFaculty(savedFaculty)
    } catch (error) {
      return throwPostgresHttpError(error, logger, FACULTY_CONSTRAINT_MAP)
    }
  }

  const listFaculties: FacultyServiceType['listFaculties'] = async (args: {
    query: CoreTypes.faculty.ListFacultyQueryString
    param: CoreTypes.faculty.ListFacultyParam
  }) => {
    const { query, param } = args

    const { institutionId } = param
    const page = query.page ?? 1
    const pageSize = query.pageSize ?? 20

    try {
      const result = await queryFacultyListWithCounts({ institutionId, page, pageSize })
      return {
        data: result.data.map(transformFacultyListItem),
        pagination: result.pagination,
      }
    } catch (error) {
      return throwPostgresHttpError(error, logger, FACULTY_CONSTRAINT_MAP)
    }
  }

  const updateFaculty: FacultyServiceType['updateFaculty'] = async ({ facultyId, fields }) => {
    try {
      const response = await facultyRepository.update(facultyId, fields)

      if (response.affected === 0) {
        throw createHttpError.NotFound('Faculty not found')
      }

      const faculty = await facultyRepository.findOneOrFail({
        where: { id: facultyId },
        relations: { institution: { location: true }, createdBy: true },
      })
      return transformFaculty(faculty)
    } catch (error) {
      return throwPostgresHttpError(error, logger, FACULTY_CONSTRAINT_MAP)
    }
  }

  const retrieveFaculty: FacultyServiceType['retrieveFaculty'] = async (id) => {
    if (!id) {
      const message = 'no valid faculty id provided'
      logger.error(message)
      throw createHttpError.BadRequest(message)
    }
    try {
      const response = await facultyRepository.findOneOrFail({
        where: { id },
        relations: { institution: { location: true }, createdBy: true },
      })

      return transformFaculty(response)
    } catch (error) {
      return throwPostgresHttpError(error, logger, FACULTY_CONSTRAINT_MAP)
    }
  }

  return {
    createFaculty,
    listFaculties,
    updateFaculty,
    retrieveFaculty,
  }
}
