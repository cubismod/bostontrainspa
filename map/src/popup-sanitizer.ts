import DOMPurify from 'dompurify'

const popupSanitizeConfig = {
  ADD_ATTR: [
    'x-data',
    'x-text',
    'x-html',
    'x-show',
    'x-if',
    'x-on:click.prevent',
    ':aria-expanded',
    ':data-vehicle-id',
    'data-action',
    'data-lat',
    'data-lng',
    'data-vehicle-id'
  ]
}

export function sanitizePopupHtml(html: string): string {
  return DOMPurify.sanitize(html, popupSanitizeConfig)
}

export function sanitizePopupText(text: string): string {
  return DOMPurify.sanitize(text, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: []
  })
}
