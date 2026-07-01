import { describe, expect, it } from 'vitest'

import { createEmailTemplateRenderer } from '@/plugins/email/utils/render-email-template'

const SmokeTemplate = ({ name }: { name: string }) => <p>Hello, {name}</p>

describe('tsx path aliases', () => {
  it('resolves @ aliases from TSX files', async () => {
    const renderer = createEmailTemplateRenderer({
      smoke: {
        component: SmokeTemplate,
        subject: 'Smoke test',
        text: 'Hello',
      },
    })

    await expect(renderer('smoke', { name: 'Craftyverse' })).resolves.toMatchObject({
      subject: 'Smoke test',
      text: 'Hello',
    })
  })
})
