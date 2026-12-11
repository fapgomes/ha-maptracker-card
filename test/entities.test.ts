import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PALETTE, discoverTrackers, resolveEntities } from '../src/entities'
import { createTranslator, pickLanguage } from '../src/localize'
import en from '../src/translations/en.json'
import fr from '../src/translations/fr.json'
import pt from '../src/translations/pt.json'
import { fakeHass } from './helpers/fake-hass'

const hass = fakeHass([
  { entity_id: 'device_tracker.b', attributes: { source_type: 'gps', friendly_name: 'Zeta' } },
  { entity_id: 'device_tracker.a', attributes: { source_type: 'gps', friendly_name: 'S25 Ultra de Fernando', entity_picture: '/api/img' } },
  { entity_id: 'device_tracker.router', attributes: { source_type: 'router' } },
  { entity_id: 'person.x', attributes: { source_type: 'gps' } },
])

let warn: ReturnType<typeof vi.spyOn>
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined) })
afterEach(() => { warn.mockRestore() })

describe('discovery', () => {
  it('finds only gps device_trackers, sorted by name', () => {
    expect(discoverTrackers(hass)).toEqual(['device_tracker.a', 'device_tracker.b'])
  })
  it('is used when entities is not configured', () => {
    const r = resolveEntities({ type: 'x' }, hass)
    expect(r.map(e => e.entity_id)).toEqual(['device_tracker.a', 'device_tracker.b'])
    expect(r[0].picture).toBe('/api/img')
    expect(r[1].color).toBe(PALETTE[1])
  })
})

describe('resolveEntities', () => {
  it('applies names and colors', () => {
    const r = resolveEntities(
      { type: 'x', entities: ['device_tracker.a', { entity: 'device_tracker.b', name: 'Carro', color: '#e53935' }] }, hass)
    expect(r[0]).toMatchObject({ entity_id: 'device_tracker.a', name: 'S25 Ultra de Fernando', color: PALETTE[0] })
    expect(r[1]).toMatchObject({ name: 'Carro', color: '#e53935', initials: 'CA' })
  })
  it('skips missing entities and warns once', () => {
    const cfg = { type: 'x', entities: ['device_tracker.a', 'device_tracker.missing'] }
    expect(resolveEntities(cfg, hass).map(e => e.entity_id)).toEqual(['device_tracker.a'])
    resolveEntities(cfg, hass)
    expect(warn).toHaveBeenCalledTimes(1)
  })
  it('computes initials', () => {
    const r = resolveEntities({ type: 'x', entities: ['device_tracker.a', 'device_tracker.b'] }, hass)
    expect(r[0].initials).toBe('SU')
    expect(r[1].initials).toBe('ZE')
  })
  it('has 10 distinct palette colors', () => {
    expect(new Set(PALETTE).size).toBe(10)
  })
})

describe('translations', () => {
  it('every catalogue has the same keys as en', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort())
    expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort())
  })
  it('translates and interpolates', () => {
    expect(createTranslator('pt')('error', { error: 'x' })).toBe('Não foi possível carregar o histórico: x')
    expect(createTranslator('en')('nope')).toBe('nope')
    expect(pickLanguage('pt-PT', 'en')).toBe('pt')
    expect(createTranslator('fr')('error', { error: 'x' })).toBe("Impossible de charger l'historique : x")
    expect(pickLanguage('fr-FR', 'en')).toBe('fr')
    expect(pickLanguage(undefined, 'fr')).toBe('fr')
    expect(pickLanguage(undefined, 'de')).toBe('en')
  })
})
