import { Transform, type Readable } from 'node:stream'

/**
 * Forwards an upload stream while recording how many bytes pass through it.
 *
 * The size is read after the returned stream has been fully consumed.
 *
 * @param body - Document stream to upload.
 * @returns The stream to store and the number of bytes uploaded so far.
 */
export const measureUploadBody = (body: Readable) => {
  let bytesRead = 0
  const measuredBody = new Transform({
    transform(chunk: Buffer | string, _encoding, callback) {
      bytesRead += Buffer.byteLength(chunk)
      callback(null, chunk)
    },
  })

  body.pipe(measuredBody)

  return {
    body: measuredBody,
    fileSize: () => bytesRead.toString(),
  }
}
