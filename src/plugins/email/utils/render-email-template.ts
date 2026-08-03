import { render } from '@react-email/render'
import type { ReactElement } from 'react'

export type EmailTemplateDefinition<TData> = {
  subject: string
  text: string
  component: (data: TData) => ReactElement
}

type AnyEmailTemplateDefinition = EmailTemplateDefinition<any>

type EmailTemplateRegistry = Record<string, AnyEmailTemplateDefinition>

type EmailTemplateData<TTemplate extends AnyEmailTemplateDefinition> =
  TTemplate extends EmailTemplateDefinition<infer TData> ? TData : never

export const createEmailTemplateRenderer = <TRegistry extends EmailTemplateRegistry>(templates: TRegistry) => {
  return async <TTemplateName extends keyof TRegistry>(
    templateName: TTemplateName,
    data: EmailTemplateData<TRegistry[TTemplateName]>,
  ) => {
    const template = templates[templateName]

    return {
      subject: template?.subject || '',
      html: await render(template?.component(data)),
      text: template?.text,
    }
  }
}
