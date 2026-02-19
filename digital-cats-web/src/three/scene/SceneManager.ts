/**
 * 场景管理器 - 负责场景初始化、渲染循环
 */
import * as THREE from 'three'
import type { SceneConfig } from '@/types'

const DEFAULT_CONFIG: SceneConfig = {
  backgroundColor: 0xFFFBF0,  // 温暖奶油色
  ambientLightColor: 0xFFF5E6,
  ambientLightIntensity: 0.6,
  mainLightColor: 0xFFE4C4,
  mainLightIntensity: 1.2,
  enableParticles: true,
  enableShadows: true,
}

export class SceneManager {
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private renderer: THREE.WebGLRenderer
  private animationFrameId: number | null = null
  private clock: THREE.Clock
  private updateCallbacks: Set<(delta: number) => void> = new Set()
  private config: SceneConfig
  private resizeHandler: (() => void) | null = null

  constructor(container: HTMLElement, config: Partial<SceneConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.clock = new THREE.Clock()

    // 初始化场景
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(this.config.backgroundColor)

    // 添加雾效，增加深度感
    this.scene.fog = new THREE.Fog(this.config.backgroundColor, 5, 20)

    // 初始化相机
    this.camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.1,
      100
    )
    this.camera.position.set(0, 1.5, 4)
    this.camera.lookAt(0, 0.8, 0)

    // 初始化渲染器
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = this.config.enableShadows
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.2

    container.appendChild(this.renderer.domElement)

    // 设置灯光
    this.setupLights()

    // 添加环境元素
    this.setupEnvironment()

    // 监听窗口大小变化
    this.resizeHandler = () => this.handleResize(container)
    window.addEventListener('resize', this.resizeHandler)
  }

  private setupLights(): void {
    // 环境光 - 柔和的暖色
    const ambientLight = new THREE.AmbientLight(
      this.config.ambientLightColor,
      this.config.ambientLightIntensity
    )
    this.scene.add(ambientLight)

    // 主光源 - 模拟阳光
    const mainLight = new THREE.DirectionalLight(
      this.config.mainLightColor,
      this.config.mainLightIntensity
    )
    mainLight.position.set(3, 5, 2)
    mainLight.castShadow = true
    mainLight.shadow.mapSize.width = 2048
    mainLight.shadow.mapSize.height = 2048
    mainLight.shadow.camera.near = 0.1
    mainLight.shadow.camera.far = 15
    mainLight.shadow.camera.left = -5
    mainLight.shadow.camera.right = 5
    mainLight.shadow.camera.top = 5
    mainLight.shadow.camera.bottom = -5
    mainLight.shadow.bias = -0.0001
    this.scene.add(mainLight)

    // 补光 - 从侧面
    const fillLight = new THREE.DirectionalLight(0xFFE8D6, 0.4)
    fillLight.position.set(-2, 3, 1)
    this.scene.add(fillLight)

    // 背光 - 勾勒轮廓
    const backLight = new THREE.DirectionalLight(0xFFD4B8, 0.3)
    backLight.position.set(0, 2, -3)
    this.scene.add(backLight)

    // 地面反射光
    const groundLight = new THREE.HemisphereLight(0xFFE4C4, 0xD4B896, 0.3)
    this.scene.add(groundLight)
  }

  private setupEnvironment(): void {
    // 地面
    const groundGeometry = new THREE.CircleGeometry(8, 64)
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0xF5E6D3,
      roughness: 0.8,
      metalness: 0.1,
    })
    const ground = new THREE.Mesh(groundGeometry, groundMaterial)
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.01
    ground.receiveShadow = true
    this.scene.add(ground)

    // 装饰性地毯
    const rugGeometry = new THREE.CircleGeometry(1.5, 48)
    const rugMaterial = new THREE.MeshStandardMaterial({
      color: 0xE8D4C0,
      roughness: 0.9,
      metalness: 0,
    })
    const rug = new THREE.Mesh(rugGeometry, rugMaterial)
    rug.rotation.x = -Math.PI / 2
    rug.position.y = 0
    rug.receiveShadow = true
    this.scene.add(rug)
  }

  private handleResize(container: HTMLElement): void {
    const width = container.clientWidth
    const height = container.clientHeight

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
  }

  // 添加更新回调
  addUpdateCallback(callback: (delta: number) => void): void {
    this.updateCallbacks.add(callback)
  }

  // 移除更新回调
  removeUpdateCallback(callback: (delta: number) => void): void {
    this.updateCallbacks.delete(callback)
  }

  // 开始渲染循环
  start(): void {
    if (this.animationFrameId !== null) return

    const animate = () => {
      this.animationFrameId = requestAnimationFrame(animate)
      const delta = this.clock.getDelta()

      // 执行所有更新回调
      this.updateCallbacks.forEach(callback => callback(delta))

      this.renderer.render(this.scene, this.camera)
    }

    animate()
  }

  // 停止渲染循环
  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId)
      this.animationFrameId = null
    }
  }

  // 获取场景
  getScene(): THREE.Scene {
    return this.scene
  }

  // 获取相机
  getCamera(): THREE.PerspectiveCamera {
    return this.camera
  }

  // 获取渲染器
  getRenderer(): THREE.WebGLRenderer {
    return this.renderer
  }

  // 添加对象到场景
  addToScene(object: THREE.Object3D): void {
    this.scene.add(object)
  }

  // 从场景移除对象
  removeFromScene(object: THREE.Object3D): void {
    this.scene.remove(object)
  }

  // 销毁
  dispose(): void {
    this.stop()
    this.renderer.dispose()
    this.scene.clear()
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler)
      this.resizeHandler = null
    }
  }
}
