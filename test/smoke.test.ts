import { describe, expect, it } from 'vitest'
import pkg from '../package.json'
import cardSource from '../src/maptracker-card.ts?raw'

describe('version', () => {
  it('CARD_VERSION matches the package.json version', () => {
    expect(cardSource).toContain(`export const CARD_VERSION = '${pkg.version}'`)
  })

  it('the version has the shape of a semantic version', () => {
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
