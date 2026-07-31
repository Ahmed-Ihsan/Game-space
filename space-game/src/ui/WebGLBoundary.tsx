import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  message: string | null
}

/**
 * Without this, a machine that cannot create a WebGL context just shows a blank
 * page. Catching the error lets us say why instead.
 */
export class WebGLBoundary extends Component<Props, State> {
  state: State = { message: null }

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? error.message : String(error) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('The 3D scene failed to start.', error, info.componentStack)
  }

  render() {
    if (this.state.message === null) return this.props.children
    return (
      <div className="fallback">
        <h1>This machine could not start the 3D view</h1>
        <p>The game needs a working WebGL context. Try enabling hardware acceleration or another browser.</p>
        <code>{this.state.message}</code>
      </div>
    )
  }
}
