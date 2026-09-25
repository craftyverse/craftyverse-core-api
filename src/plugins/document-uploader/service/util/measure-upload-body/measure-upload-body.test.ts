import { Readable } from 'node:stream'
import { describe, expect, it } from 'vitest'

import { measureUploadBody } from './measure-upload-body'

const readStream = async (body: Readable) => {
  const chunks: Buffer[] = []

  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }

  return Buffer.concat(chunks)
}

describe('measureUploadBody', () => {
  it('forwards the upload bytes and reports their size after the stream is consumed', async () => {
    const contents = 'document contents'
    const measuredBody = measureUploadBody(Readable.from(contents))

    await expect(readStream(measuredBody.body)).resolves.toEqual(Buffer.from(contents))
    expect(measuredBody.fileSize()).toBe(Buffer.byteLength(contents).toString())
  })

  it('reports a size of zero when the upload stream is empty', async () => {
    const measuredBody = measureUploadBody(Readable.from([]))

    await expect(readStream(measuredBody.body)).resolves.toEqual(Buffer.alloc(0))
    expect(measuredBody.fileSize()).toBe('0')
  })
})
