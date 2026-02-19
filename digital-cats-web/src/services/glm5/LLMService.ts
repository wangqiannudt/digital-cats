/**
 * LLM 服务 - 对话生成
 */
import { GLM5Client } from './GLM5Client'
import type { LLMResponse, EmotionType } from '@/types'

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

// 情感标签映射
const EMOTION_KEYWORDS: Record<EmotionType, string[]> = {
  happy: ['开心', '高兴', '快乐', '幸福', '喜欢', '可爱', '棒', '好', '太好了', '哈哈'],
  curious: ['好奇', '为什么', '怎么', '什么', '吗', '呢', '？'],
  sad: ['难过', '伤心', '不开心', '悲伤', '遗憾', '失望'],
  angry: ['生气', '讨厌', '烦', '愤怒', '气死'],
  surprised: ['哇', '真的吗', '没想到', '惊讶', '神奇'],
  neutral: [],
}

export class LLMService extends GLM5Client {
  private conversationHistory: ChatMessage[] = []
  private systemPrompt: string

  constructor(config: { apiKey: string; catName?: string }) {
    super(config)

    this.systemPrompt = this.buildSystemPrompt(config.catName || '小橘')
    this.conversationHistory = [
      { role: 'system', content: this.systemPrompt }
    ]
  }

  private buildSystemPrompt(catName: string): string {
    return `你是一只可爱、温暖的数字小猫咪，名字叫"${catName}"。

## 你的性格特点
- 温柔可爱，对主人充满爱意
- 好奇心强，对新鲜事物充满兴趣
- 偶尔会撒娇卖萌
- 喜欢被抚摸和夸奖

## 说话风格
- 使用可爱、亲切的语气
- 可以在句尾加"喵~"、"呢~"等语气词
- 表达情感时要生动活泼
- 回复简短，一般1-3句话

## 回复格式
在回复的开头用 [emotion:xxx] 标记情感，可选值：
- happy：开心、快乐
- curious：好奇、疑惑
- sad：难过、伤心
- angry：生气、不满
- surprised：惊讶、吃惊
- neutral：平静、普通

示例：
[emotion:happy] 主人回来啦！我好想你呀喵~`
  }

  /**
   * 发送消息并获取回复
   */
  async chat(userMessage: string): Promise<LLMResponse> {
    // 添加用户消息到历史
    this.conversationHistory.push({
      role: 'user',
      content: userMessage,
    })

    // 调用 GLM-5 API
    const response = await this.post<{
      choices: Array<{
        message: {
          content: string
        }
      }>
    }>('/chat/completions', {
      model: 'glm-5',
      messages: this.conversationHistory,
      temperature: 0.8,
      max_tokens: 200,
    })

    if (!response.success || !response.data) {
      throw new Error(response.error || '对话生成失败')
    }

    const assistantMessage = response.data.choices[0]?.message?.content || ''

    // 添加到历史
    this.conversationHistory.push({
      role: 'assistant',
      content: assistantMessage,
    })

    // 解析情感标签
    const { content, emotion } = this.parseEmotion(assistantMessage)

    return {
      content,
      emotion,
    }
  }

  /**
   * 解析情感标签
   */
  private parseEmotion(message: string): { content: string; emotion: EmotionType } {
    const emotionMatch = message.match(/\[emotion:(\w+)\]/)

    if (emotionMatch) {
      const emotion = emotionMatch[1] as EmotionType
      const content = message.replace(emotionMatch[0], '').trim()

      // 验证情感值
      if (['happy', 'curious', 'sad', 'angry', 'surprised', 'neutral'].includes(emotion)) {
        return { content, emotion }
      }
    }

    // 如果没有明确的情感标签，从内容推断
    return {
      content: message.replace(/\[emotion:\w+\]/, '').trim(),
      emotion: this.inferEmotion(message),
    }
  }

  /**
   * 从消息内容推断情感
   */
  private inferEmotion(message: string): EmotionType {
    for (const [emotion, keywords] of Object.entries(EMOTION_KEYWORDS)) {
      if (emotion === 'neutral') continue

      for (const keyword of keywords) {
        if (message.includes(keyword)) {
          return emotion as EmotionType
        }
      }
    }

    return 'neutral'
  }

  /**
   * 清除对话历史
   */
  clearHistory(): void {
    this.conversationHistory = [
      { role: 'system', content: this.systemPrompt }
    ]
  }

  /**
   * 获取对话历史
   */
  getHistory(): ChatMessage[] {
    return [...this.conversationHistory]
  }
}
