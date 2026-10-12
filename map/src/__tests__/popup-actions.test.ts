import Alpine from 'alpinejs'
import { afterEach, expect, it, vi } from 'vitest'
import { initPopupActions } from '../popup-actions'
import { sanitizePopupTemplate } from '../popup-sanitizer'

afterEach(() => {
  Alpine.destroyTree(document.body)
  document.body.innerHTML = ''
})

it('strips event directives and toggles alerts through the delegated handler', async () => {
  const map = document.createElement('div')
  map.innerHTML = sanitizePopupTemplate(`
    <div class="popup-content-shell" x-data="{ alertsVisible: false }">
      <button data-action="toggle-alerts" :aria-expanded="alertsVisible" x-on:click.prevent="alert(1)"><span>Alerts</span></button>
      <div x-show="alertsVisible" class="popup-alerts-content">Disruption</div>
    </div>`)
  document.body.append(map)
  expect(map.innerHTML).not.toContain('x-on:click')
  Alpine.initTree(map)
  initPopupActions(map, {
    moveToStop: vi.fn(),
    trackVehicle: vi.fn(),
    untrackVehicle: vi.fn()
  })
  const button = map.querySelector('button')!
  const content = map.querySelector<HTMLElement>('.popup-alerts-content')!
  await Alpine.nextTick()
  expect(button.getAttribute('aria-expanded')).toBe('false')
  expect(content.style.display).toBe('none')
  button.querySelector('span')!.click()
  await Alpine.nextTick()
  expect(button.getAttribute('aria-expanded')).toBe('true')
  await expect.poll(() => content.style.display).not.toBe('none')
  button.click()
  await Alpine.nextTick()
  expect(button.getAttribute('aria-expanded')).toBe('false')
  await expect.poll(() => content.style.display).toBe('none')
})
