import createHttpError from 'http-errors'

/**
 * Validates a relative folder path used within a user's document namespace.
 *
 * @param folderPath - Slash-delimited folder path, or an empty value for the document root.
 * @returns The validated path, or an empty string when no path was supplied.
 * @throws BadRequest when the path contains empty, traversal, or backslash-delimited segments.
 */
export const validateFolderPath = (folderPath?: string): string => {
  if (!folderPath) {
    return ''
  }

  const segments = folderPath.split('/')

  const isInvalid = segments.some(
    (segment) => segment === '' || segment === '.' || segment === '..' || segment.includes('\\'),
  )

  if (isInvalid) {
    throw createHttpError.BadRequest('Invalid folder path')
  }

  return folderPath
}

/**
 * Validates a file name before it is included in an object-storage key.
 *
 * @param fileName - File name without directory components.
 * @returns The validated file name unchanged.
 * @throws BadRequest when the name is empty, traverses directories, contains separators, or has control characters.
 */
export const validateFileName = (fileName: string): string => {
  const hasAsciiControlCharacter = [...fileName].some((character) => {
    const characterCode = character.charCodeAt(0)

    return characterCode <= 0x1f || characterCode === 0x7f
  })

  const invalid =
    fileName.length === 0 ||
    fileName === '.' ||
    fileName === '..' ||
    fileName.includes('/') ||
    fileName.includes('\\') ||
    hasAsciiControlCharacter

  if (invalid) {
    throw createHttpError.BadRequest('Invalid file name')
  }

  return fileName
}
