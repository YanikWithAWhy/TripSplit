import { afterEach, describe, expect, it } from 'vitest'
import { newId } from './ids'

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('newId', () => {
  afterEach(() => {
    // Removes the stand-in below, so crypto.randomUUID comes from the prototype again.
    Reflect.deleteProperty(crypto, 'randomUUID')
  })

  it('returns a UUID v4', () => {
    expect(newId()).toMatch(uuidV4)
  })

  it('still works without crypto.randomUUID (plain http on the local network)', () => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    expect(crypto.randomUUID).toBeUndefined()
    const ids = new Set(Array.from({ length: 200 }, newId))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(id).toMatch(uuidV4)
  })
})
