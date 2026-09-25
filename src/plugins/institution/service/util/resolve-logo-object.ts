export type StoredLogoObject = {
  bucketName: string
  key: string
}

const decodePath = (pathname: string) =>
  pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment))

/**
 * Resolves a stored logo value to the bucket and object key needed to read it.
 *
 * Stored values are either an object key or the S3 location URL returned at upload time.
 * Path-style locations keep the bucket in the first path segment. Virtual-hosted locations
 * keep it in the hostname before `.s3`.
 *
 * @param logoAssetId - Stored logo identifier or location URL.
 * @param assetsBucketName - Bucket used when the stored value is an object key.
 * @returns The object to read, or undefined when the value does not identify an object.
 */
export const resolveStoredLogoObject = (
  logoAssetId: string | undefined,
  assetsBucketName: string,
): StoredLogoObject | undefined => {
  const value = logoAssetId?.trim()
  if (!value) return undefined

  if (!value.startsWith('http://') && !value.startsWith('https://')) {
    return { bucketName: assetsBucketName, key: value }
  }

  const url = new URL(value)
  const segments = decodePath(url.pathname)
  const virtualHostBucket = url.hostname.match(/^(?<bucket>.+)\.s3[.-]/)?.groups?.bucket

  if (virtualHostBucket && segments.length > 0) {
    return { bucketName: virtualHostBucket, key: segments.join('/') }
  }

  const [bucketName, ...keyParts] = segments
  if (!bucketName || keyParts.length === 0) return undefined

  return { bucketName, key: keyParts.join('/') }
}
