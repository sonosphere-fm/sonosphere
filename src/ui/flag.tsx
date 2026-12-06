import type { ComponentType, SVGProps } from "react";
import * as Flags from "country-flag-icons/react/3x2";

const FLAGS = Flags as Record<string, ComponentType<SVGProps<SVGSVGElement>>>;

export function Flag({ code }: { code: string }) {
  const Icon = FLAGS[code];
  return Icon ? (
    <Icon className="flag block h-[14px] w-[21px] flex-none [box-shadow:0_0_0_1px_var(--inset)]" aria-hidden="true" />
  ) : null;
}
