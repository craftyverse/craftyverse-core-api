import type { MultipartFields } from '@fastify/multipart'

export const getMultipartTextField = (fields: MultipartFields, fieldName: string): string | undefined => {
  const field = fields[fieldName]

  if (!field || Array.isArray(field) || field.type !== 'field' || typeof field.value !== 'string') {
    return undefined
  }

  return field.value
}
