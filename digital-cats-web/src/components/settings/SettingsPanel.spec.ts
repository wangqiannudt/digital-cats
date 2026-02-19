import { describe, expect, it } from 'vitest'
import { createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import SettingsPanel from './SettingsPanel.vue'

describe('SettingsPanel 文案', () => {
  it('使用中文界面文案', () => {
    const wrapper = mount(SettingsPanel, {
      global: {
        plugins: [createPinia()],
      },
    })

    const text = wrapper.text()
    expect(text).toContain('模型理解服务')
    expect(text).toContain('本地网关地址')
    expect(text).toContain('语音识别服务')
    expect(text).toContain('语音合成服务')
    expect(text).not.toContain('ASR Provider')
    expect(text).not.toContain('TTS Provider')
    expect(text).not.toContain('LLM Provider')
  })
})
