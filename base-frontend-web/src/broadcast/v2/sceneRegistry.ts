import type { ComponentType } from 'react'
import type { Presentation } from './contract'
import { ScenePlaceholder } from './ScenePlaceholder'

export interface SceneViewProps {
  presentation: Presentation
  elapsedMs: number
  remainingMs: number | null
  signalWeak?: boolean
}

export type SceneViewComponent = ComponentType<SceneViewProps>

let activeSceneView: SceneViewComponent = ScenePlaceholder

export function registerSceneView(view: SceneViewComponent): void {
  activeSceneView = view
}

export function resetSceneView(): void {
  activeSceneView = ScenePlaceholder
}

export function getSceneView(): SceneViewComponent {
  return activeSceneView
}
