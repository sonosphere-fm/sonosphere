import { Link, Navigate, useParams } from "react-router-dom";
import { sidebarColumns } from "../ui/column-classes";
import { Button } from "../kit";
import { num, useApi, useAuth, userUrl, useTitle } from "../lib";
import { t } from "../i18n";
import {
  Async,
  Avatar,
  Empty,
  Section,
  sidebarClass,
  statLabelClass,
  statValueClass,
  pageTitleClass,
} from "../ui/base";
import { CopyField } from "../ui/copy-field";
import { oauthStart } from "../ui/oauth";
import { Username } from "../ui/username";
import { COSMETICS } from "../../shared/cosmetics";
import { DISCORD_INVITE, type DiscordStatus } from "../../shared/discord";
import { INVITE_TIERS, LINKED_ROLE, type InviteBoard, type InviteFrom, type InviteLeader } from "../../shared/invites";

export function Invites() {
  const q = useApi<InviteBoard>("/invites");
  useTitle(t("user.invitesTitle"));
  return (
    <div className="wrap page">
      <h1 className={`${pageTitleClass} mb-[18px]`}>{t("user.invitesTitle")}</h1>
      <Async q={q}>
        {(d) => (
          <div className={sidebarColumns}>
            <div className="main">
              <p className="invite-intro mb-[16px] text-site-ink-2">{t("user.invitesIntro")}</p>
              {d.mine ? (
                <YourInvites link={d.mine.link} invited={d.mine.invited} />
              ) : (
                <Button kind="btn" href="/login?next=/invites">
                  {t("user.logInForInvite")}
                </Button>
              )}
              <Section title={t("user.topInviters")}>
                <Leaders items={d.items} />
              </Section>
            </div>
            <aside className={sidebarClass}>
              <Rewards />
              <DiscordRoles signedIn={!!d.mine} />
            </aside>
          </div>
        )}
      </Async>
    </div>
  );
}

export function YourInvites({ link, invited }: { link: string; invited: number }) {
  return (
    <div className="invite-link grid grid-cols-[minmax(0,1fr)_auto] items-end gap-[24px] [.main>&]:mb-[34px] [@media(max-width:560px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:560px)]:gap-[12px]">
      <CopyField label={t("user.yourInviteLink")} value={link} />
      <div className="stat text-end [@media(max-width:560px)]:text-start">
        <div className={statLabelClass}>{t("user.joinedFromLink")}</div>
        <div className={statValueClass}>{num(invited)}</div>
      </div>
    </div>
  );
}

function Rewards() {
  return (
    <Section title={t("user.invitePerks")}>
      <p>{t("user.invitePerksIntro")}</p>
      <ul className="plain invite-roles mt-[4px] mb-[16px]">
        {INVITE_TIERS.map((tier) => (
          <Role key={tier.role} role={tier} need={t("user.inviteTier", { count: tier.invited })}>
            {[
              ...tier.cosmetics.map((id) => COSMETICS.find((c) => c.id === id)?.name),
              tier.earlyAccess && t("user.earlyAccess"),
            ]
              .filter(Boolean)
              .join(", ")}
          </Role>
        ))}
      </ul>
    </Section>
  );
}

function DiscordRoles({ signedIn }: { signedIn: boolean }) {
  const q = useApi<DiscordStatus>("/discord");
  const d = q.data?.enabled ? q.data : null;
  return (
    <Section title="Discord">
      <p>{t("user.inviteRoles")}</p>
      <ul className="plain invite-roles mt-[4px] mb-[16px]">
        <Role role={LINKED_ROLE} need={t("user.linkedRole")} />
      </ul>
      {signedIn && d && !d.linked && (
        <Button kind="btn" href={oauthStart("discord", "link", "/invites")}>
          {t("settings.linkDiscord")}
        </Button>
      )}
      {signedIn && d?.linked && !d.inServer && (
        <Button kind="btn" href={DISCORD_INVITE}>
          {t("settings.joinDiscord")}
        </Button>
      )}
    </Section>
  );
}

function Role({ role, need, children }: { role: { role: string; color: string }; need: string; children?: string }) {
  return (
    <li>
      <div className="flex items-center gap-[10px]">
        <i className="role-swatch w-[12px] h-[12px] flex-none" style={{ background: role.color }} />
        <b>{role.role}</b>
        <span className="muted ms-auto text-[14px]">{need}</span>
      </div>
      {children && <p className="role-perks [margin:2px_0_0] ms-[22px] text-site-ink-2 text-[14px]">{children}</p>}
    </li>
  );
}

function Leaders({ items }: { items: InviteLeader[] }) {
  if (!items.length) return <Empty>{t("user.noInvitesYet")}</Empty>;
  return (
    <ol className="userlist invite-leaders m-0 list-none p-0">
      {items.map((u, i) => (
        <li key={u.id} className="flex items-center gap-3 border-b border-site-line py-2.5">
          <span className="rank w-[24px] text-end font-bold text-site-muted tabular-nums">{i + 1}</span>
          <Avatar user={u} size={40} />
          <Link className="strong grow" to={userUrl(u.username)}>
            <Username user={u} />
          </Link>
          <b>{num(u.invited)}</b>
        </li>
      ))}
    </ol>
  );
}

export function InviteLanding() {
  const name = useParams().name!;
  const { me } = useAuth();
  const q = useApi<InviteFrom>(`/invites/${encodeURIComponent(name)}`);
  useTitle(t("user.invitedYou", { name }));
  if (me) return <Navigate to="/invites" replace />;
  return (
    <div className="wrap page">
      <Async q={q}>
        {(d) => (
          <div className="mx-auto flex max-w-[720px] flex-col items-center gap-[14px] pt-[48px] pb-[24px] text-center">
            <Avatar user={d.inviter} size={88} />
            <h1 className={`${pageTitleClass} m-0`}>{t("user.invitedYou", { name: d.inviter.username })}</h1>
            <p className="mb-[8px] max-w-[560px] text-site-ink-2">{t("user.invitedYouBody")}</p>
            <Button kind="btn" href="/join">
              {t("common.join")}
            </Button>
          </div>
        )}
      </Async>
    </div>
  );
}
