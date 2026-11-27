export type Task = { id: string; label: string; startedAt: number }
export type Project = { branch: string; dirty: number; files: string[] }

declare module 'claude-code' {
  interface PluginState {
    'jelly-design-mod': {
      frame: number
      tasks: Task[]
      project: Project | null
      lastResult: string | null
      isHidden: boolean
    }
  }
}
