import { SendMessageCommand, type SendMessageCommandOutput, SQSClient } from '@aws-sdk/client-sqs'
import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import { createSqsService } from './sqs.service'

const createSubject = () => {
  const sqsClient = new SQSClient({
    credentials: {
      accessKeyId: 'test-access-key',
      secretAccessKey: 'test-secret-key',
    },
    region: 'ap-southeast-2',
  })
  const send = vi.fn<(command: SendMessageCommand) => Promise<SendMessageCommandOutput>>()
  Object.defineProperty(sqsClient, 'send', {
    configurable: true,
    value: send,
  })
  const logger = Fastify({ logger: false }).log
  const error = vi.spyOn(logger, 'error')

  return {
    error,
    send,
    service: createSqsService(sqsClient, logger),
  }
}

describe('createSqsService', () => {
  describe('FUNCTION - sendSqsMessage', () => {
    it('sends a message with the required parameters and returns the SQS response', async () => {
      const { error, send, service } = createSubject()
      const response: SendMessageCommandOutput = {
        $metadata: {},
        MessageId: 'message-123',
        MD5OfMessageBody: 'body-checksum',
      }
      send.mockResolvedValue(response)

      await expect(
        service.sendSqsMessage({
          queueUrl: 'https://sqs.ap-southeast-2.amazonaws.com/123456789012/documents',
          messageBody: '{"documentId":"document-123"}',
        }),
      ).resolves.toBe(response)

      expect(send).toHaveBeenCalledOnce()
      expect(send.mock.calls[0]?.[0]).toBeInstanceOf(SendMessageCommand)
      expect(send.mock.calls[0]?.[0]).toMatchObject({
        input: {
          QueueUrl: 'https://sqs.ap-southeast-2.amazonaws.com/123456789012/documents',
          MessageBody: '{"documentId":"document-123"}',
        },
      })
      expect(send.mock.calls[0]?.[0].input).not.toHaveProperty('MessageAttributes')
      expect(send.mock.calls[0]?.[0].input).not.toHaveProperty('DelaySeconds')
      expect(error).not.toHaveBeenCalled()
    })

    it('includes message attributes and a delay when supplied', async () => {
      const { send, service } = createSubject()
      send.mockResolvedValue({
        $metadata: {},
        MessageId: 'message-123',
      } satisfies SendMessageCommandOutput)

      await service.sendSqsMessage({
        queueUrl: 'https://sqs.ap-southeast-2.amazonaws.com/123456789012/documents',
        messageBody: '{"documentId":"document-123"}',
        messageAttributes: {
          documentType: {
            DataType: 'String',
            StringValue: 'application/pdf',
          },
        },
        delaySeconds: 0,
      })

      expect(send.mock.calls[0]?.[0]).toMatchObject({
        input: {
          QueueUrl: 'https://sqs.ap-southeast-2.amazonaws.com/123456789012/documents',
          MessageBody: '{"documentId":"document-123"}',
          MessageAttributes: {
            documentType: {
              DataType: 'String',
              StringValue: 'application/pdf',
            },
          },
          DelaySeconds: 0,
        },
      })
    })

    it('logs and throws a bad gateway error when SQS does not confirm publication', async () => {
      const { error, send, service } = createSubject()
      send.mockResolvedValue({
        $metadata: {},
      })

      await expect(
        service.sendSqsMessage({
          queueUrl: 'https://sqs.ap-southeast-2.amazonaws.com/123456789012/documents',
          messageBody: '{"documentId":"document-123"}',
        }),
      ).rejects.toMatchObject({
        message: 'SQS did not confirm message publication',
        statusCode: 502,
      })

      expect(error).toHaveBeenCalledOnce()
      expect(error).toHaveBeenCalledWith({
        message: 'SQS did not confirm message publication',
      })
    })

    it('propagates errors from the SQS client without logging a missing response', async () => {
      const { error, send, service } = createSubject()
      const sqsError = new Error('SQS request failed')
      send.mockRejectedValue(sqsError)

      await expect(
        service.sendSqsMessage({
          queueUrl: 'https://sqs.ap-southeast-2.amazonaws.com/123456789012/documents',
          messageBody: '{"documentId":"document-123"}',
        }),
      ).rejects.toBe(sqsError)

      expect(error).not.toHaveBeenCalled()
    })
  })
})
