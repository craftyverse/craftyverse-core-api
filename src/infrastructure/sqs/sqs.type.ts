import type { SendMessageCommandInput } from '@aws-sdk/client-sqs'

export type SqsMessageAttributes = NonNullable<SendMessageCommandInput['MessageAttributes']>

export type SendMessageParams = {
  queueUrl: string
  messageBody: string
  messageAttributes?: SqsMessageAttributes
  delaySeconds?: number
}
