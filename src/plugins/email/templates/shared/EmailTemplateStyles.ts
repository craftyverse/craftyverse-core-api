import type { CSSProperties } from 'react'

export const emailHeadingFontFamily = "'Space Grotesk', sans-serif"
export const emailBodyFontFamily = "'Inter', sans-serif"

export const sharedEmailStyles: Record<string, CSSProperties> = {
  body: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  paragraph: {
    margin: '0',
    padding: '0',
    fontFamily: emailBodyFontFamily,
  },
  span: {
    fontFamily: emailBodyFontFamily,
  },
  heading: {
    margin: '0',
    padding: '0',
    fontFamily: emailHeadingFontFamily,
  },
}
