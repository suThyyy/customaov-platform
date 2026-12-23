import { registerSceneView } from '../sceneRegistry'
import { collectSceneImageUrls } from './heroStage'
import { SceneView } from './SceneView'

export function registerScenes(): void {
  registerSceneView(SceneView)
}

export { collectSceneImageUrls, SceneView }
