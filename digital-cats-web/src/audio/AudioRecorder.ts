/**
 * 音频录制器 - 使用 Web Audio API 录制麦克风音频
 */
export interface RecordingOptions {
  sampleRate?: number
  channelCount?: number
  mimeType?: string
}

const DEFAULT_OPTIONS: RecordingOptions = {
  sampleRate: 16000,  // GLM-5 ASR 支持的采样率
  channelCount: 1,    // 单声道
  mimeType: 'audio/webm',
}

export class AudioRecorder {
  private audioContext: AudioContext | null = null
  private mediaStream: MediaStream | null = null
  private mediaRecorder: MediaRecorder | null = null
  private audioChunks: Blob[] = []
  private isRecording: boolean = false
  private analyser: AnalyserNode | null = null
  private options: RecordingOptions

  // 音量回调
  private onVolumeChange: ((volume: number) => void) | null = null
  private volumeCheckInterval: number | null = null

  constructor(options: Partial<RecordingOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options }
  }

  /**
   * 请求麦克风权限
   */
  async requestPermission(): Promise<boolean> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: this.options.sampleRate,
          channelCount: this.options.channelCount,
          echoCancellation: true,
          noiseSuppression: true,
        },
      })

      // 立即释放，只用于权限检查
      stream.getTracks().forEach(track => track.stop())
      return true
    } catch (error) {
      console.error('麦克风权限请求失败:', error)
      return false
    }
  }

  /**
   * 开始录音
   */
  async start(): Promise<void> {
    if (this.isRecording) return

    try {
      // 获取麦克风流
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: this.options.sampleRate,
          channelCount: this.options.channelCount,
          echoCancellation: true,
          noiseSuppression: true,
        },
      })

      // 创建音频上下文
      this.audioContext = new AudioContext({
        sampleRate: this.options.sampleRate,
      })

      // 创建分析器
      const source = this.audioContext.createMediaStreamSource(this.mediaStream)
      this.analyser = this.audioContext.createAnalyser()
      this.analyser.fftSize = 256
      source.connect(this.analyser)

      // 选择支持的 MIME 类型
      const mimeType = this.getSupportedMimeType()

      // 创建 MediaRecorder
      this.mediaRecorder = new MediaRecorder(this.mediaStream, {
        mimeType,
      })

      this.audioChunks = []

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data)
        }
      }

      this.mediaRecorder.start(100)  // 每 100ms 收集一次数据
      this.isRecording = true

      // 开始监听音量
      this.startVolumeMonitoring()
    } catch (error) {
      console.error('开始录音失败:', error)
      throw error
    }
  }

  /**
   * 停止录音
   */
  async stop(): Promise<Blob> {
    if (!this.isRecording || !this.mediaRecorder) {
      throw new Error('没有正在进行的录音')
    }

    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error('MediaRecorder 不存在'))
        return
      }

      this.mediaRecorder.onstop = () => {
        const audioBlob = new Blob(this.audioChunks, {
          type: this.options.mimeType,
        })

        this.cleanup()
        resolve(audioBlob)
      }

      this.mediaRecorder.onerror = (event) => {
        this.cleanup()
        reject(new Error(`录音错误: ${event}`))
      }

      this.mediaRecorder.stop()
      this.isRecording = false
    })
  }

  /**
   * 取消录音
   */
  cancel(): void {
    if (!this.isRecording) return

    if (this.mediaRecorder) {
      this.mediaRecorder.stop()
    }

    this.audioChunks = []
    this.cleanup()
    this.isRecording = false
  }

  /**
   * 设置音量变化回调
   */
  setVolumeCallback(callback: (volume: number) => void): void {
    this.onVolumeChange = callback
  }

  /**
   * 开始监听音量
   */
  private startVolumeMonitoring(): void {
    if (!this.analyser) return

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount)

    const checkVolume = () => {
      if (!this.isRecording || !this.analyser) return

      this.analyser.getByteFrequencyData(dataArray)

      // 计算平均音量
      let sum = 0
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i] ?? 0
      }
      const average = sum / dataArray.length
      const normalizedVolume = average / 255  // 归一化到 0-1

      this.onVolumeChange?.(normalizedVolume)

      this.volumeCheckInterval = window.requestAnimationFrame(checkVolume)
    }

    checkVolume()
  }

  /**
   * 获取支持的 MIME 类型
   */
  private getSupportedMimeType(): string {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ]

    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type
      }
    }

    return 'audio/webm'
  }

  /**
   * 清理资源
   */
  private cleanup(): void {
    // 停止音量监听
    if (this.volumeCheckInterval) {
      cancelAnimationFrame(this.volumeCheckInterval)
      this.volumeCheckInterval = null
    }

    // 停止所有音轨
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop())
      this.mediaStream = null
    }

    // 关闭音频上下文
    if (this.audioContext) {
      this.audioContext.close()
      this.audioContext = null
    }

    this.analyser = null
    this.mediaRecorder = null
  }

  /**
   * 是否正在录音
   */
  getIsRecording(): boolean {
    return this.isRecording
  }

  /**
   * 销毁
   */
  dispose(): void {
    this.cancel()
    this.cleanup()
  }
}
