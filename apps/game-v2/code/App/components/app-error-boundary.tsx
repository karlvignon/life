import { Component, type ErrorInfo, type ReactNode } from "react";

interface AppErrorBoundaryProps {
  /** Ce qui s'affiche à la place de l'interface tombée. */
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}

interface AppErrorBoundaryState {
  readonly hasError: boolean;
}

/**
 * Retient une erreur de rendu : l'interface tombée laisse place à un écran
 * qui le dit, au lieu d'une page vide. React n'offre cette frontière qu'à
 * un composant en classe : c'est la seule de l'interface.
 */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("The interface stopped on an error", error, info);
  }

  render(): ReactNode {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}
