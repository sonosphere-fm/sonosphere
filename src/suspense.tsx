import {
  createContext,
  createElement,
  Suspense as ReactSuspense,
  useContext,
  useReducer,
  type ComponentType,
  type SuspenseProps,
} from "react";

const WakeContext = createContext(() => {});

/** Tells the nearest boundary that what it is waiting for has arrived. */
export const useWake = () => useContext(WakeContext);

/**
 * React holds content back for 300ms after its fallback appears when it retries by itself. An ordinary update
 * is not held, so whatever suspends wakes its boundary as soon as it is ready.
 */
export function Suspense(props: SuspenseProps) {
  const [, wake] = useReducer((n: number) => n + 1, 0);
  return (
    <WakeContext value={wake}>
      <ReactSuspense {...props} />
    </WakeContext>
  );
}

type Loader<M> = (() => Promise<M>) & { ready: () => M | undefined };

/** Remembers a module once it loads, so a page using it can render at once. */
export function loader<M>(load: () => Promise<M>): Loader<M> {
  let ready: M | undefined;
  const run = async () => {
    ready = await load();
    return ready;
  };
  return Object.assign(run, { ready: () => ready });
}

/** Like `lazy`, but code that has already loaded renders without showing the fallback first. */
export function lazyPage<M, P extends object>(load: Loader<M>, pick: (module: M) => ComponentType<P>) {
  let failure: { error: unknown } | undefined;
  let request: Promise<void> | undefined;
  return function Page(props: P) {
    const wake = useWake();
    const module = load.ready();
    if (module) return createElement(pick(module), props);
    if (failure) throw failure.error;
    request ??= load().then(
      () => {},
      (error) => {
        failure = { error };
      }
    );
    void request.then(wake);
    throw request;
  };
}
