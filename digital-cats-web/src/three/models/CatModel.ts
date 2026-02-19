/**
 * 猫咪模型管理 - 负责加载、管理和控制猫咪 3D 模型
 * 如果没有 GLB 模型，会创建一个程序化生成的可爱猫咪
 */
import * as THREE from 'three'
import { modelLoader } from './ModelLoader'
import type { CatGLTF } from '@/types/three'
import type { AnimationState, EmotionType, CatConfig } from '@/types'

const DEFAULT_CAT_CONFIG: CatConfig = {
  name: '小橘',
  modelPath: '/models/cat/cat.glb',
  scale: 1,
  position: { x: 0, y: 0, z: 0 },
}

function resolveDefaultFacingYaw(modelPath: string): number {
  // 当前默认橘猫模型侧身朝右，修正为朝向镜头
  if (modelPath === '/models/cat/cat.glb') {
    return -Math.PI / 2
  }

  return 0
}

export class CatModel {
  private model: THREE.Group | null = null
  private gltf: CatGLTF | null = null
  private proceduralFallback: boolean = false
  private mixer: THREE.AnimationMixer | null = null
  private currentAction: THREE.AnimationAction | null = null
  private config: CatConfig

  // Morph targets 相关
  private morphTargetMeshes: (THREE.SkinnedMesh | THREE.Mesh)[] = []
  private morphTargets?: CatGLTF['morphTargets']

  // 状态
  private currentState: AnimationState = 'idle'

  // 动画动作缓存
  private actions: Map<string, THREE.AnimationAction> = new Map()

  // 嘴型控制
  private mouthOpenAmount: number = 0
  private targetMouthOpen: number = 0

  // 程序化猫咪的部件（用于动画）
  private proceduralParts: {
    body: THREE.Mesh | null
    head: THREE.Mesh | null
    leftEar: THREE.Mesh | null
    rightEar: THREE.Mesh | null
    tail: THREE.Mesh | null
    mouth: THREE.Mesh | null
  } = {
    body: null,
    head: null,
    leftEar: null,
    rightEar: null,
    tail: null,
    mouth: null,
  }

  // 动画时间
  private animationTime: number = 0

  constructor(config: Partial<CatConfig> = {}) {
    this.config = { ...DEFAULT_CAT_CONFIG, ...config }
  }

  /**
   * 加载猫咪模型
   */
  async load(onProgress?: (progress: { percentage: number }) => void): Promise<THREE.Group> {
    try {
      // 尝试加载 GLB 模型
      this.gltf = await modelLoader.loadGLTF(
        this.config.modelPath,
        (progress) => {
          onProgress?.({ percentage: progress.percentage })
        }
      )

      this.model = this.gltf.scene
      this.proceduralFallback = false

      // 归一化模型（统一缩放并居中到地面），避免不同来源 GLB 因坐标/尺寸差异不可见
      this.normalizeLoadedModel(this.model)

      // 应用配置（作为归一化后的增量）
      this.model.scale.multiplyScalar(this.config.scale)
      this.model.position.add(
        new THREE.Vector3(
          this.config.position.x,
          this.config.position.y,
          this.config.position.z
        )
      )
      this.model.rotation.y += resolveDefaultFacingYaw(this.config.modelPath)

      // 设置阴影
      modelLoader.setupModelShadows(this.model)

      // 初始化动画混合器
      if (this.gltf.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(this.model)

        // 缓存所有动画动作
        this.gltf.animations.forEach((clip) => {
          const action = this.mixer!.clipAction(clip)
          this.actions.set(clip.name, action)
        })
      }

      // 提取 morph target meshes
      this.extractMorphTargetMeshes()

      // 保存 morph targets 信息
      this.morphTargets = this.gltf.morphTargets

      return this.model
    } catch (error) {
      console.warn('GLB 模型加载失败，使用程序化生成的猫咪:', error)

      // 创建程序化猫咪
      this.model = this.createProceduralCat()
      this.proceduralFallback = true
      onProgress?.({ percentage: 100 })

      return this.model
    }
  }

  /**
   * 统一模型尺寸与位置，确保在当前相机参数下可见
   */
  private normalizeLoadedModel(model: THREE.Group): void {
    const box = new THREE.Box3().setFromObject(model)
    if (box.isEmpty()) {
      return
    }

    const size = new THREE.Vector3()
    box.getSize(size)

    const maxDimension = Math.max(size.x, size.y, size.z)
    if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
      return
    }

    // 目标最大尺寸约 1.8，和场景相机/地面配置匹配
    const targetMaxDimension = 1.8
    const normalizeScale = targetMaxDimension / maxDimension
    model.scale.multiplyScalar(normalizeScale)

    const normalizedBox = new THREE.Box3().setFromObject(model)
    const center = new THREE.Vector3()
    normalizedBox.getCenter(center)

    // 居中并落地
    model.position.x -= center.x
    model.position.z -= center.z
    model.position.y -= normalizedBox.min.y
  }

  /**
   * 创建程序化猫咪
   */
  private createProceduralCat(): THREE.Group {
    const cat = new THREE.Group()

    // 材质
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0xFFB86C,  // 橘猫色
      roughness: 0.8,
      metalness: 0.1,
    })

    const whiteMaterial = new THREE.MeshStandardMaterial({
      color: 0xFFFBF0,  // 白色
      roughness: 0.9,
      metalness: 0,
    })

    const pinkMaterial = new THREE.MeshStandardMaterial({
      color: 0xFFB8C0,  // 粉色（鼻子、嘴巴）
      roughness: 0.7,
      metalness: 0,
    })

    const eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0x2D2538,  // 深色眼睛
      roughness: 0.3,
      metalness: 0.2,
    })

    // 身体
    const bodyGeometry = new THREE.SphereGeometry(0.5, 32, 24)
    bodyGeometry.scale(1, 0.85, 0.8)
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial)
    body.position.y = 0.5
    body.castShadow = true
    body.receiveShadow = true
    cat.add(body)
    this.proceduralParts.body = body

    // 头部
    const headGeometry = new THREE.SphereGeometry(0.4, 32, 24)
    headGeometry.scale(1, 0.9, 0.85)
    const head = new THREE.Mesh(headGeometry, bodyMaterial)
    head.position.y = 1.2
    head.position.z = 0.1
    head.castShadow = true
    head.receiveShadow = true
    cat.add(head)
    this.proceduralParts.head = head

    // 左耳
    const earGeometry = new THREE.ConeGeometry(0.12, 0.25, 4)
    const leftEar = new THREE.Mesh(earGeometry, bodyMaterial)
    leftEar.position.set(-0.2, 1.55, 0)
    leftEar.rotation.z = 0.2
    leftEar.castShadow = true
    cat.add(leftEar)
    this.proceduralParts.leftEar = leftEar

    // 右耳
    const rightEar = new THREE.Mesh(earGeometry, bodyMaterial)
    rightEar.position.set(0.2, 1.55, 0)
    rightEar.rotation.z = -0.2
    rightEar.castShadow = true
    cat.add(rightEar)
    this.proceduralParts.rightEar = rightEar

    // 耳朵内部（粉色）
    const innerEarGeometry = new THREE.ConeGeometry(0.06, 0.15, 4)
    const leftInnerEar = new THREE.Mesh(innerEarGeometry, pinkMaterial)
    leftInnerEar.position.set(-0.2, 1.52, 0.03)
    leftInnerEar.rotation.z = 0.2
    cat.add(leftInnerEar)

    const rightInnerEar = new THREE.Mesh(innerEarGeometry, pinkMaterial)
    rightInnerEar.position.set(0.2, 1.52, 0.03)
    rightInnerEar.rotation.z = -0.2
    cat.add(rightInnerEar)

    // 眼睛 - 修正 z 坐标确保在头部外面（头部最前端约 z=0.44）
    const eyeGeometry = new THREE.SphereGeometry(0.08, 16, 12)
    eyeGeometry.scale(1, 1.3, 0.5)

    const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial)
    leftEye.position.set(-0.12, 1.25, 0.48)
    cat.add(leftEye)

    const rightEye = new THREE.Mesh(eyeGeometry, eyeMaterial)
    rightEye.position.set(0.12, 1.25, 0.48)
    cat.add(rightEye)

    // 眼睛高光
    const highlightGeometry = new THREE.SphereGeometry(0.025, 8, 8)
    const highlightMaterial = new THREE.MeshBasicMaterial({ color: 0xFFFFFF })

    const leftHighlight = new THREE.Mesh(highlightGeometry, highlightMaterial)
    leftHighlight.position.set(-0.1, 1.27, 0.54)
    cat.add(leftHighlight)

    const rightHighlight = new THREE.Mesh(highlightGeometry, highlightMaterial)
    rightHighlight.position.set(0.14, 1.27, 0.54)
    cat.add(rightHighlight)

    // 鼻子
    const noseGeometry = new THREE.SphereGeometry(0.04, 8, 8)
    noseGeometry.scale(1.2, 0.8, 0.8)
    const nose = new THREE.Mesh(noseGeometry, pinkMaterial)
    nose.position.set(0, 1.1, 0.5)
    cat.add(nose)

    // 嘴巴
    const mouthGeometry = new THREE.SphereGeometry(0.03, 8, 8)
    mouthGeometry.scale(1.5, 0.5, 0.3)
    const mouth = new THREE.Mesh(mouthGeometry, pinkMaterial)
    mouth.position.set(0, 1.02, 0.5)
    mouth.visible = false  // 默认隐藏，说话时显示
    cat.add(mouth)
    this.proceduralParts.mouth = mouth

    // 胡须
    const whiskerMaterial = new THREE.LineBasicMaterial({ color: 0x8B7355 })

    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 3; i++) {
        const y = 1.08 + (i - 1) * 0.03
        const points = [
          new THREE.Vector3(side * 0.08, y, 0.48),
          new THREE.Vector3(side * 0.28, y + (i - 1) * 0.02, 0.42),
        ]
        const geometry = new THREE.BufferGeometry().setFromPoints(points)
        const whisker = new THREE.Line(geometry, whiskerMaterial)
        cat.add(whisker)
      }
    }

    // 前爪
    const pawGeometry = new THREE.SphereGeometry(0.1, 16, 12)
    pawGeometry.scale(1, 0.6, 1.2)

    const leftPaw = new THREE.Mesh(pawGeometry, bodyMaterial)
    leftPaw.position.set(-0.25, 0.1, 0.2)
    leftPaw.castShadow = true
    cat.add(leftPaw)

    const rightPaw = new THREE.Mesh(pawGeometry, bodyMaterial)
    rightPaw.position.set(0.25, 0.1, 0.2)
    rightPaw.castShadow = true
    cat.add(rightPaw)

    // 尾巴
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.5, -0.4),
      new THREE.Vector3(0, 0.7, -0.6),
      new THREE.Vector3(0.1, 0.9, -0.7),
      new THREE.Vector3(0.2, 1.1, -0.6),
    ])

    const tailGeometry = new THREE.TubeGeometry(tailCurve, 20, 0.06, 8, false)
    const tail = new THREE.Mesh(tailGeometry, bodyMaterial)
    tail.castShadow = true
    cat.add(tail)
    this.proceduralParts.tail = tail

    // 胸前白毛
    const chestGeometry = new THREE.SphereGeometry(0.25, 16, 12)
    chestGeometry.scale(0.8, 1, 0.5)
    const chest = new THREE.Mesh(chestGeometry, whiteMaterial)
    chest.position.set(0, 0.55, 0.35)
    cat.add(chest)

    // 应用配置
    cat.scale.setScalar(this.config.scale)
    cat.position.set(
      this.config.position.x,
      this.config.position.y,
      this.config.position.z
    )

    return cat
  }

  /**
   * 提取包含 morph targets 的 meshes
   */
  private extractMorphTargetMeshes(): void {
    if (!this.model) return

    this.morphTargetMeshes = []
    this.model.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh || child instanceof THREE.Mesh) {
        const mesh = child as THREE.SkinnedMesh | THREE.Mesh
        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          this.morphTargetMeshes.push(mesh)
        }
      }
    })
  }

  /**
   * 播放动画
   */
  playAnimation(name: string, fadeDuration: number = 0.3): void {
    const action = this.actions.get(name)
    if (!action || !this.mixer) return

    if (this.currentAction && this.currentAction !== action) {
      this.currentAction.fadeOut(fadeDuration)
    }

    action.reset()
    action.fadeIn(fadeDuration)
    action.play()

    this.currentAction = action
  }

  /**
   * 播放待机动画
   */
  playIdleAnimation(): void {
    const idleAction = this.actions.get('Idle') || this.actions.get('idle')
    if (idleAction) {
      this.playAnimation(idleAction.getClip().name, 0.5)
    } else if (this.actions.size > 0) {
      const firstName = Array.from(this.actions.keys())[0]
      if (firstName) {
        this.playAnimation(firstName, 0.5)
      }
    }
    // 程序化猫咪不需要额外动画
  }

  /**
   * 设置嘴型开合度
   */
  setMouthOpen(amount: number): void {
    this.targetMouthOpen = Math.max(0, Math.min(1, amount))
  }

  /**
   * 设置表情
   */
  setEmotion(emotion: EmotionType): void {
    this.applyEmotion(emotion)
  }

  /**
   * 应用表情
   */
  private applyEmotion(emotion: EmotionType): void {
    // 对于程序化猫咪，通过调整部件来表现表情
    if (!this.gltf && this.proceduralParts.head) {
      const head = this.proceduralParts.head

      switch (emotion) {
        case 'happy':
          head.rotation.z = 0
          break
        case 'curious':
          head.rotation.z = 0.1
          break
        case 'sad':
          head.rotation.z = -0.05
          break
        case 'surprised':
          head.rotation.z = 0
          break
        default:
          head.rotation.z = 0
      }
    }

    // 对于 GLB 模型，应用 morph targets
    const emotionConfigs = {
      neutral: { smile: 0, browRaise: 0 },
      happy: { smile: 0.7, browRaise: 0.2 },
      curious: { smile: 0.1, browRaise: 0.6 },
      sad: { smile: -0.3, browRaise: -0.2 },
      angry: { smile: -0.5, browRaise: -0.4 },
      surprised: { smile: 0.1, browRaise: 0.8 },
    }

    const config = emotionConfigs[emotion] || emotionConfigs.neutral

    this.morphTargetMeshes.forEach((mesh) => {
      if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return

      const dict = mesh.morphTargetDictionary

      if (this.morphTargets?.mouthSmile !== undefined && this.morphTargets.mouthSmile >= 0) {
        const idx = dict[this.morphTargets.mouthSmile.toString()]
        if (idx !== undefined && mesh.morphTargetInfluences) {
          mesh.morphTargetInfluences[idx] = Math.max(0, config.smile)
        }
      }

      if (this.morphTargets?.eyebrowRaise !== undefined && this.morphTargets.eyebrowRaise >= 0) {
        const idx = dict[this.morphTargets.eyebrowRaise.toString()]
        if (idx !== undefined && mesh.morphTargetInfluences) {
          mesh.morphTargetInfluences[idx] = Math.max(0, config.browRaise)
        }
      }
    })
  }

  /**
   * 更新（每帧调用）
   */
  update(delta: number): void {
    // 更新动画混合器
    if (this.mixer) {
      this.mixer.update(delta)
    }

    // 程序化动画
    this.animationTime += delta

    // 平滑过渡嘴型
    this.mouthOpenAmount += (this.targetMouthOpen - this.mouthOpenAmount) * 0.3

    // 应用嘴型
    this.applyMouthOpen(this.mouthOpenAmount)

    // 程序化猫咪的呼吸和微动动画
    if (!this.gltf) {
      this.updateProceduralAnimation()
    }
  }

  /**
   * 更新程序化动画
   */
  private updateProceduralAnimation(): void {
    const t = this.animationTime

    // 呼吸动画
    if (this.proceduralParts.body) {
      this.proceduralParts.body.scale.y = 0.85 + Math.sin(t * 2) * 0.02
    }

    // 耳朵微动
    if (this.proceduralParts.leftEar) {
      this.proceduralParts.leftEar.rotation.z = 0.2 + Math.sin(t * 3) * 0.05
    }
    if (this.proceduralParts.rightEar) {
      this.proceduralParts.rightEar.rotation.z = -0.2 - Math.sin(t * 3 + 0.5) * 0.05
    }

    // 尾巴摇摆
    if (this.proceduralParts.tail) {
      this.proceduralParts.tail.rotation.y = Math.sin(t * 2) * 0.3
    }

    // 说话时头部微动
    if (this.currentState === 'speaking' && this.proceduralParts.head) {
      this.proceduralParts.head.rotation.y = Math.sin(t * 8) * 0.05
    }
  }

  /**
   * 应用嘴型开合
   */
  private applyMouthOpen(amount: number): void {
    // 对于程序化猫咪，显示/隐藏嘴巴
    if (!this.gltf && this.proceduralParts.mouth) {
      this.proceduralParts.mouth.visible = amount > 0.1
      this.proceduralParts.mouth.scale.setScalar(0.5 + amount * 1.5)
    }

    // 对于 GLB 模型
    if (this.morphTargets?.mouthOpen === undefined || this.morphTargets.mouthOpen < 0) return
    const mouthOpenIndex = this.morphTargets.mouthOpen

    this.morphTargetMeshes.forEach((mesh) => {
      if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return

      const dict = mesh.morphTargetDictionary
      const idx = dict[mouthOpenIndex.toString()]

      if (idx !== undefined && mesh.morphTargetInfluences) {
        mesh.morphTargetInfluences[idx] = amount
      }
    })
  }

  /**
   * 设置动画状态
   */
  setState(state: AnimationState): void {
    if (this.currentState === state) return

    this.currentState = state

    switch (state) {
      case 'idle':
        this.playIdleAnimation()
        break
      case 'listening':
        // 可以添加倾听动画
        break
      case 'thinking':
        // 可以添加思考动画
        break
      case 'speaking':
        // 说话时嘴型由音频驱动
        break
    }
  }

  /**
   * 获取模型
   */
  getModel(): THREE.Group | null {
    return this.model
  }

  /**
   * 获取当前状态
   */
  getState(): AnimationState {
    return this.currentState
  }

  /**
   * 获取可用动画列表
   */
  getAvailableAnimations(): string[] {
    return Array.from(this.actions.keys())
  }

  isUsingProceduralFallback(): boolean {
    return this.proceduralFallback
  }

  /**
   * 销毁
   */
  dispose(): void {
    if (this.mixer) {
      this.mixer.stopAllAction()
      this.mixer = null
    }

    if (this.model) {
      this.model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose()
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose())
          } else {
            child.material.dispose()
          }
        }
      })
      this.model = null
    }

    this.actions.clear()
    this.morphTargetMeshes = []
    this.proceduralFallback = false
    this.proceduralParts = {
      body: null,
      head: null,
      leftEar: null,
      rightEar: null,
      tail: null,
      mouth: null,
    }
  }
}
