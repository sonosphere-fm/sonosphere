import { Component, type ErrorInfo, type ReactNode } from "react";
import { isStaleBuild, recoverAsset } from "./asset-recovery";
import { t } from "./i18n";
import { captureRenderError } from "./reporting";

const RECOVERY_GAP = 5_000;

export class AppErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  private recoveredAt = -Infinity;

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (isStaleBuild(error)) {
      recoverAsset();
      return;
    }
    // A translator can replace text nodes behind React's back. Rebuild the tree, unless that just failed.
    if (
      Date.now() - this.recoveredAt > RECOVERY_GAP &&
      error instanceof DOMException &&
      error.name === "NotFoundError" &&
      /removeChild|node to be removed is not a child/i.test(error.message)
    ) {
      this.recoveredAt = Date.now();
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
