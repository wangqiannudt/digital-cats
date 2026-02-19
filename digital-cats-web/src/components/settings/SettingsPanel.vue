<script setup lang="ts">
/**
 * 设置面板组件
 */
import { computed, ref } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import { useConversationStore } from '@/stores/conversation'

// Emits
const emit = defineEmits<{
  (e: 'close'): void
}>()

// Store
const settingsStore = useSettingsStore()
const conversationStore = useConversationStore()

// 本地表单状态
const localSettings = ref({
  apiKey: settingsStore.settings.apiKey,
  catName: settingsStore.settings.catName,
  voiceEnabled: settingsStore.settings.voiceEnabled,
  subtitlesEnabled: settingsStore.settings.subtitlesEnabled,
  volume: settingsStore.settings.volume,
  asrProvider: settingsStore.settings.asrProvider,
  ttsProvider: settingsStore.settings.ttsProvider,
  llmProvider: settingsStore.settings.llmProvider,
  localGatewayUrl: settingsStore.settings.localGatewayUrl,
  localLlmModel: settingsStore.settings.localLlmModel,
  localAsrModel: settingsStore.settings.localAsrModel,
  localTtsVoice: settingsStore.settings.localTtsVoice,
  latencyMode: settingsStore.settings.latencyMode,
  preferBrowserAsr: settingsStore.settings.preferBrowserAsr,
  localLlmKeepAlive: settingsStore.settings.localLlmKeepAlive,
  localLlmNumCtx: settingsStore.settings.localLlmNumCtx,
  cloudFallbackEnabled: settingsStore.settings.cloudFallbackEnabled,
})

const showApiKeyInput = computed(() => (
  localSettings.value.asrProvider === 'glm'
  || localSettings.value.ttsProvider === 'glm'
  || localSettings.value.llmProvider === 'glm'
  || localSettings.value.cloudFallbackEnabled
))

const showLocalConfig = computed(() => (
  localSettings.value.asrProvider === 'local'
  || localSettings.value.ttsProvider === 'local'
  || localSettings.value.llmProvider === 'local'
))

const latencySummary = computed(() => {
  const timings = conversationStore.recentTimings
  if (timings.length === 0) {
    return null
  }

  const total = timings.reduce(
    (acc, item) => ({
      asr: acc.asr + item.asrMs,
      llm: acc.llm + item.llmMs,
      tts: acc.tts + item.ttsMs,
      all: acc.all + item.totalMs,
    }),
    { asr: 0, llm: 0, tts: 0, all: 0 }
  )

  const count = timings.length
  return {
    count,
    asr: Math.round(total.asr / count),
    llm: Math.round(total.llm / count),
    tts: Math.round(total.tts / count),
    all: Math.round(total.all / count),
  }
})

// 保存设置
function saveSettings() {
  settingsStore.updateSettings(localSettings.value)
  emit('close')
}

// 重置设置
function resetSettings() {
  localSettings.value = {
    apiKey: '',
    catName: '小橘',
    voiceEnabled: true,
    subtitlesEnabled: true,
    volume: 0.8,
    asrProvider: 'browser',
    ttsProvider: 'local',
    llmProvider: 'local',
    localGatewayUrl: 'http://127.0.0.1:8787',
    localLlmModel: 'qwen2.5:1.5b',
    localAsrModel: 'small',
    localTtsVoice: 'zh_CN-huayan-medium',
    latencyMode: 'balanced',
    preferBrowserAsr: true,
    localLlmKeepAlive: '30m',
    localLlmNumCtx: 2048,
    cloudFallbackEnabled: false,
  }
}

// 关闭面板
function closePanel() {
  emit('close')
}
</script>

<template>
  <div class="settings-overlay" @click.self="closePanel">
    <div class="settings-panel">
      <div class="panel-header">
        <h2>设置</h2>
        <button class="close-button" @click="closePanel">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div class="panel-content">
        <!-- API Key -->
        <div v-if="showApiKeyInput" class="setting-item">
          <label class="setting-label">
            <span class="label-text">智谱接口密钥</span>
            <span class="label-hint">仅在选择智谱或开启云端回退时需要</span>
          </label>
          <input
            v-model="localSettings.apiKey"
            type="password"
            class="setting-input"
            placeholder="请输入智谱接口密钥（可选）"
          />
        </div>

        <!-- 猫咪名字 -->
        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">猫咪名字</span>
          </label>
          <input
            v-model="localSettings.catName"
            type="text"
            class="setting-input"
            placeholder="给你的小猫咪起个名字吧"
          />
        </div>

        <!-- 语音开关 -->
        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">语音回复</span>
            <span class="label-hint">让猫咪用语音回复你</span>
          </label>
          <div class="toggle-switch">
            <input
              type="checkbox"
              id="voice-toggle"
              v-model="localSettings.voiceEnabled"
            />
            <label for="voice-toggle" class="toggle-label"></label>
          </div>
        </div>

        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">延迟策略</span>
            <span class="label-hint">平衡模式适合日常对话</span>
          </label>
          <select v-model="localSettings.latencyMode" class="setting-input">
            <option value="fast">极速（最短等待）</option>
            <option value="balanced">平衡（推荐）</option>
            <option value="quality">质量（回复更完整）</option>
          </select>
        </div>

        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">优先浏览器识别</span>
            <span class="label-hint">开启后：浏览器 ASR 失败会自动回退本地 ASR</span>
          </label>
          <div class="toggle-switch">
            <input
              type="checkbox"
              id="prefer-browser-asr-toggle"
              v-model="localSettings.preferBrowserAsr"
            />
            <label for="prefer-browser-asr-toggle" class="toggle-label"></label>
          </div>
        </div>

        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">语音识别服务</span>
            <span class="label-hint">默认浏览器 ASR（更快）</span>
          </label>
          <select v-model="localSettings.asrProvider" class="setting-input">
            <option value="browser">浏览器内置（推荐）</option>
            <option value="local">本地模型</option>
            <option value="glm">智谱语音</option>
          </select>
        </div>

        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">语音合成服务</span>
            <span class="label-hint">默认本地 TTS（中文女声）</span>
          </label>
          <select v-model="localSettings.ttsProvider" class="setting-input">
            <option value="local">本地模型（推荐）</option>
            <option value="browser">浏览器内置</option>
            <option value="glm">智谱语音</option>
          </select>
        </div>

        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">模型理解服务</span>
            <span class="label-hint">默认本地 LLM：qwen2.5:1.5b（更快）</span>
          </label>
          <select v-model="localSettings.llmProvider" class="setting-input">
            <option value="local">本地模型（推荐）</option>
            <option value="glm">智谱 GLM</option>
          </select>
        </div>

        <div v-if="showLocalConfig" class="setting-item">
          <label class="setting-label">
            <span class="label-text">本地网关地址</span>
            <span class="label-hint">FastAPI 网关地址（Docker 默认 8787）</span>
          </label>
          <input
            v-model="localSettings.localGatewayUrl"
            type="text"
            class="setting-input"
            placeholder="http://127.0.0.1:8787"
          />
        </div>

        <div v-if="showLocalConfig" class="setting-item">
          <label class="setting-label">
            <span class="label-text">本地 LLM 模型</span>
            <span class="label-hint">默认 qwen2.5:1.5b，可手动改为 qwen2.5:3b</span>
          </label>
          <input
            v-model="localSettings.localLlmModel"
            type="text"
            class="setting-input"
            placeholder="qwen2.5:1.5b"
          />
        </div>

        <div v-if="showLocalConfig" class="setting-item">
          <label class="setting-label">
            <span class="label-text">模型保活时长</span>
            <span class="label-hint">减少模型反复冷启动，示例：30m</span>
          </label>
          <input
            v-model="localSettings.localLlmKeepAlive"
            type="text"
            class="setting-input"
            placeholder="30m"
          />
        </div>

        <div v-if="showLocalConfig" class="setting-item">
          <label class="setting-label">
            <span class="label-text">上下文窗口</span>
            <span class="label-hint">默认 2048，越大越慢</span>
          </label>
          <input
            v-model.number="localSettings.localLlmNumCtx"
            type="number"
            min="512"
            step="256"
            class="setting-input"
          />
        </div>

        <div v-if="showLocalConfig" class="setting-item">
          <label class="setting-label">
            <span class="label-text">本地 ASR 模型</span>
            <span class="label-hint">small 速度更快，base 识别更稳</span>
          </label>
          <select v-model="localSettings.localAsrModel" class="setting-input">
            <option value="small">small（推荐）</option>
            <option value="base">base</option>
          </select>
        </div>

        <div v-if="showLocalConfig" class="setting-item">
          <label class="setting-label">
            <span class="label-text">本地 TTS 音色</span>
            <span class="label-hint">默认中文女声：zh_CN-huayan-medium</span>
          </label>
          <input
            v-model="localSettings.localTtsVoice"
            type="text"
            class="setting-input"
            placeholder="zh_CN-huayan-medium"
          />
        </div>

        <div v-if="latencySummary" class="setting-item">
          <label class="setting-label">
            <span class="label-text">最近延迟概况</span>
            <span class="label-hint">近 {{ latencySummary.count }} 次：总 {{ latencySummary.all }}ms / ASR {{ latencySummary.asr }}ms / LLM {{ latencySummary.llm }}ms / TTS {{ latencySummary.tts }}ms</span>
          </label>
        </div>

        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">云端回退</span>
            <span class="label-hint">默认关闭，避免消耗云端套餐额度</span>
          </label>
          <div class="toggle-switch">
            <input
              type="checkbox"
              id="cloud-fallback-toggle"
              v-model="localSettings.cloudFallbackEnabled"
            />
            <label for="cloud-fallback-toggle" class="toggle-label"></label>
          </div>
        </div>

        <!-- 字幕开关 -->
        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">显示字幕</span>
            <span class="label-hint">显示对话文字内容</span>
          </label>
          <div class="toggle-switch">
            <input
              type="checkbox"
              id="subtitles-toggle"
              v-model="localSettings.subtitlesEnabled"
            />
            <label for="subtitles-toggle" class="toggle-label"></label>
          </div>
        </div>

        <!-- 音量 -->
        <div class="setting-item">
          <label class="setting-label">
            <span class="label-text">音量</span>
            <span class="label-hint">{{ Math.round(localSettings.volume * 100) }}%</span>
          </label>
          <input
            v-model="localSettings.volume"
            type="range"
            min="0"
            max="1"
            step="0.1"
            class="volume-slider"
          />
        </div>
      </div>

      <div class="panel-footer">
        <button class="btn-reset" @click="resetSettings">重置</button>
        <button class="btn-save" @click="saveSettings">保存</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(26, 21, 32, 0.5);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.settings-panel {
  width: 90%;
  max-width: 400px;
  background: #FFFBF0;
  border-radius: 20px;
  box-shadow: 0 20px 60px rgba(26, 21, 32, 0.3);
  overflow: hidden;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  background: linear-gradient(135deg, #FF9F5A 0%, #FFB86C 100%);
}

.panel-header h2 {
  font-family: 'Playfair Display', serif;
  font-size: 20px;
  color: white;
  margin: 0;
}

.close-button {
  width: 32px;
  height: 32px;
  border: none;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
}

.close-button:hover {
  background: rgba(255, 255, 255, 0.3);
}

.close-button svg {
  width: 16px;
  height: 16px;
  color: white;
}

.panel-content {
  padding: 24px;
  max-height: 60vh;
  overflow-y: auto;
}

.setting-item {
  margin-bottom: 24px;
}

.setting-item:last-child {
  margin-bottom: 0;
}

.setting-label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 8px;
}

.label-text {
  font-family: 'Nunito', sans-serif;
  font-weight: 600;
  font-size: 14px;
  color: #3D3448;
}

.label-hint {
  font-family: 'Nunito', sans-serif;
  font-size: 12px;
  color: #8B7355;
}

.setting-input {
  width: 100%;
  padding: 12px 16px;
  border: 2px solid #F5E6D3;
  border-radius: 12px;
  font-family: 'Nunito', sans-serif;
  font-size: 14px;
  color: #3D3448;
  background: white;
  transition: border-color 0.2s;
}

.setting-input:focus {
  outline: none;
  border-color: #FF9F5A;
}

.setting-input::placeholder {
  color: #A89888;
}

.toggle-switch {
  position: relative;
  width: 50px;
  height: 28px;
}

.toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-label {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #F5E6D3;
  transition: 0.3s;
  border-radius: 28px;
}

.toggle-label:before {
  position: absolute;
  content: "";
  height: 22px;
  width: 22px;
  left: 3px;
  bottom: 3px;
  background-color: white;
  transition: 0.3s;
  border-radius: 50%;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.toggle-switch input:checked + .toggle-label {
  background-color: #FF9F5A;
}

.toggle-switch input:checked + .toggle-label:before {
  transform: translateX(22px);
}

.volume-slider {
  width: 100%;
  height: 6px;
  -webkit-appearance: none;
  appearance: none;
  background: #F5E6D3;
  border-radius: 3px;
  outline: none;
}

.volume-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 20px;
  height: 20px;
  background: #FF9F5A;
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(255, 159, 90, 0.4);
  transition: transform 0.2s;
}

.volume-slider::-webkit-slider-thumb:hover {
  transform: scale(1.1);
}

.panel-footer {
  display: flex;
  gap: 12px;
  padding: 16px 24px 24px;
}

.btn-reset,
.btn-save {
  flex: 1;
  padding: 14px;
  border: none;
  border-radius: 12px;
  font-family: 'Nunito', sans-serif;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-reset {
  background: #F5E6D3;
  color: #5A4A3A;
}

.btn-reset:hover {
  background: #E8D4C0;
}

.btn-save {
  background: linear-gradient(135deg, #FF9F5A 0%, #FFB86C 100%);
  color: white;
  box-shadow: 0 4px 12px rgba(255, 159, 90, 0.3);
}

.btn-save:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(255, 159, 90, 0.4);
}
</style>
