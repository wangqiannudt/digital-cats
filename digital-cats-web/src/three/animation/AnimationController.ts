/**
 * 动画控制器 - 管理猫咪的动画状态机
 */
import type { AnimationState, EmotionType } from '@/types'
import { CatModel } from '../models/CatModel'

interface AnimationStateConfig {
  name: AnimationState
  animations: string[]
  loop: boolean
  speed: number
}

export class AnimationController {
  private catModel: CatModel
  private currentState: AnimationState = 'idle'
  private currentEmotion: EmotionType = 'neutral'
  private stateConfigs: Map<AnimationState, AnimationStateConfig>

  // 待机动作定时器
  private idleTimer: number = 0
  private nextIdleAction: number = 5  // 5秒后触发下一个待机动作

  constructor(catModel: CatModel) {
    this.catModel = catModel

    // 配置各状态的动画
    this.stateConfigs = new Map([
      ['idle', {
        name: 'idle',
        animations: ['Idle', 'idle', 'Stand', 'stand'],
        loop: true,
        speed: 1,
      }],
      ['listening', {
        name: 'listening',
        animations: ['Listen', 'listen', 'Idle', 'idle'],
        loop: true,
        speed: 1,
      }],
      ['thinking', {
        name: 'thinking',
        animations: ['Think', 'think', 'Idle', 'idle'],
        loop: true,
        speed: 0.8,
      }],
      ['speaking', {
        name: 'speaking',
        animations: ['Talk', 'talk', 'Speak', 'speak', 'Idle', 'idle'],
        loop: true,
        speed: 1,
      }],
    ])
  }

  /**
   * 切换到指定状态
   */
  setState(state: AnimationState): void {
    if (this.currentState === state) return

    this.currentState = state
    this.catModel.setState(state)

    // 播放对应的动画
    const config = this.stateConfigs.get(state)
    if (config) {
      this.playStateAnimation(config)
    }

    // 重置待机计时器
    this.idleTimer = 0
  }

  /**
   * 设置情感
   */
  setEmotion(emotion: EmotionType): void {
    if (this.currentEmotion === emotion) return

    this.currentEmotion = emotion
    this.catModel.setEmotion(emotion)

    // 某些情感可以触发特定动画
    this.triggerEmotionAnimation(emotion)
  }

  /**
   * 播放状态动画
   */
  private playStateAnimation(config: AnimationStateConfig): void {
    const availableAnimations = this.catModel.getAvailableAnimations()

    // 找到第一个匹配的动画
    for (const animName of config.animations) {
      if (availableAnimations.includes(animName)) {
        this.catModel.playAnimation(animName, 0.3)
        break
      }
    }
  }

  /**
   * 触发情感动画
   */
  private triggerEmotionAnimation(emotion: EmotionType): void {
    // 根据情感触发不同的动画效果
    switch (emotion) {
      case 'happy':
        // 可以触发摇尾巴等动画
        break
      case 'curious':
        // 可以触发歪头等动画
        break
      case 'surprised':
        // 可以触发后跳等动画
        break
    }
  }

  /**
   * 更新（每帧调用）
   */
  update(delta: number): void {
    // 更新待机行为
    if (this.currentState === 'idle') {
      this.updateIdleBehavior(delta)
    }
  }

  /**
   * 更新待机行为
   */
  private updateIdleBehavior(delta: number): void {
    this.idleTimer += delta

    // 周期性触发待机动作
    if (this.idleTimer >= this.nextIdleAction) {
      this.triggerIdleAction()
      this.idleTimer = 0
      // 随机 5-10 秒后下一个动作
      this.nextIdleAction = 5 + Math.random() * 5
    }
  }

  /**
   * 触发待机动作
   */
  private triggerIdleAction(): void {
    const availableAnimations = this.catModel.getAvailableAnimations()

    // 可能的待机动作
    const idleActions = ['Look', 'look', 'Stretch', 'stretch', 'Yawn', 'yawn', 'Blink', 'blink']

    for (const action of idleActions) {
      if (availableAnimations.includes(action)) {
        this.catModel.playAnimation(action, 0.3)
        break
      }
    }
  }

  /**
   * 获取当前状态
   */
  getState(): AnimationState {
    return this.currentState
  }

  /**
   * 获取当前情感
   */
  getEmotion(): EmotionType {
    return this.currentEmotion
  }
}
