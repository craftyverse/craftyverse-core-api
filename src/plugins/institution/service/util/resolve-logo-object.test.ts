import { describe, expect, it } from 'vitest'

import { resolveStoredLogoObject } from './resolve-logo-object'

const assetsBucketName = 'craftyverse-assets'

describe('resolveStoredLogoObject', () => {
  it.each([undefined, '', '   '])('returns undefined when the stored logo is %j', (logoAssetId) => {
    expect(resolveStoredLogoObject(logoAssetId, assetsBucketName)).toBeUndefined()
  })

  it('treats a bare value as an object key in the assets bucket', () => {
    expect(resolveStoredLogoObject('documents/user/logos/logo.png', assetsBucketName)).toEqual({
      bucketName: assetsBucketName,
      key: 'documents/user/logos/logo.png',
    })
  })

  it('reads the bucket and key from a path-style location URL', () => {
    expect(
      resolveStoredLogoObject(
        'http://localhost:4566/craftyverse-assets/documents/user%40example.com/logos/logo.png',
        assetsBucketName,
      ),
    ).toEqual({
      bucketName: 'craftyverse-assets',
      key: 'documents/user@example.com/logos/logo.png',
    })
  })

  it('reads the bucket from a virtual-hosted location URL', () => {
    expect(
      resolveStoredLogoObject(
        'https://craftyverse-assets.s3.ap-southeast-2.amazonaws.com/documents/user/logos/logo.png',
        assetsBucketName,
      ),
    ).toEqual({
      bucketName: 'craftyverse-assets',
      key: 'documents/user/logos/logo.png',
    })
  })

  it('returns undefined when a location URL has no object key', () => {
    expect(resolveStoredLogoObject('http://localhost:4566/craftyverse-assets', assetsBucketName)).toBeUndefined()
  })
})
