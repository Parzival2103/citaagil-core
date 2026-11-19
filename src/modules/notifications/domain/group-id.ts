/** Id de grupo de WhatsApp: dígitos, opcionalmente `-` y más dígitos, y `@g.us` (spec §7). */
export const GROUP_CHAT_ID = /^\d{8,}(-\d+)?@g\.us$/

export function isGroupChatId(value: string): boolean {
  return GROUP_CHAT_ID.test(value)
}
