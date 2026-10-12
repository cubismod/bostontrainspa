import DOMPurify from 'dompurify'

const popupTemplateSanitizeConfig = {
  ADD_ATTR: [
    'x-data',
    'x-text',
    'x-html',
    'x-show',
    'x-if',
    ':aria-expanded',
    ':data-vehicle-id',
    'data-action',
    'data-lat',
    'data-lng',
    'data-vehicle-id'
  ]
}

/** Allow Alpine directives only on the app-authored popup template shell. */
export function sanitizePopupTemplate(html: string): string {
  return DOMPurify.sanitize(html, popupTemplateSanitizeConfig)
}

/** Sanitize feed-derived HTML without allowing Alpine expressions. */
export function sanitizePopupFragmentHtml(html: string): string {
  return DOMPurify.sanitize(html)
}

export function sanitizePopupText(text: string): string {
  return DOMPurify.sanitize(text, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: []
  })
}
