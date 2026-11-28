import { describe, expect, it } from 'vitest'
import { mergeEntities } from '../src/editor-logic'

describe('mergeEntities', () => {
  it('keeps objects that stay selected and uses strings for new ones', () => {
    expect(mergeEntities([{ entity: 'a', name: 'X' }, 'b'], ['a', 'c'])).toEqual([{ entity: 'a', name: 'X' }, 'c'])
  })
  it('returns undefined when nothing is selected', () => {
    expect(mergeEntities(['a'], [])).toBeUndefined()
  })
})
