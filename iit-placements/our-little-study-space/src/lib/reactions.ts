import type { ReactionType } from '@/types/database'

export interface ReactionMeta {
  type: ReactionType
  emoji: string
  label: string
  defaultPhrase: string
}

export const PRESET_REACTIONS: ReactionMeta[] = [
  { type: 'love', emoji: '❤️', label: 'Love', defaultPhrase: 'Sending you love' },
  { type: 'keep_going', emoji: '🔥', label: 'Keep going', defaultPhrase: 'Keep going, you got this!' },
  { type: 'proud', emoji: '🥹', label: 'Proud of you', defaultPhrase: 'So proud of you' },
  { type: 'hug', emoji: '🫂', label: 'Hug', defaultPhrase: 'Sending a warm hug' },
  { type: 'break', emoji: '☕', label: 'Take a break', defaultPhrase: 'Maybe take a little sip of water or tea' },
]

export function getReactionMeta(type: ReactionType): ReactionMeta {
  const found = PRESET_REACTIONS.find((r) => r.type === type)
  if (found) return found
  return {
    type: 'custom',
    emoji: '💌',
    label: 'Custom message',
    defaultPhrase: 'Sent a note',
  }
}
