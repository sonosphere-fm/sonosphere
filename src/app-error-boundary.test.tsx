import { expect, mock, setSystemTime, test } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const report = mock(() => {});
mock.module("./reporting", () => ({ captureRenderError: report }));
const { AppErrorBoundary } = await import("./app-error-boundary");

test("a replaced text node recovers, and falls back to manual retry when it breaks again at once", async () => {
  const { window } = new JSDOM('<div id="root"></div>');
  const globals = {
    window,
    document: window.document,
    DOMException: window.DOMException,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const saved = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const container = window.document.getElementById("root")!;
  const root = createRoot(container, { onCaughtError: () => {} });
  const render = (show: boolean) =>
    act(async () =>
      root.render(
        <AppErrorBoundary>
          <p>
            {show && "Old"}
            <span>Current</span>
          </p>
        </AppErrorBoundary>
      )
    );
  const replaceText = async () => {
    await render(true);
    container.querySelector("p")!.firstChild!.replaceWith(window.document.createElement("font"));
    await render(false);
  };
  try {
    await replaceText();
    expect(container.textContent).toBe("Current");
    expect(report).not.toHaveBeenCalled();
    await replaceText();
    expect(report).toHaveBeenCalledTimes(1);
    await act(async () => container.querySelector("button")!.click());
    expect(container.textContent).toBe("Current");
    setSystemTime(Date.now() + 60_000);
    await replaceText();
    expect(container.textContent).toBe("Current");
    expect(report).toHaveBeenCalledTimes(1);
  } finally {
    setSystemTime();
    await act(async () => root.unmount());
    window.close();
    for (const key of Object.keys(globals)) {
      const old = saved[key as keyof typeof saved];
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
