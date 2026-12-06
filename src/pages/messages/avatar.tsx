import type { DmGroup } from "../../../shared/dm";
import { Avatar } from "../../ui/base";

export function GroupAvatar({ g, myId, size }: { g: DmGroup; myId: number; size: number }) {
  const [a, b] = g.members.filter((m) => m.id !== myId);
  if (!b) return <Avatar user={a ?? g.members[0]} size={size} plain />;
  return (
    <span
      className="dm-group-avatar relative inline-block flex-none [&>:first-child]:absolute [&>:first-child]:start-0 [&>:first-child]:top-0 [&>:last-child]:absolute [&>:last-child]:end-0 [&>:last-child]:bottom-0 [&>:last-child]:rounded-[50%] [&>:last-child]:[box-shadow:0_0_0_2px_var(--panel)]"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Avatar user={a} size={Math.round(size * 0.68)} plain />
      <Avatar user={b} size={Math.round(size * 0.68)} plain />
    </span>
  );
}
