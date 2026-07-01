import type { FastifyBaseLogger } from 'fastify'
import type { NodemailerMock } from 'nodemailer-mock'
import { getMockFor } from 'nodemailer-mock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createEmailService } from './email.service'

let nodemailerMock: NodemailerMock

const createSubject = () => {
  const logger = {
    error: vi.fn(),
    info: vi.fn(),
  } as unknown as FastifyBaseLogger

  return {
    error: vi.mocked(logger.error),
    info: vi.mocked(logger.info),
    logger,
    service: createEmailService(logger, nodemailerMock),
  }
}

describe('createEmailService', () => {
  beforeEach(() => {
    nodemailerMock = getMockFor()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('FUNCTION - sendEmail', () => {
    it('creates an SMTP transport, applies the configured sender, and sends the email', async () => {
      const { info, service } = createSubject()
      const createTransport = vi.spyOn(nodemailerMock, 'createTransport')

      await service.sendEmail({
        subject: 'Welcome',
        text: 'Hello from Craftyverse',
        to: 'person@example.com',
      })

      expect(createTransport).toHaveBeenCalledWith({
        auth: {
          pass: 'test-smtp-password',
          user: 'test-smtp-user',
        },
        host: 'smtp.example.com',
        port: 2525,
        secure: false,
      })
      expect(info).toHaveBeenCalledWith({ subject: 'Welcome', to: 'person@example.com' }, 'Sending email')
      expect(nodemailerMock.mock.getSentMail()).toMatchObject([
        {
          from: 'Craftyverse <noreply@example.com>',
          subject: 'Welcome',
          text: 'Hello from Craftyverse',
          to: 'person@example.com',
        },
      ])
    })

    it('lets an explicit sender override the configured sender', async () => {
      const { service } = createSubject()

      await service.sendEmail({
        from: 'Support <support@example.com>',
        subject: 'Support reply',
        to: 'person@example.com',
      })

      expect(nodemailerMock.mock.getSentMail()).toMatchObject([
        {
          from: 'Support <support@example.com>',
          subject: 'Support reply',
          to: 'person@example.com',
        },
      ])
    })

    it('logs and throws an internal server error when sending fails', async () => {
      const { error, service } = createSubject()
      nodemailerMock.mock.setShouldFailOnce(true)
      nodemailerMock.mock.setFailResponse(new Error('SMTP rejected message'))

      await expect(
        service.sendEmail({
          subject: 'Welcome',
          to: 'person@example.com',
        }),
      ).rejects.toMatchObject({
        message: 'Error sending email',
        statusCode: 500,
      })

      expect(error).toHaveBeenCalledWith({
        error: expect.any(Error),
        from: 'Craftyverse <noreply@example.com>',
        message: 'Error sending email',
        to: 'person@example.com',
      })
      expect(nodemailerMock.mock.getSentMail()).toEqual([])
    })
  })
})
