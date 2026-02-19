import { vi } from 'vitest'

Object.defineProperty(window, 'speechSynthesis', {
  writable: true,
  value: {
    speaking: false,
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0)
    }),
    getVoices: vi.fn(() => []),
  },
})
