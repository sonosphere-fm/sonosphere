import { afterEach, beforeEach, expect, test } from "bun:test";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { lazyPage, loader, Suspense } from "./suspense";
import { setupDom, teardownDom } from "./ui/test-dom";

let root: Root;
let box: HTMLElement;

beforeEach(() => {
  const { document } = setupDom();
  box = document.getElementById("root")!;
  root = createRoot(box);
});

afterEach(async () => {
  await act(async () => root.unmount());
  teardownDom();
});

const code = (load: () => Promise<{ Page: () => string }>) => {
  const load_ = loader(load);
  return { load: load_, Page: lazyPage(load_, (m) => m.Page) };
};

test("renders code that has already loaded without the fallback", async () => {
  const { load, Page } = code(async () => ({ Page: () => "page" }));
  await load();
  let waited = false;
  const Waiting = () => ((waited = true), "waiting");
  await act(async () =>
    root.render(
      <Suspense fallback={<Waiting />}>
        <Page />
      </Suspense>
    )
  );
  expect(box.textContent).toBe("page");
  expect(waited).toBe(false);
});

test("shows content as soon as it arrives rather than after React's 300ms hold", async () => {
  Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", false);
  const { Page } = code(() => Bun.sleep(40).then(() => ({ Page: () => "page" })));
  root.render(
    <Suspense fallback="waiting">
      <Page />
    </Suspense>
  );
  await Bun.sleep(20);
  expect(box.textContent).toBe("waiting");
  await Bun.sleep(100);
  expect(box.textContent).toBe("page");
  Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
});
