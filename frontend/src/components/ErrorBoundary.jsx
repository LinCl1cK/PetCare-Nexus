import { Component } from "react";

/**
 * Catches render/lifecycle errors anywhere below it and shows a branded recovery card.
 * It sits above <BrowserRouter> in main.jsx, so navigation uses window.location, not router hooks.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error:", error, info?.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7F2] px-4 py-8">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-[#164A41]/15 bg-[#FFFFFF] p-6 text-center shadow-sm sm:p-8"
        >
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#164A41]">
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
              <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
            </svg>
          </div>
          <p className="text-sm font-semibold tracking-tight text-[#164A41]">PetCare Nexus</p>
          <h1 className="mt-1 text-2xl font-bold text-[#164A41]">Something went wrong</h1>
          <p className="mt-2 text-sm text-[#164A41]/70">
            We hit an unexpected problem while showing this page. Your data is safe. Reloading usually fixes it.
          </p>
          {import.meta.env.DEV && error?.message && (
            <pre className="mt-4 max-h-32 overflow-auto rounded-lg bg-[#F7F7F2] p-3 text-left text-xs text-[#164A41]/80">
              {String(error.message)}
            </pre>
          )}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#164A41] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#164A41]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A41] focus-visible:ring-offset-2"
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => window.location.assign("/clinics")}
              className="rounded-lg border border-[#164A41] bg-[#FFFFFF] px-5 py-2.5 text-sm font-semibold text-[#164A41] transition hover:bg-[#F7F7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A41] focus-visible:ring-offset-2"
            >
              Go to Clinics
            </button>
          </div>
        </div>
      </div>
    );
  }
}
