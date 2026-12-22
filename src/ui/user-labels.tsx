import {
  Star,
  ShieldCheck,
  HeartFill as Heart,
  MusicNotes,
  ChatCircle,
  GlobeFill as Globe,
  Lightning,
  Medal,
  Translate,
  Sparkle,
} from "../icons";
import { type CSSProperties } from "react";
import { Suspense } from "../suspense";
import { useApi } from "../lib";
import type { LabelDirectory, UserLabel } from "../../shared/user-labels";

// Read at call time: the dev hot reloader patches these bindings after the module first evaluates.
function iconFor(name: UserLabel["icon"]) {
  return (
    {
      star: Star,
      shield: ShieldCheck,
      heart: Heart,
      music: MusicNotes,
      chat: ChatCircle,
      globe: Globe,
      lightning: Lightning,
      medal: Medal,
      translate: Translate,
      sparkle: Sparkle,
    }[name] ?? Star
  );
}
const badge =
  "inline-flex items-center gap-1 max-w-full px-[7px] py-px " +
  "bg-[color:color-mix(in_srgb,var(--label-color)_16%,transparent)] " +
  "text-[color:color-mix(in_srgb,var(--label-color)_70%,var(--ink))] " +
  "font-site font-semibold leading-[1.5] wrap-anywhere tracking-normal";
const sizes = { small: "text-[11px]", large: "text-[13px] sm:text-[15px] px-[9px] py-[2px] gap-[5px]" };

export function UserLabelBadge({ label, large }: { label: UserLabel; large?: boolean }) {
  const Icon = iconFor(label.icon);
  return (
    <span
      className={`${badge} ${sizes[large ? "large" : "small"]}`}
      style={{ "--label-color": label.color } as CSSProperties}
    >
      <Icon className="flex-none" size="1em" aria-hidden />
      <span>{label.text}</span>
    </span>
  );
}
function Labels({ name, all, large }: { name: string; all?: boolean; large?: boolean }) {
  const { data } = useApi<LabelDirectory>("/user-labels");
  const ids = data?.users[name.toLowerCase()] ?? [];
  const labels = (all ? ids : ids.slice(0, 1))
    .map((id) => data?.labels.find((label) => label.id === id))
    .filter((label): label is UserLabel => !!label);
  if (!labels.length) return null;
  return (
    <span
      className="user-labels ms-[8px] inline-flex flex-wrap items-center gap-[5px]
        [.userlist-name:not(:has([data-name-fx]))_&]:flex-none [.userlist-name_&]:flex-nowrap
        [:is(.dm-thread-top_b,.userlist-name):has([data-name-fx])_&]:min-w-0
        [:is(.dm-thread-top_b,.userlist-name):has([data-name-fx])_&]:[flex:0_1_auto]
        [:is(.dm-thread-top_b,.userlist-name):has([data-name-fx])_&]:flex-nowrap
        [:is(.dm-thread-top_b,.userlist-name):has([data-name-fx])_&]:overflow-hidden
        [.hero-name_&]:m-0 [.hero-name_&]:gap-1.5"
    >
      {labels.map((label) => (
        <UserLabelBadge key={label.id} label={label} large={large} />
      ))}
    </span>
  );
}
export function UserLabels(props: { name: string; all?: boolean; large?: boolean }) {
  return (
    <Suspense fallback={null}>
      <Labels {...props} />
    </Suspense>
  );
}
