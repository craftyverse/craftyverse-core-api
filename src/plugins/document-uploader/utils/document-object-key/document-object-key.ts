import createHttpError from 'http-errors'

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
