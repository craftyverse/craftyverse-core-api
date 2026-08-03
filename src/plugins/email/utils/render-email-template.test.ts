import { render } from '@react-email/render'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createEmailTemplateRenderer } from './render-email-template'

vi.mock('@react-email/render', () => ({
  render: vi.fn(async (component) => {
    return component ? '<html>rendered email</html>' : ''
  }),
}))

type WelcomeEmailData = {
  name: string
}

const WelcomeEmail = ({ name }: WelcomeEmailData) => {
  return React.createElement('p', null, `Welcome, ${name}`)
}

describe('createEmailTemplateRenderer', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('FUNCTION - createEmailTemplateRenderer', () => {
    it('renders a registered email template with the supplied data', async () => {
      const renderer = createEmailTemplateRenderer({
        welcome: {
          component: WelcomeEmail,
          subject: 'Welcome to Craftyverse',
          text: 'Plain text welcome',
        },
      })

      await expect(renderer('welcome', { name: 'Tony' })).resolves.toEqual({
        html: '<html>rendered email</html>',
        subject: 'Welcome to Craftyverse',
        text: 'Plain text welcome',
      })

      expect(render).toHaveBeenCalledWith(React.createElement('p', null, 'Welcome, Tony'))
    })

    it('returns fallback values when the requested template is not registered', async () => {
      const renderer = createEmailTemplateRenderer({
        welcome: {
          component: WelcomeEmail,
          subject: 'Welcome to Craftyverse',
          text: 'Plain text welcome',
        },
      })

      await expect(renderer('missing' as 'welcome', { name: 'Tony' })).resolves.toEqual({
        html: '',
        subject: '',
        text: undefined,
      })

      expect(render).toHaveBeenCalledWith(undefined)
    })
  })
})
