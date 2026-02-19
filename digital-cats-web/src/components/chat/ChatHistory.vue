<script setup lang="ts">
/**
 * 对话历史组件
 */
import { ref, computed, nextTick, watch } from 'vue'
import { useConversationStore } from '@/stores/conversation'
import { useSettingsStore } from '@/stores/settings'

const conversationStore = useConversationStore()
const settingsStore = useSettingsStore()

// Refs
const messagesContainer = ref<HTMLElement | null>(null)

// 计算属性
const messages = computed(() => conversationStore.messages)
const catName = computed(() => settingsStore.settings.catName)

// 监听消息变化，自动滚动到底部
watch(
  () => conversationStore.messageCount,
  () => {
    nextTick(() => {
      scrollToBottom()
    })
  }
)

// 滚动到底部
function scrollToBottom() {
  if (messagesContainer.value) {
    messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
  }
}

// 格式化时间
function formatTime(timestamp: number): string {
  const date = new Date(timestamp)
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}
</script>

<template>
  <div class="chat-history" v-if="messages.length > 0">
    <div class="messages-container" ref="messagesContainer">
      <div
        v-for="message in messages"
        :key="message.id"
        class="message"
        :class="[`message-${message.role}`]"
      >
        <!-- 头像 -->
        <div class="avatar">
          <template v-if="message.role === 'assistant'">
            <span class="cat-avatar">🐱</span>
          </template>
          <template v-else>
            <span class="user-avatar">👤</span>
          </template>
        </div>

        <!-- 消息内容 -->
        <div class="message-content">
          <div class="message-header">
            <span class="sender-name">
              {{ message.role === 'assistant' ? catName : '我' }}
            </span>
            <span class="message-time">{{ formatTime(message.timestamp) }}</span>
          </div>
          <div class="message-text">{{ message.content }}</div>

          <!-- 情感标签 -->
          <div v-if="message.emotion && message.role === 'assistant'" class="emotion-tag">
            {{ message.emotion }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chat-history {
  width: 100%;
  max-height: 200px;
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(10px);
  border-radius: 16px;
  overflow: hidden;
}

.messages-container {
  padding: 16px;
  overflow-y: auto;
  max-height: 200px;
  scroll-behavior: smooth;
}

.messages-container::-webkit-scrollbar {
  width: 4px;
}

.messages-container::-webkit-scrollbar-track {
  background: transparent;
}

.messages-container::-webkit-scrollbar-thumb {
  background: #D4C4B0;
  border-radius: 2px;
}

.message {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.message:last-child {
  margin-bottom: 0;
}

.avatar {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}

.message-user .avatar {
  background: #E8F4F8;
}

.message-assistant .avatar {
  background: #FFF3E0;
}

.message-content {
  flex: 1;
  min-width: 0;
}

.message-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.sender-name {
  font-family: 'Nunito', sans-serif;
  font-weight: 600;
  font-size: 13px;
  color: #5A4A3A;
}

.message-time {
  font-family: 'Nunito', sans-serif;
  font-size: 11px;
  color: #A89888;
}

.message-text {
  font-family: 'Nunito', sans-serif;
  font-size: 14px;
  color: #3D3448;
  line-height: 1.5;
  word-wrap: break-word;
}

.emotion-tag {
  display: inline-block;
  margin-top: 6px;
  padding: 2px 8px;
  background: rgba(255, 159, 90, 0.15);
  border-radius: 10px;
  font-size: 11px;
  color: #FF9F5A;
  text-transform: capitalize;
}
</style>
