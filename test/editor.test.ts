import { describe, expect, it } from 'vitest'
import { displayedEntities, mergeEntities } from '../src/editor-logic'

describe('mergeEntities', () => {
  it('keeps objects that stay selected and uses strings for new ones', () => {
    expect(mergeEntities([{ entity: 'a', name: 'X' }, 'b'], ['a', 'c'])).toEqual([{ entity: 'a', name: 'X' }, 'c'])
  })
  it('returns undefined when nothing is selected', () => {
    expect(mergeEntities(['a'], [])).toBeUndefined()
  })
})

describe('displayedEntities', () => {
  it('shows the configured entities when set', () => {
    expect(displayedEntities(['a', { entity: 'b', name: 'B' }], ['x', 'y'])).toEqual(['a', 'b'])
  })
  it('shows the discovered trackers when entities is unset', () => {
    expect(displayedEntities(undefined, ['x', 'y'])).toEqual(['x', 'y'])
  })
  it('shows the discovered trackers when entities is empty', () => {
    expect(displayedEntities([], ['x'])).toEqual(['x'])
  })
})

describe('mergeEntities with auto-discovery', () => {
  it('keeps auto-discovery when the untouched discovered list comes back', () => {
    expect(mergeEntities(undefined, ['x', 'y'], ['x', 'y'])).toBeUndefined()
  })
  it('writes an explicit list once a discovered tracker is removed', () => {
    expect(mergeEntities(undefined, ['y'], ['x', 'y'])).toEqual(['y'])
  })
  it('ignores the discovered list when entities is already set', () => {
    expect(mergeEntities(['x', 'y'], ['x', 'y'], ['x', 'y'])).toEqual(['x', 'y'])
  })
})
