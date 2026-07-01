import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { OtpEmail, OtpEmailTemplate } from '@/plugins/email/templates/OtpEmailTemplate/OtpEmailTemplate'
import { createEmailTemplateRenderer } from '@/plugins/email/utils/render-email-template'

const outputDirectory = resolve('email-templates/email-preview-template')

const emailTemplates = {
  otp: {
    ...OtpEmailTemplate,
    component: OtpEmail,
  },
}

const previewData = {
  otp: {
    userName: 'Tony',
    code: '123456',
    expiresInMinutes: 10,
    redirectUrl: 'http://test.io',
  },
} satisfies {
  [TTemplateName in keyof typeof emailTemplates]: Parameters<(typeof emailTemplates)[TTemplateName]['component']>[0]
}

const renderEmailTemplate = createEmailTemplateRenderer(emailTemplates)
const templateNames = Object.keys(emailTemplates) as Array<keyof typeof emailTemplates>

await mkdir(outputDirectory, { recursive: true })

for (const templateName of templateNames) {
  const preview = await renderEmailTemplate(templateName, previewData[templateName])
  const outputPath = resolve(outputDirectory, `${String(templateName)}.html`)

  await writeFile(outputPath, preview.html)

  console.log(`Email preview written to ${outputPath}`)
}
