import { describe, expect, it } from 'vitest'

import { transformListedDocument } from './listed-document'

describe('transformListedDocument', () => {
  it('transforms S3 object metadata into a listed document', () => {
    expect(
      transformListedDocument([
        {
          objectKey: 'documents/user-123/projects/2026/Design.PDF',
          size: 1024,
          lastModified: new Date('2026-08-03T01:02:03.000Z'),
          eTag: 'etag-123',
        },
      ]),
    ).toEqual([
      {
        objectKey: 'documents/user-123/projects/2026/Design.PDF',
        fileName: 'Design.PDF',
        fileType: 'pdf',
        size: 1024,
        lastModified: '2026-08-03T01:02:03.000Z',
        eTag: 'etag-123',
      },
    ])
  })

  it('omits optional metadata that S3 did not return', () => {
    expect(
      transformListedDocument([
        {
          objectKey: 'documents/user-123/notes',
          size: 0,
        },
      ]),
    ).toEqual([
      {
        objectKey: 'documents/user-123/notes',
        fileName: 'notes',
        fileType: '',
        size: 0,
      },
    ])
  })

  it('uses the final extension for a file with multiple extensions', () => {
    expect(
      transformListedDocument([
        {
          objectKey: 'documents/user-123/archives/project.tar.GZ',
          size: 2048,
        },
      ]),
    ).toMatchObject([
      {
        fileName: 'project.tar.GZ',
        fileType: 'gz',
      },
    ])
  })

  it('returns an empty list when there are no S3 objects', () => {
    expect(transformListedDocument([])).toEqual([])
  })
})
