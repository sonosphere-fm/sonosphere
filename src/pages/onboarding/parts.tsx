import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Arrow } from "../../icons";

export type Step = "hello" | "origin" | "import" | "scrobble" | "connect" | "done";

export const titleClass =
  "ob-title m-0 mb-3.5 text-balance text-inherit [font:700_clamp(34px,4vw,56px)/1.15_var(--display)] tracking-[-0.035em]";
export const ledeClass =
  "ob-lede m-0 max-w-[540px] text-[20px]/[1.5] text-(--ob-soft) [@media(max-width:900px)]:text-[17px]";
export const actionsClass = "mt-7 flex flex-wrap gap-2.5";
export const eyebrowClass = "ob-eyebrow block [font:500_11px/1.45_var(--font)] tracking-[0.08em] uppercase";
export const cardIconClass = "grid size-10 flex-none place-items-center [&_.ico]:size-5";
export const progressTrackClass = "mt-2 h-[3px] bg-[#e2dccd]";
export const primaryButtonKind = [
  "btn inverse ob-go border-(--ob-sun) bg-(--ob-sun) text-(--ob-ink)",
  "[&:hover]:border-[#f2bd0e] [&:hover]:bg-[#f2bd0e] [&:hover]:text-(--ob-ink)",
].join(" ");
export const outlineButtonKind = "btn outline-invert [&:hover]:bg-white [&:hover]:text-(--ob-blue)";

const stageClass = [
  "ob-stage absolute inset-0 box-border flex overflow-y-auto px-(--ob-gutter) pt-16 pb-20",
  "[@media(max-width:900px)]:px-4 [@media(max-width:900px)]:pt-0 [@media(max-width:900px)]:pb-[72px]",
].join(" ");
const stepContent = "mx-0 my-auto [@media(max-width:900px)]:mt-[33vh] [@media(max-width:900px)]:w-full";

export function Stage({ leaving, step, children }: { leaving: boolean; step?: Step; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const heading = stage.current?.querySelector<HTMLElement>("h1, h2");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, []);
  const width = step === "connect" ? "w-[min(640px,54vw)]" : "w-[min(540px,50vw)]";
  const layout =
    step === "hello" || step === "done"
      ? "mx-auto mt-auto mb-[10vh] w-[min(1000px,100%)] text-center"
      : `${stepContent} ${width}`;
  return (
    <div ref={stage} className={`${stageClass}${leaving ? " leaving" : ""}`}>
      <div className={`ob-content ${layout}${leaving ? " animate-[ob-leave_0.36s_var(--ob-ease)_forwards]" : ""}`}>
        {children}
      </div>
    </div>
  );
}

export function Rise({ i, children, className = "" }: { i: number; children: ReactNode; className?: string }) {
  return (
    <div
      className={`ob-rise animate-[ob-rise_0.7s_var(--ob-out)_both] [animation-delay:calc(var(--i)*70ms+150ms)] ${className}`}
      style={{ "--i": i } as CSSProperties}
    >
      {children}
    </div>
  );
}

export function Card({
  icon,
  title,
  sub,
  to,
  onClick,
  tile = false,
}: {
  icon: ReactNode;
  title: string;
  sub: string;
  to?: string;
  onClick?: () => void;
  tile?: boolean;
}) {
  const cardClass = [
    "ob-card box-border flex w-full cursor-pointer bg-(--ob-paper)/86 p-4 text-start text-(--ob-ink) no-underline [font:inherit]",
    "[&:hover]:bg-(--ob-paper) [&:hover]:text-(--ob-ink)",
    tile ? "flex-col items-start gap-1" : "items-center gap-4",
  ].join(" ");
  const body = (
    <>
      {icon}
      <span className="ob-card-text grid flex-1 gap-0.5">
        <b className={tile ? "mt-2.5 text-[17px]" : "text-[17px]"}>{title}</b>
        <span className="ob-card-sub text-[15px]/[1.35] text-(--ob-subtle-ink)">{sub}</span>
      </span>
    </>
  );
  if (to)
    return (
      <Link className={cardClass} to={to}>
        {body}
      </Link>
    );
  return (
    <button type="button" className={`${cardClass} [&>.arrow]:text-(--ob-blue)`} onClick={onClick}>
      {body}
      <Arrow />
    </button>
  );
}
