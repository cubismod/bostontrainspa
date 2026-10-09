import { beforeAll } from 'vitest'

// Mock document.cookie for cookie-related tests
beforeAll(() => {
  if (typeof document === 'undefined') return
  Object.defineProperty(document, 'cookie', {
    writable: true,
    value: ''
  })
})

if (typeof HTMLDialogElement !== 'undefined') {
  const proto = HTMLDialogElement.prototype

  if (typeof proto.showModal !== 'function') {
    proto.showModal = function showModal(this: HTMLDialogElement) {
      this.open = true
    }
  }

  if (typeof proto.show !== 'function') {
    proto.show = function show(this: HTMLDialogElement) {
      this.open = true
    }
  }

  if (typeof proto.close !== 'function') {
    proto.close = function close(this: HTMLDialogElement, returnValue = '') {
      this.open = false
      this.returnValue = returnValue
      this.dispatchEvent(new Event('close'))
    }
  }
}
