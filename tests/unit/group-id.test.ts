import { describe, expect, it } from 'vitest'
import { isGroupChatId } from '@/modules/notifications/domain/group-id'

describe('isGroupChatId', () => {
  it.each(['120363430624584328@g.us', '5216641234567-1612345678@g.us'])('acepta %s', (v) => {
    expect(isGroupChatId(v)).toBe(true)
  })
  it.each([
    '',
    '120363430624584328',
    '120363430624584328@c.us',
    '@g.us',
    'abc@g.us',
    '1203634306 24584328@g.us',
    '120363430624584328@g.us ',
    "120363430624584328@g.us'",
  ])('rechaza %j', (v) => {
    expect(isGroupChatId(v)).toBe(false)
  })
})
