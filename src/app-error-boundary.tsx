import { Component, type ErrorInfo, type ReactNode } from "react";
import { isStaleBuild, recoverAsset } from "./asset-recovery";
import { t } from "./i18n";
import { captureRenderError } from "./reporting";

export class AppErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  private retriedRemoval = false;

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (isStaleBuild(error)) {
      recoverAsset();
      return;
    }
    // A translator can replace text nodes behind React's back. Rebuild the tree once after teardown.
    if (
      !this.retriedRemoval &&
      error instanceof DOMException &&
      error.name === "NotFoundError" &&
      /removeChild|node to be removed is not a child/i.test(error.message)
    ) {
      this.retriedRemoval = true;
      this.setState({ failed: false });
      return;
    }
    captureRenderError(error, info);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div style={{ padding: 24 }}>
        <p>{t("common.somethingWrong")}</p>
        <button type="button" onClick={() => this.setState({ failed: false })}>
          {t("common.tryAgain")}
        </button>
      </div>
    );
  }
}
