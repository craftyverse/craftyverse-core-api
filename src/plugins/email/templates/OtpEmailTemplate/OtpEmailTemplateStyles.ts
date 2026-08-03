import { emailBodyFontFamily } from '@/plugins/email/templates/shared/EmailTemplateStyles'
import type { CSSProperties } from 'react'

export const otpDigitStyles: Record<string, CSSProperties> = {
  otpDigitContainer: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    width: '54px',
    padding: '12px 0',
    border: '2px solid #FBCFC6',
    borderRadius: '14px',
    backgroundColor: '#FEF4F2',
  },
  digitText: {
    color: '#BD533D',
  },
}

export const styles: Record<string, CSSProperties> = {
  content: {
    width: '620px',
    borderRadius: '24px',
  },
  headerContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '128px',
    borderRadius: '24px 24px 0 0',
    background: 'linear-gradient(102deg, #E06B53 0%, #F48771 50%, #F8AFA0 100%)',
  },
  headerTitle: {
    color: '#FFFFFF',
    padding: '0',
    margin: '0',
    paddingBottom: '8px',
  },
  headerText: {
    padding: '0',
    margin: '0',
    color: '#ffffff',
  },

  emailContent: {
    fontFamily: emailBodyFontFamily,
    padding: '40px',
  },
  userName: {
    color: '#F48771',
  },
  contentContainer: {
    paddingTop: '24px',
  },
  contentHeadingLine2: {
    color: '#F48771',
  },
  contentText: {
    display: 'block',
    width: '385px',
    color: '#64748B',
  },
  contentDivider: {
    width: '48px',
    height: '4px',
    borderRadius: '9999px',
    background: 'linear-gradient(90deg, #F48771 0%, #14B8A6 100%)',
  },
  otpCodeContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    paddingTop: '12px',
  },
  verificationCodeText: {
    color: '#94A3B8',
  },
  otpCodeSeparator: {
    width: '16px',
    height: '2px',
    borderRadius: '9999px',
    background: '#E2E8F0',
  },
  actionContainer: {
    paddingTop: '8px',
  },
  actionText: {
    color: '#94A3B8',
  },
  verifyButton: {
    width: '225px',
    padding: '12px 32px',
    borderRadius: '12px',
    background: '#F48771',
    border: 'none',
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: '16px',
    cursor: 'pointer',
  },
  verifyLink: {
    color: 'inherit',
    textDecoration: 'none',
  },
  alert: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    borderRadius: '12px',
    border: '1px solid #FEF3C7',
    background: '#FFFBEB',
    padding: '12px 16px',
  },
  alertIcon: {
    display: 'block',
  },
  alterText: {
    color: '#B45309',
  },
  infoAlert: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '16px',
    borderRadius: '16px',
    border: '1px solid #F1F5F9',
    background: '#F8FAFC',
    padding: '20px',
  },
  shieldIconBackground: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FDE6E1',
    minWidth: '32px',
    height: '32px',
    borderRadius: '8px',
  },
  infoAlertHeading: {
    fontWeight: '500',
  },
  infoAlertText: {
    color: '#64748B',
  },
  footer: {
    fontFamily: emailBodyFontFamily,
    padding: '32px 48px 36px',
    borderRadius: '0 0 24px 24px',
    background: '#F8FAFC',
  },
  footerQuoteRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '14px',
  },
  footerRule: {
    flex: '1',
    height: '2px',
    background: '#E2E8F0',
  },
  footerStar: {
    color: '#FBCFC6',
    fontSize: '22px',
    lineHeight: '1',
  },
  footerQuote: {
    color: '#94A3B8',
    fontSize: '16px',
    fontWeight: '500',
  },
  footerMetaRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '24px',
    paddingTop: '32px',
  },
  footerCopyright: {
    color: '#94A3B8',
    fontSize: '12px',
  },
  footerSupportLink: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#F47E68',
    fontSize: '14px',
    textDecoration: 'underline',
    textUnderlineOffset: '4px',
  },
  footerSupportIcon: {
    display: 'inline-flex',
    justifyContent: 'center',
    alignItems: 'center',
    width: '14px',
    height: '14px',
    border: '2px solid #F47E68',
    borderRadius: '9999px',
    fontSize: '12px',
    fontWeight: '700',
    lineHeight: '18px',
    textDecoration: 'none',
  },
  footerSecurityText: {
    margin: '28px 0 0',
    color: '#CBD5E1',
    fontSize: '12px',
    textAlign: 'center',
  },
}
