import { ListObjectsV2Command, S3Client, S3ServiceException } from '@aws-sdk/client-s3'
import { Upload } from '@aws-sdk/lib-storage'
import Fastify from 'fastify'
import { Readable } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createS3Service } from './s3.service'

vi.mock('@aws-sdk/lib-storage', () => ({
  Upload: vi.fn(),
}))

const UploadMock = vi.mocked(Upload)

const createSubject = () => {
  const logger = Fastify({ logger: false }).log
  const error = vi.spyOn(logger, 'error')
  const s3Client = new S3Client({
    credentials: {
      accessKeyId: 'test-access-key',
      secretAccessKey: 'test-secret-key',
    },
    region: 'ap-southeast-2',
  })
  const body = Readable.from('document contents')
  const done = vi.fn<Upload['done']>()
  UploadMock.prototype.done = done

  return {
    body,
    done,
    error,
    service: createS3Service(s3Client, logger),
    s3Client,
  }
}

const createS3Error = (name: string) =>
  new S3ServiceException({
    $fault: 'client',
    $metadata: {},
    name,
  })

describe('createS3Service', () => {
  beforeEach(() => {
    UploadMock.mockReset()
  })

  describe('FUNCTION - uploadObject', () => {
    it('streams and uploads the document to the requested bucket and key', async () => {
      const { body, done, s3Client, service } = createSubject()
      const response = {
        $metadata: {},
        Bucket: 'knowledge-base',
        Key: 'documents/document.pdf',
        Location: 'https://knowledge-base.s3.example.com/documents/document.pdf',
        VersionId: 'version-123',
      }
      done.mockResolvedValue(response)

      await expect(
        service.uploadObject({
          bucketName: 'knowledge-base',
          key: 'documents/document.pdf',
          body,
          contentType: 'application/pdf',
        }),
      ).resolves.toBe(response)

      expect(UploadMock).toHaveBeenCalledWith({
        client: s3Client,
        params: {
          Bucket: 'knowledge-base',
          Key: 'documents/document.pdf',
          Body: body,
          ContentType: 'application/pdf',
        },
        partSize: 10 * 1024 * 1024,
        queueSize: 4,
        leavePartsOnError: false,
      })
      expect(done).toHaveBeenCalledOnce()
    })

    it('logs and rethrows an oversized-object error from S3', async () => {
      const s3Error = createS3Error('EntityTooLarge')
      const { body, done, error, service } = createSubject()
      done.mockRejectedValue(s3Error)

      await expect(
        service.uploadObject({
          bucketName: 'knowledge-base',
          key: 'documents/document.pdf',
          body,
          contentType: 'application/pdf',
        }),
      ).rejects.toBe(s3Error)

      expect(error).toHaveBeenCalledWith({
        message: 'Error from S3: The file was too large',
      })
    })

    it('logs and rethrows other service errors from S3', async () => {
      const s3Error = createS3Error('AccessDenied')
      const { body, done, error, service } = createSubject()
      done.mockRejectedValue(s3Error)

      await expect(
        service.uploadObject({
          bucketName: 'knowledge-base',
          key: 'documents/document.pdf',
          body,
          contentType: 'application/pdf',
        }),
      ).rejects.toBe(s3Error)

      expect(error).toHaveBeenCalledWith({
        message: 'Error uploading file',
      })
    })

    it('throws a bad gateway error when S3 is unavailable unexpectedly', async () => {
      const { body, done, error, service } = createSubject()
      done.mockRejectedValue(new Error('Connection refused'))

      await expect(
        service.uploadObject({
          bucketName: 'knowledge-base',
          key: 'documents/document.pdf',
          body,
          contentType: 'application/pdf',
        }),
      ).rejects.toMatchObject({
        message: 'S3 not available',
        statusCode: 502,
      })

      expect(error).not.toHaveBeenCalled()
    })
  })

  describe('FUNCTION - listObjects', () => {
    it('lists objects belonging to the requested user', async () => {
      const { s3Client, service } = createSubject()
      const response = {
        $metadata: {},
        Contents: [
          {
            Key: 'documents/user-123/projects/design.pdf',
            ETag: 'etag-123',
            LastModified: new Date('2026-08-03T01:02:03.000Z'),
            Size: 1024,
          },
          { Key: 'documents/user-123/empty.txt' },
          {},
        ],
      }
      const send = vi.spyOn(s3Client, 'send').mockResolvedValue(response as never)

      await expect(
        service.listObjects({
          bucketName: 'knowledge-base',
          userId: 'user-123',
        }),
      ).resolves.toEqual([
        {
          objectKey: 'documents/user-123/projects/design.pdf',
          eTag: 'etag-123',
          lastModified: new Date('2026-08-03T01:02:03.000Z'),
          size: 1024,
        },
        {
          objectKey: 'documents/user-123/empty.txt',
          size: 0,
        },
      ])

      expect(send).toHaveBeenCalledOnce()
      expect(send).toHaveBeenCalledWith(expect.any(ListObjectsV2Command))

      const command = send.mock.calls[0]?.[0]
      expect(command).toBeInstanceOf(ListObjectsV2Command)
      expect((command as ListObjectsV2Command).input).toEqual({
        Bucket: 'knowledge-base',
        Prefix: 'documents/user-123/',
        Delimiter: undefined,
      })
    })

    it('passes an explicit prefix and delimiter to S3', async () => {
      const { s3Client, service } = createSubject()
      const response = {
        $metadata: {},
        CommonPrefixes: [{ Prefix: 'documents/user-123/projects/' }],
      }
      const send = vi.spyOn(s3Client, 'send').mockResolvedValue(response as never)

      await expect(
        service.listObjects({
          bucketName: 'knowledge-base',
          prefix: 'documents/user-123/',
          delimiter: '/',
        }),
      ).resolves.toEqual([])

      const command = send.mock.calls[0]?.[0]
      expect(command).toBeInstanceOf(ListObjectsV2Command)
      expect((command as ListObjectsV2Command).input).toEqual({
        Bucket: 'knowledge-base',
        Prefix: 'documents/user-123/',
        Delimiter: '/',
      })
    })
  })

  describe('FUNCTION - presignGetObject', () => {
    it('returns a temporary GET URL for the requested object', async () => {
      const { service } = createSubject()

      const url = await service.presignGetObject({
        bucketName: 'craftyverse-assets',
        key: 'documents/user/logos/logo.png',
        expiresInSeconds: 900,
      })

      const parsed = new URL(url)
      expect(`${parsed.hostname}${decodeURIComponent(parsed.pathname)}`).toContain('craftyverse-assets')
      expect(decodeURIComponent(parsed.pathname)).toContain('documents/user/logos/logo.png')
      expect(parsed.searchParams.get('X-Amz-Expires')).toBe('900')
      expect(parsed.searchParams.get('X-Amz-Signature')).toEqual(expect.any(String))
    })
  })
})
