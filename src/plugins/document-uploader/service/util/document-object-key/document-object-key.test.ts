import { describe, expect, it } from 'vitest'

import { validateFileName, validateFolderPath } from './document-object-key'

describe('validateFolderPath', () => {
  it.each([
    { folderPath: undefined, description: 'an omitted path' },
    { folderPath: '', description: 'an empty path' },
  ])('returns an empty path for $description', ({ folderPath }) => {
    expect(validateFolderPath(folderPath)).toBe('')
  })

  it.each(['documents', 'users/user-123/documents', '.hidden/archive..2026'])(
    'returns the valid folder path unchanged: %s',
    (folderPath) => {
      expect(validateFolderPath(folderPath)).toBe(folderPath)
    },
  )

  it.each([
    { folderPath: '/documents', reason: 'a leading empty segment' },
    { folderPath: 'documents/', reason: 'a trailing empty segment' },
    { folderPath: 'documents//archive', reason: 'an empty segment between separators' },
    { folderPath: 'documents/./archive', reason: 'a current-directory segment' },
    { folderPath: 'documents/../archive', reason: 'a parent-directory segment' },
    { folderPath: String.raw`documents\archive`, reason: 'a backslash separator' },
    { folderPath: String.raw`documents/archive\2026`, reason: 'a backslash within a segment' },
  ])('throws a bad request error for $reason', ({ folderPath }) => {
    expect(() => validateFolderPath(folderPath)).toThrow(
      expect.objectContaining({
        message: 'Invalid folder path',
        statusCode: 400,
      }),
    )
  })
})

describe('validateFileName', () => {
  it.each(['document.pdf', 'draft..2026.txt', '.gitignore', 'project notes.md', '設計図.png'])(
    'returns the valid file name unchanged: %s',
    (fileName) => {
      expect(validateFileName(fileName)).toBe(fileName)
    },
  )

  it.each([
    { fileName: '', reason: 'an empty file name' },
    { fileName: '.', reason: 'a current-directory file name' },
    { fileName: '..', reason: 'a parent-directory file name' },
    { fileName: 'documents/report.pdf', reason: 'a forward slash' },
    { fileName: String.raw`documents\report.pdf`, reason: 'a backslash' },
    { fileName: 'report\u0000.pdf', reason: 'a null character' },
    { fileName: 'report\t.pdf', reason: 'an ASCII control character' },
    { fileName: 'report\u007F.pdf', reason: 'a delete control character' },
  ])('throws a bad request error for $reason', ({ fileName }) => {
    expect(() => validateFileName(fileName)).toThrow(
      expect.objectContaining({
        message: 'Invalid file name',
        statusCode: 400,
      }),
    )
  })
})
