import { AppDataSource } from '@/db/data-source'
import type { CourseEntity } from '@/models/course.model'
import type { FacultyEntity } from '@/models/faculty.model'
import {
  courseRepository,
  courseSubjectRepository,
  facultyRepository,
  institutionRepository,
  locationRepository,
  resourceRepository,
  subjectRepository,
  userRepository,
} from '@/models/repositories'
import type { SubjectEntity } from '@/models/subject.model'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { queryFacultyListWithCounts } from './list-faculty.query'

// test/setup.ts initializes and migrates the guarded test database.
describe('queryFacultyListWithCounts', () => {
  let institutionId: string
  let otherInstitutionId: string
  let createdById: string
  let subjectSequence: number

  const truncateFixtures = async () => {
    await AppDataSource.query('TRUNCATE TABLE "faculty", "institution", "location", "users" RESTART IDENTITY CASCADE')
  }

  beforeEach(async () => {
    await truncateFixtures()
    subjectSequence = 0
    const location = await locationRepository.save(
      locationRepository.create({
        addressLine1: '1 Learning Lane',
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
      }),
    )
    const institutions = await institutionRepository.save(
      ['Crafty University', 'Other University'].map((name) =>
        institutionRepository.create({ name, type: 'university', status: 'active', locationId: location.id }),
      ),
    )
    institutionId = institutions[0]!.id
    otherInstitutionId = institutions[1]!.id
    const user = await userRepository.save(
      userRepository.create({
        email: 'faculty-query@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: 'platform-admin',
        status: 'verified',
      }),
    )
    createdById = user.id
  })

  afterEach(truncateFixtures)

  const faculty = (name: string, targetInstitutionId = institutionId) =>
    facultyRepository.save(
      facultyRepository.create({
        name,
        institutionId: targetInstitutionId,
        createdById,
        type: 'faculty',
        code: 'FAC',
        status: 'active',
        description: `${name} faculty`,
      }),
    )

  const course = (parent: FacultyEntity, name: string) =>
    courseRepository.save(
      courseRepository.create({
        name,
        facultyId: parent.id,
        institutionId: parent.institutionId,
        createdById,
        type: 'course',
        code: 'CRS',
        status: 'active',
      }),
    )

  const subject = async (parent: CourseEntity, name: string) => {
    const saved = await subjectRepository.save(
      subjectRepository.create({
        name,
        institutionId: parent.institutionId,
        createdById,
        type: 'subject',
        code: `SUB-${++subjectSequence}`,
        status: 'active',
      }),
    )

    await link(parent, saved)
    return saved
  }

  const link = (parent: CourseEntity, child: SubjectEntity) =>
    courseSubjectRepository.save(
      courseSubjectRepository.create({ courseId: parent.id, subjectId: child.id, institutionId: parent.institutionId }),
    )

  const resource = (parent: SubjectEntity) =>
    resourceRepository.save(
      resourceRepository.create({
        subjectId: parent.id,
        ownerUserId: createdById,
        title: 'Lecture notes',
        resourceType: 'document',
        status: 'active',
        processingStatus: 'pending',
      }),
    )

  const list = (page = 1, pageSize = 20, targetInstitutionId = institutionId) =>
    queryFacultyListWithCounts({ institutionId: targetInstitutionId, page, pageSize })

  it('returns an empty array and zero total when no faculties match', async () => {
    expect(await list()).toEqual({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } })
  })

  it('returns raw JSON faculties with relations and numeric zero counts', async () => {
    const saved = await faculty('Engineering')
    await facultyRepository.update(saved.id, { iconKey: 'building', colorKey: '#123456' })
    const result = await list()
    const persisted = await facultyRepository.findOneByOrFail({ id: saved.id })
    const row = result.data[0]!
    expect(row.institution).toMatchObject({ id: institutionId })
    expect(row.location).toMatchObject({ city: 'Sydney' })
    expect(row.createdBy).toMatchObject({ id: createdById })
    expect(new Date(row.createdAt).getTime()).toBe(persisted.createdAt.getTime())
    expect(new Date(row.updatedAt).getTime()).toBe(persisted.updatedAt.getTime())
    expect(result).toMatchObject({
      data: [
        {
          id: saved.id,
          institutionId,
          createdById,
          type: 'faculty',
          iconKey: 'building',
          colorKey: '#123456',
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
          deletedAt: null,
          name: 'Engineering',
          code: 'FAC',
          description: 'Engineering faculty',
          status: 'active',
          subjectCount: 0,
          resourceCount: 0,
        },
      ],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    })
  })

  it('returns null for absent optional faculty fields', async () => {
    const saved = await faculty('Engineering')
    await AppDataSource.query('UPDATE faculty SET description = NULL WHERE id = $1', [saved.id])
    expect((await list()).data[0]).toMatchObject({ description: null, iconKey: null, colorKey: null, deletedAt: null })
  })

  it.each([
    [1, ['Alpha', 'Bravo']],
    [2, ['Charlie', 'Delta']],
    [3, ['Echo']],
    [4, []],
  ])('sorts and paginates page %i while retaining the full total', async (page, names) => {
    for (const name of ['Echo', 'Charlie', 'Alpha', 'Delta', 'Bravo']) await faculty(name)
    const result = await list(page, 2)
    expect(result.data.map(({ name }) => name)).toEqual(names)
    expect(result.pagination).toEqual({ page, pageSize: 2, total: 5, totalPages: 3 })
  })

  it('restricts rows and totals to the institution and excludes soft-deleted faculties', async () => {
    const kept = await faculty('Engineering')
    const deleted = await faculty('Arts')
    await facultyRepository.softDelete(deleted.id)
    const other = await faculty('Science', otherInstitutionId)

    const result = await list()
    expect(result.data.map(({ id }) => id)).toEqual([kept.id])
    expect(result.pagination.total).toBe(1)
    expect((await list(1, 20, otherInstitutionId)).data.map(({ id }) => id)).toEqual([other.id])
    expect(await list(1, 20, '00000000-0000-0000-0000-000000000000')).toEqual({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    })
  })

  it('counts subjects and resources across courses without multiplying subjects or mixing faculties', async () => {
    const engineering = await faculty('Engineering')
    const computing = await course(engineering, 'Computing')
    const mechanics = await course(engineering, 'Mechanics')
    const algorithms = await subject(computing, 'Algorithms')
    await subject(computing, 'Databases')
    const physics = await subject(mechanics, 'Physics')
    await resource(algorithms)
    await resource(algorithms)
    await resource(physics)

    const arts = await faculty('Arts')
    await resource(await subject(await course(arts, 'History'), 'Ancient History'))
    const other = await faculty('Engineering', otherInstitutionId)
    await resource(await subject(await course(other, 'Other course'), 'Other subject'))

    const result = await list()
    expect(result.data).toEqual([
      expect.objectContaining({ id: arts.id, subjectCount: 1, resourceCount: 1 }),
      expect.objectContaining({ id: engineering.id, subjectCount: 3, resourceCount: 3 }),
    ])
    expect(result.pagination.total).toBe(2)
  })

  it('excludes deleted resources, deleted subjects and their resources, and deleted courses and their descendants', async () => {
    const parent = await faculty('Engineering')
    const activeCourse = await course(parent, 'Computing')
    const activeSubject = await subject(activeCourse, 'Algorithms')
    await resource(activeSubject)
    const deletedResource = await resource(activeSubject)
    await resourceRepository.softDelete(deletedResource.id)

    const deletedSubject = await subject(activeCourse, 'Databases')
    await resource(deletedSubject)
    await subjectRepository.softDelete(deletedSubject.id)

    const deletedCourse = await course(parent, 'Mechanics')
    await resource(await subject(deletedCourse, 'Physics'))
    await courseRepository.softDelete(deletedCourse.id)

    expect((await list()).data).toEqual([expect.objectContaining({ id: parent.id, subjectCount: 1, resourceCount: 1 })])
  })
  it('counts shared subjects and resources once per faculty across active courses', async () => {
    const engineering = await faculty('Engineering')
    const computing = await course(engineering, 'Computing')
    const mechanics = await course(engineering, 'Mechanics')
    const statistics = await subject(computing, 'Statistics')
    await link(mechanics, statistics)
    await resource(statistics)
    await resource(statistics)
    const business = await faculty('Business')
    await link(await course(business, 'Commerce'), statistics)

    expect((await list()).data).toEqual([
      expect.objectContaining({ id: business.id, subjectCount: 1, resourceCount: 2 }),
      expect.objectContaining({ id: engineering.id, subjectCount: 1, resourceCount: 2 }),
    ])
    const loaded = await subjectRepository.findOneOrFail({
      where: { id: statistics.id },
      relations: { courseSubjects: { course: true } },
    })
    expect(loaded.courseSubjects.map(({ course }) => course.name).sort()).toEqual([
      'Commerce',
      'Computing',
      'Mechanics',
    ])
    const loadedCourse = await courseRepository.findOneOrFail({
      where: { id: computing.id },
      relations: { courseSubjects: { subject: true } },
    })
    expect(loadedCourse.courseSubjects[0]!.subject.id).toBe(statistics.id)

    await courseRepository.softDelete(computing.id)
    expect((await list()).data.find(({ id }) => id === engineering.id)).toMatchObject({
      subjectCount: 1,
      resourceCount: 2,
    })
    await courseRepository.softDelete(mechanics.id)
    expect((await list()).data.find(({ id }) => id === engineering.id)).toMatchObject({
      subjectCount: 0,
      resourceCount: 0,
    })
  })

  it('keeps faculty pagination independent of shared subjects and resource counts', async () => {
    const arts = await faculty('Arts')
    const engineering = await faculty('Engineering')
    const computing = await course(engineering, 'Computing')
    const statistics = await subject(computing, 'Statistics')
    await link(await course(engineering, 'Mechanics'), statistics)
    await link(await course(arts, 'Design'), statistics)
    await resource(statistics)
    await resource(statistics)

    for (const [index, parent] of [arts, engineering].entries()) {
      const result = await list(index + 1, 1)
      expect(result.data).toEqual([expect.objectContaining({ id: parent.id, subjectCount: 1, resourceCount: 2 })])
      expect(result.pagination).toEqual({ page: index + 1, pageSize: 1, total: 2, totalPages: 2 })
    }
    expect(await list(3, 1)).toEqual({
      data: [],
      pagination: { page: 3, pageSize: 1, total: 2, totalPages: 2 },
    })
  })

  it('removes counts only from the faculty whose course membership is removed', async () => {
    const engineering = await faculty('Engineering')
    const business = await faculty('Business')
    const computing = await course(engineering, 'Computing')
    const commerce = await course(business, 'Commerce')
    const statistics = await subject(computing, 'Statistics')
    await link(commerce, statistics)
    await resource(statistics)

    await courseSubjectRepository.delete({ courseId: computing.id, subjectId: statistics.id })

    expect((await list()).data).toEqual([
      expect.objectContaining({ id: business.id, subjectCount: 1, resourceCount: 1 }),
      expect.objectContaining({ id: engineering.id, subjectCount: 0, resourceCount: 0 }),
    ])
    await expect(subjectRepository.count()).resolves.toBe(1)
    await expect(resourceRepository.count()).resolves.toBe(1)
  })

  it('allows duplicate subject names and excludes subjects without course memberships', async () => {
    const parent = await faculty('Engineering')
    const computing = await course(parent, 'Computing')
    await subject(computing, 'Statistics')
    await subject(computing, 'Statistics')
    const unassigned = await subject(computing, 'Unassigned')
    await resource(unassigned)
    await courseSubjectRepository.delete({ courseId: computing.id, subjectId: unassigned.id })
    expect((await list()).data).toEqual([expect.objectContaining({ id: parent.id, subjectCount: 2, resourceCount: 0 })])
  })

  it('rejects duplicate memberships and memberships across institutions', async () => {
    const computing = await course(await faculty('Engineering'), 'Computing')
    const statistics = await subject(computing, 'Statistics')
    await expect(
      courseSubjectRepository.insert({
        courseId: computing.id,
        subjectId: statistics.id,
        institutionId,
      }),
    ).rejects.toMatchObject({ driverError: { code: '23505' } })
    const otherCourse = await course(await faculty('Other', otherInstitutionId), 'Other course')
    for (const targetInstitutionId of [institutionId, otherInstitutionId]) {
      await expect(
        courseSubjectRepository.insert({
          courseId: otherCourse.id,
          subjectId: statistics.id,
          institutionId: targetInstitutionId,
        }),
      ).rejects.toMatchObject({ driverError: { code: '23503' } })
    }
  })
})
