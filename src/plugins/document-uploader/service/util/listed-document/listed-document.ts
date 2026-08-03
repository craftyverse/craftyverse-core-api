import type { S3ListedObject } from '@/infrastructure/s3'
import type { CoreTypes } from '@craftyverse/types'
import { basename, extname } from 'node:path'

/**
 * Transforms object-storage metadata into documents returned by the listing endpoint.
 *
 * File names are taken from the final object-key segment, and file types are
 * represented by a lowercase final extension without the leading dot.
 *
 * @param objects - Normalized object metadata returned by the S3 service.
 * @returns Listed documents formatted for the API response schema.
 */
export const transformListedDocument = (objects: S3ListedObject[]): CoreTypes.documentUploader.ListedDocument[] =>
  objects.map((object) => {
    const fileName = basename(object.objectKey)

    return {
      objectKey: object.objectKey,
      fileName,
      fileType: extname(fileName).slice(1).toLowerCase(),
      size: object.size,
      ...(object.lastModified && { lastModified: object.lastModified.toISOString() }),
      ...(object.eTag && { eTag: object.eTag }),
    }
  })
