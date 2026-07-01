import {
  emailBodyFontFamily,
  emailHeadingFontFamily,
  sharedEmailStyles,
} from '@/plugins/email/templates/shared/EmailTemplateStyles'
import type { ReactElement, ReactNode } from 'react'

type EmailTemplateLayoutProps = {
  children: ReactNode
}

export const EmailTemplateLayout = ({ children }: EmailTemplateLayoutProps): ReactElement => {
  return (
    <html>
      <head>
        <link rel='preconnect' href='https://fonts.googleapis.com' />
        <link rel='preconnect' href='https://fonts.gstatic.com' crossOrigin='' />
        <link
          href='https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap'
          rel='stylesheet'
        />
        <link
          href='https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap'
          rel='stylesheet'
        ></link>
        <style>{`
          p,
          span {
            margin: 0;
            padding: 0;
            font-family: ${emailBodyFontFamily};
          }

          h1,
          h2,
          h3,
          h4,
          h5,
          h6 {
            margin: 0;
            padding: 0;
            font-family: ${emailHeadingFontFamily};
          }
        `}</style>
      </head>
      <body style={sharedEmailStyles.body}>{children}</body>
    </html>
  )
}
