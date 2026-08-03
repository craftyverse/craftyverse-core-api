import type { SendMessageParams } from '@/infrastructure/sqs/sqs.type'
import { SendMessageCommand, type SendMessageCommandOutput, type SQSClient } from '@aws-sdk/client-sqs'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'

export type SqsServiceType = {
  sendSqsMessage: (params: SendMessageParams) => Promise<SendMessageCommandOutput>
}

export const createSqsService = (sqsClient: SQSClient, logger: FastifyBaseLogger): SqsServiceType => {
  const sendSqsMessage: SqsServiceType['sendSqsMessage'] = async ({
    queueUrl,
    messageBody,
    messageAttributes,
    delaySeconds,
  }) => {
    const command = new SendMessageCommand({
      QueueUrl: queueUrl,
      MessageBody: messageBody,
      ...(messageAttributes === undefined ? {} : { MessageAttributes: messageAttributes }),
      ...(delaySeconds === undefined ? {} : { DelaySeconds: delaySeconds }),
    })

    const response = await sqsClient.send(command)

    if (!response?.MessageId) {
      const message = 'SQS did not confirm message publication'
      logger.error({ message })
      throw createHttpError.BadGateway(message)
    }

    return response
  }

  return {
    sendSqsMessage,
  }
}
