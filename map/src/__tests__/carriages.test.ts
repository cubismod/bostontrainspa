import { describe, it, expect } from 'vitest'
import { renderCarriagePills, getLineGroup } from '../carriages'

describe('getLineGroup', () => {
  it('returns correct group for Red line', () => {
    expect(getLineGroup('Red')).toBe('red')
  })
  it('returns correct group for Green-B', () => {
    expect(getLineGroup('Green-B')).toBe('green')
  })
  it('returns correct group for CR-Worcester', () => {
    expect(getLineGroup('CR-Worcester')).toBe('commuter')
  })
  it('returns correct group for Amtrak', () => {
    expect(getLineGroup('Amtrak')).toBe('amtrak')
  })
  it('returns correct group for Silver Line', () => {
    expect(getLineGroup('SL1')).toBe('silver')
  })
})

describe('renderCarriagePills', () => {
  it('returns empty string for empty carriages', () => {
    expect(renderCarriagePills([], 'Red')).toBe('')
  })
  it('returns empty string for undefined carriages', () => {
    expect(renderCarriagePills(undefined, 'Red')).toBe('')
  })
  it('renders correct number of pills', () => {
    const html = renderCarriagePills(['1', '2', '3'], 'Red')
    expect(html).toContain('aria-label="3 carriages"')
  })
  it('includes line color in pill style', () => {
    const html = renderCarriagePills(['1'], 'Red')
    expect(html).toContain('#FA2D27')
  })
})
