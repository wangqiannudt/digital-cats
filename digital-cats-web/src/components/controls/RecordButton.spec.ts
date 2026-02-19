import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import RecordButton from './RecordButton.vue'
import { useSettingsStore } from '@/stores/settings'

describe('RecordButton', () => {
  it('emits capture events on press/release', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const settings = useSettingsStore()
    settings.updateSettings({ apiKey: 'test-key' })

    const wrapper = mount(RecordButton, {
      global: {
        plugins: [pinia],
      },
    })

    await wrapper.find('button').trigger('pointerdown')
    await wrapper.find('button').trigger('pointerup')

    expect(wrapper.emitted('captureStart')).toBeTruthy()
    expect(wrapper.emitted('captureEnd')).toBeTruthy()
  })
})
