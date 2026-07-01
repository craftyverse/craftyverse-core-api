import { otpDigitStyles, styles } from '@/plugins/email/templates/OtpEmailTemplate/OtpEmailTemplateStyles'
import { EmailTemplateLayout } from '@/plugins/email/templates/shared/EmailTemplateLayout'
import { sharedEmailStyles } from '@/plugins/email/templates/shared/EmailTemplateStyles'
import { Fragment, type ReactElement } from 'react'

type OtpEmailProps = {
  userName: string
  code: string
  expiresInMinutes: number
  redirectUrl: string
}

const Digit = ({ digit }: { digit: string }): ReactElement => {
  return (
    <div style={otpDigitStyles.otpDigitContainer}>
      <h1 style={otpDigitStyles.digitText}>{digit}</h1>
    </div>
  )
}

export const OtpEmail = ({ userName, code, expiresInMinutes, redirectUrl }: OtpEmailProps): ReactElement => {
  return (
    <EmailTemplateLayout>
      <div style={styles.content}>
        <div style={styles.headerContainer}>
          <h1 style={{ ...sharedEmailStyles.heading, ...styles.headerTitle }}>StudyDesk</h1>
          <p style={{ ...sharedEmailStyles.paragraph, ...styles.headerText }}>A product of Craftyverse</p>
        </div>
        <div style={styles.emailContent}>
          <p style={sharedEmailStyles.paragraph}>
            Hi, <span style={{ ...sharedEmailStyles.span, ...styles.userName }}>{userName}</span>
          </p>
          <div style={styles.contentContainer}>
            <h1 style={sharedEmailStyles.heading}>Verify your email</h1>
            <h1 style={{ ...sharedEmailStyles.heading, ...styles.contentHeadingLine2 }}>address</h1>
          </div>
          <div style={styles.contentContainer}>
            <span style={{ ...sharedEmailStyles.span, ...styles.contentText }}>
              Enter the verification code below to continue to StudyDesk and access your personalised dashboard.
            </span>
          </div>
          <div style={styles.contentContainer}>
            <div style={styles.contentDivider} />
          </div>
          <div style={styles.contentContainer}>
            <span style={styles.verificationCodeText}>YOUR VERIFICATION CODE</span>
          </div>
          <div style={styles.otpCodeContainer}>
            {code.split('').map((digit, index) => {
              return (
                <Fragment key={`${digit}-${index}`}>
                  <Digit digit={digit} />
                  {index === 2 ? <div style={styles.otpCodeSeparator} /> : null}
                </Fragment>
              )
            })}
          </div>
          <div style={styles.actionContainer}>
            <span style={styles.actionText}>or copy: </span>
            <span>{code}</span>
          </div>
          <div style={styles.contentContainer}>
            <button style={styles.verifyButton}>
              <a href={redirectUrl} style={styles.verifyLink}>
                Verify your email
              </a>
            </button>
          </div>
          <div style={styles.contentContainer}>
            <div style={styles.alert}>
              <img src='http://localhost:4566/craftyverse-assets/alert.png' width='14px' height='14px' />
              <span style={styles.alterText}>This code will expire in {expiresInMinutes} minutes</span>
            </div>
          </div>
          <div style={styles.contentContainer}>
            <div style={styles.infoAlert}>
              <div style={styles.shieldIconBackground}>
                <img src='http://localhost:4566/craftyverse-assets/shield.png' width='14px' height='14px' />
              </div>
              <div>
                <p style={styles.infoAlertHeading}>Keep your code safe</p>
                <p style={styles.infoAlertText}>
                  If you didn't request this code, you can safely ignore this email. Never share this code with anyone -
                  Craftyverse will never ask for it.
                </p>
              </div>
            </div>
          </div>
        </div>
        <div style={styles.footer}>
          <div style={styles.footerQuoteRow}>
            <div style={styles.footerRule} />
            <span style={styles.footerStar}>
              <img src='http://localhost:4566/craftyverse-assets/star.png' width='14px' height='14px' />
            </span>
            <span style={styles.footerQuote}>"Helping every student find their next step."</span>
            <span style={styles.footerStar}>
              <img src='http://localhost:4566/craftyverse-assets/star.png' width='14px' height='14px' />
            </span>
            <div style={styles.footerRule} />
          </div>
          <div style={styles.footerMetaRow}>
            <span style={styles.footerCopyright}>&copy; Craftyverse. All rights reserved.</span>
            <a href='mailto:support@craftyverse.com' style={styles.footerSupportLink}>
              <span style={styles.footerSupportIcon}>?</span>
              <span>Need help? Contact support</span>
            </a>
          </div>
          <p style={styles.footerSecurityText}>
            This is an automated security email. You are receiving this because an account action was initiated for this
            address.
          </p>
        </div>
      </div>
    </EmailTemplateLayout>
  )
}

export const OtpEmailTemplate = {
  subject: 'Your craftyverse verification code',
  text: 'Use this verification code to verify your account',
  component: OtpEmail,
}
