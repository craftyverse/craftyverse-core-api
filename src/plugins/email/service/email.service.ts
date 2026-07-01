import { config } from '@/config/env'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'
import type Mail from 'nodemailer/lib/mailer'
import type SMTPTransport from 'nodemailer/lib/smtp-transport'

export type EmailServiceType = {
  /**
   * Sends an email using the configured SMTP service.
   *
   * The service applies the configured default sender address, logs the send
   * attempt, and wraps SMTP failures as an internal server error.
   *
   * @param options - Nodemailer message options for the email to send.
   * @returns The SMTP provider response for the accepted message.
   * @throws InternalServerError when the SMTP provider rejects the message.
   */
  sendEmail: (options: Mail.Options) => Promise<SMTPTransport.SentMessageInfo>
}

type EmailTransportFactory = {
  createTransport: (options: SMTPTransport.Options) => {
    sendMail: (options: Mail.Options) => Promise<SMTPTransport.SentMessageInfo>
  }
}

export const createEmailService = (logger: FastifyBaseLogger, mailer?: EmailTransportFactory): EmailServiceType => {
  const sendEmail: EmailServiceType['sendEmail'] = async (options): Promise<SMTPTransport.SentMessageInfo> => {
    const { host, port, secure, username, password, from } = config.services.email
    const selectedMailer = mailer ?? (await import('nodemailer')).default

    const mailerTransporter = selectedMailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user: username,
        pass: password,
      },
    })

    logger.info({ to: options.to, subject: options.subject }, 'Sending email')

    try {
      return await mailerTransporter.sendMail({
        from,
        ...options,
      })
    } catch (error) {
      const message = 'Error sending email'
      logger.error({ error, to: options.to, from, message })
      throw createHttpError.InternalServerError(message)
    }
  }

  return {
    sendEmail,
  }
}
