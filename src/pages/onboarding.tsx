import { lazy, useLayoutEffect, useState, type ReactNode } from "react";
import { Suspense } from "../suspense";
import { Link, useSearchParams } from "react-router-dom";
import { t } from "../i18n";
import { TITLES, useAuth, useTitle } from "../lib";
import onboardingCss from "./onboarding/motion.css" with { type: "text" };
import { Stage, type Step } from "./onboarding/parts";
import { Sky, System } from "./onboarding/system";

const shellClass = [
  "ob fixed inset-x-0 bottom-0 z-[90] isolate overflow-hidden bg-(--ob-blue) text-white [font:400_16px/1.45_var(--font)]",
  "[--ob-blue:#2438d6] [--ob-sun:#ffcf33] [--ob-ink:#17150f] [--ob-paper:#fffdf7]",
  "[--ob-soft:rgb(255_255_255_/_0.78)] [--ob-subtle-ink:#45413a]",
  "[--ob-ease:cubic-bezier(0.65,0,0.25,1)] [--ob-out:cubic-bezier(0.2,0.8,0.2,1)]",
  "[--ob-spring:cubic-bezier(0.34,1.56,0.64,1)] [--ob-gutter:max(20px,calc((100vw_-_1180px)/2_+_20px))]",
  "[&_::selection]:bg-(--ob-sun) [&_::selection]:text-(--ob-ink)",
  "[&_:focus-visible]:[outline:2px_solid_var(--ob-sun)] [&_:focus-visible]:outline-offset-2",
].join(" ");

const Hello = lazy(() => import("./onboarding/hello"));
const Origin = lazy(() => import("./onboarding/origin"));
const ImportStep = lazy(() => import("./onboarding/import-step"));
const Scrobble = lazy(() => import("./onboarding/scrobble"));
const Connect = lazy(() => import("./onboarding/connect"));
const Done = lazy(() => import("./onboarding/done"));

function useHeaderBottom() {
  const [top, setTop] = useState(58);
  useLayoutEffect(() => {
    const header = document.querySelector(".site-header");
    if (!header) return;
    const measure = () => setTop(header.getBoundingClientRect().bottom);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(header);
    const root = document.documentElement;
    root.style.overflow = "hidden";
    root.style.scrollbarGutter = "auto";
    return () => {
      watch.disconnect();
      root.style.overflow = "";
      root.style.scrollbarGutter = "";
    };
  }, []);
  return top;
}

const ORDER: Record<"import" | "new", Step[]> = {
  import: ["hello", "origin", "import", "connect", "done"],
  new: ["hello", "origin", "scrobble", "connect", "done"],
};

export function Onboarding() {
  const { me } = useAuth();
  useTitle(TITLES.welcome);
  const top = useHeaderBottom();
  const [params] = useSearchParams();
  const [step, setStep] = useState<Step>(params.get("step") === "connect" ? "connect" : "hello");
  const [route, setRoute] = useState<"import" | "new">("new");
  const [leaving, setLeaving] = useState(false);
  const order = ORDER[route];

  const go = (next: Step) => {
    if (leaving) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(next);
      return;
    }
    setLeaving(true);
    window.setTimeout(() => {
      setStep(next);
      setLeaving(false);
    }, 360);
  };

  const choose = (r: "import" | "new") => {
    setRoute(r);
    go(r === "import" ? "import" : "scrobble");
  };

  const [importing, setImporting] = useState(false);
  const startImport = () => {
    setImporting(true);
    go("connect");
  };

  let content: ReactNode;
  switch (step) {
    case "hello":
      content = <Hello username={me?.username} onNext={() => go("origin")} />;
      break;
    case "origin":
      content = <Origin choose={choose} />;
      break;
    case "scrobble":
      content = <Scrobble onNext={() => go("connect")} />;
      break;
    case "connect":
      content = <Connect onNext={() => go("done")} />;
      break;
    case "done":
      content = <Done username={me?.username} importing={importing} />;
      break;
  }

  const at = order.indexOf(step);
  return (
    <div className={shellClass} data-step={step} style={{ top }}>
      <style href="onboarding" precedence="route">
        {onboardingCss}
      </style>
      <Sky />
      <System step={step} />
      {step !== "import" && (
        <Suspense
          key={step}
          fallback={
            <Stage leaving={leaving} step={step}>
              <p role="status">{t("common.loading")}</p>
            </Stage>
          }
        >
          <Stage leaving={leaving} step={step}>
            {content}
          </Stage>
        </Suspense>
      )}
      {(step === "import" || importing) && (
        <Suspense
          fallback={
            <Stage leaving={leaving} step={step}>
              <p role="status">{t("common.loading")}</p>
            </Stage>
          }
        >
          <ImportStep
            visible={step === "import"}
            leaving={leaving}
            emailConfirmed={!!me && (me.emailVerified || me.role !== "user")}
            onStart={startImport}
            onNext={() => go("connect")}
          />
        </Suspense>
      )}
      <nav
        className="ob-progress absolute bottom-7 left-1/2 flex -translate-x-1/2 gap-1.5"
        role="progressbar"
        aria-label={`${t("onboarding.progress")}: ${at + 1}/${order.length}`}
        aria-valuemin={1}
        aria-valuemax={order.length}
        aria-valuenow={at + 1}
      >
        {order.map((s, i) => (
          <span
            key={s}
            aria-hidden="true"
            className={`h-[3px] w-6 ${i === at ? "on bg-(--ob-sun)" : i < at ? "past bg-white/75" : "bg-white/30"}`}
          />
        ))}
      </nav>
      {step !== "done" && (
        <Link className="ob-skip absolute top-[18px] right-(--ob-gutter) text-[15px] text-white no-underline" to="/">
          {t("onboarding.skip")}
        </Link>
      )}
    </div>
  );
}
