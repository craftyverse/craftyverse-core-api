import { transformFaculty } from '@/dto/faculty-response'
import { throwPostgresHttpError } from '@/errors/postgres-error'
import { facultyRepository } from '@/models/repositories'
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

    if (!param || !param.institutionId || !query) {
      const message = 'Missing institution Id and query parameters'
      logger.error({ message })
      throw createHttpError.BadRequest(message)
    }

    const { institutionId } = param
    const page = query.page ?? 1
    const pageSize = query.pageSize ?? 20

    try {
      const [faculties, total] = await facultyRepository.findAndCount({
        where: {
          institutionId,
        },
        relations: {
          institution: { location: true },
          createdBy: true,
        },
        order: {
          name: 'ASC',
          id: 'ASC',
        },
        take: pageSize,
        skip: (page - 1) * pageSize,
      })

      return {
        data: faculties.map((faculty) => transformFaculty(faculty)),
        pagination: {
          total,
          pageSize: pageSize,
          page: page,
          totalPages: Math.ceil(total / pageSize),
        },
      }
    } catch (error) {
      return throwPostgresHttpError(error, logger, FACULTY_CONSTRAINT_MAP)
    }
  }

  return {
    createFaculty,
    listFaculties,
  }
}
