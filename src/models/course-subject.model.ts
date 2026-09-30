import { CourseEntity } from '@/models/course.model'
import { SubjectEntity } from '@/models/subject.model'
import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm'

@Entity({ name: 'course_subject' })
@Index('IDX_course_subject_subject_institution', ['subjectId', 'institutionId'])
export class CourseSubjectEntity {
  @PrimaryColumn({ name: 'course_id', type: 'uuid', primaryKeyConstraintName: 'PK_course_subject' })
  courseId!: string

  @PrimaryColumn({ name: 'subject_id', type: 'uuid', primaryKeyConstraintName: 'PK_course_subject' })
  subjectId!: string

  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => CourseEntity, (course) => course.courseSubjects, { nullable: false })
  @JoinColumn([
    { name: 'course_id', referencedColumnName: 'id', foreignKeyConstraintName: 'FK_course_subject_course_institution' },
    { name: 'institution_id', referencedColumnName: 'institutionId' },
  ])
  course!: CourseEntity

  @ManyToOne(() => SubjectEntity, (subject) => subject.courseSubjects, { nullable: false })
  @JoinColumn([
    {
      name: 'subject_id',
      referencedColumnName: 'id',
      foreignKeyConstraintName: 'FK_course_subject_subject_institution',
    },
    { name: 'institution_id', referencedColumnName: 'institutionId' },
  ])
  subject!: SubjectEntity
}
