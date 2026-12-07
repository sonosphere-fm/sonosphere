import { memo, useEffect, useState } from "react";
import { Arrow, CloseIcon } from "./icons";
import { Mark } from "./ui/brand";
import { Button } from "./kit";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, useAuth } from "./lib";
import { t, tx } from "./i18n";
import { logger } from "../shared/log";
import type { SiteInfo } from "../shared/admin";
import { UNVERIFIED_DAYS, type MeResponse, type Ok } from "../shared/auth";

const DISMISSED = "spin.announcement.dismissed";
const IDLE_MS = 6 * 60 * 60_000;
const log = logger("banner");
const banner =
  "site-banner border-b text-[16px] leading-[1.45] " +
  "[html[data-profile-shell=custom]_&]:[background:var(--profile-surface)] " +
  "[html[data-profile-shell=custom]_&]:text-site-ink [html[data-profile-shell=custom]_&]:border-[color:var(--edge)] " +
  "[html[data-profile-shell=custom]_&:is(.warning,.impersonation)]:[border-inline-start:4px_solid_var(--profile-text)]";
const bannerTone = {
  info: "bg-[light-dark(#e8eefc,#1b2466)] text-[color:light-dark(#1a2f63,#dfe3ff)] border-[color:light-dark(#c9d6f5,#2a3796)]",
  warning:
    "bg-[light-dark(#fff2d9,#2a2718)] text-[color:light-dark(#5c3900,#ffd98a)] border-[color:light-dark(#f0d9a8,#463f1f)]",
};
const bannerWrap = "wrap site-banner-in flex items-center justify-between gap-3 py-3";
const bannerText = "flex-1 min-w-0 wrap-anywhere whitespace-pre-wrap";
const bannerButton = "flex-none bg-transparent border-0 text-inherit cursor-pointer";
const bannerDismiss = `site-banner-x ${bannerButton} p-1 opacity-75 hover:opacity-100`;
const bannerLink = `banner-link ${bannerButton} p-0 font-semibold underline`;

type Announcement = SiteInfo["announcement"];
let announcement: Announcement = null;
let checkedAt = 0;
let pending: Promise<Announcement> | undefined;
let invalidated = false;
let siteRefreshFailed = false;

function loadAnnouncement(force: boolean) {
  if (pending) {
    invalidated ||= force;
    return pending;
  }
  if (!force && Date.now() - checkedAt < IDLE_MS) return Promise.resolve(announcement);
  pending = (async () => {
    do {
      invalidated = false;
      checkedAt = Date.now();
      try {
        const { announcement: next } = await api<SiteInfo>("/site");
        siteRefreshFailed = false;
        if (next?.id !== announcement?.id || next?.text !== announcement?.text || next?.tone !== announcement?.tone)
          announcement = next;
      } catch (error) {
        if (!siteRefreshFailed) log.debug("could not refresh site banner", { error });
        siteRefreshFailed = true;
      }
    } while (invalidated);
    return announcement;
  })().finally(() => {
    pending = undefined;
  });
  return pending;
}

function readDismissed() {
  try {
    return Number(localStorage.getItem(DISMISSED)) || 0;
  } catch (e) {
    log.debug("could not read dismissed announcement", { error: e });
    return 0;
  }
}

export const SiteBanner = memo(function SiteBanner() {
  const [a, setAnnouncement] = useState(announcement);
  const [hidden, setHidden] = useState<number>(readDismissed);
  useEffect(() => {
    let active = true;
    const load = (force = false) => {
      void loadAnnouncement(force).then((next) => {
        if (active) setAnnouncement(next);
      });
    };
    const recheck = () => {
      if (!document.hidden) load();
    };
    const invalidate = () => load(true);
    load();
    const timer = setInterval(recheck, IDLE_MS);
    window.addEventListener("spin:site", invalidate);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("spin:site", invalidate);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, []);
  if (!a || hidden === a.id) return null;
  const dismiss = () => {
    setHidden(a.id);
    try {
      localStorage.setItem(DISMISSED, String(a.id));
    } catch (e) {
      log.debug("could not save announcement dismissal", { error: e });
    }
  };
  return (
    <div className={`${banner} ${a.tone} ${bannerTone[a.tone]}`} role="status">
      <div className={bannerWrap}>
        <span className={bannerText}>{a.text}</span>
        <Button kind={bannerDismiss} type="button" aria-label={t("common.dismissAnnouncement")} onClick={dismiss}>
          <CloseIcon />
        </Button>
      </div>
    </div>
  );
});

const NAGGED = "spin.verify.dismissed";

export const ImpersonationBanner = memo(function ImpersonationBanner() {
  const { me, setMe } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!me?.impersonating) return null;
  const stop = async () => {
    const target = me.username;
    setBusy(true);
    setError("");
    try {
      const r = await api<MeResponse>("/me/stop-impersonating", { body: {} });
      setMe(r.user);
      navigate(`/admin/users/${encodeURIComponent(target)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`${banner} impersonation ${bannerTone.warning}`} role="status">
      <div className={`${bannerWrap} flex-wrap`}>
        <span className={bannerText}>
          {tx("common.actingAs", {
            user: (
              <strong>
                <Username user={me} />
              </strong>
            ),
            by: <Username name={me.impersonating.by} />,
          })}{" "}
          {error && <span role="alert">{error}</span>}
        </span>
        <button
          type="button"
          className={`${bannerLink} disabled:cursor-progress disabled:opacity-50`}
          disabled={busy}
          onClick={stop}
        >
          {busy ? t("common.returning") : t("common.returnToAccount")}
        </button>
      </div>
    </div>
  );
});

function readNagged() {
  try {
    return sessionStorage.getItem(NAGGED) === "1";
  } catch (e) {
    log.debug("could not read verification banner dismissal", { error: e });
    return false;
  }
}

export const VerifyBanner = memo(function VerifyBanner() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  const [hidden, setHidden] = useState(readNagged);
  const [note, setNote] = useState("");
  if (!me || me.impersonating || me.emailVerified || hidden || pathname === "/verify") return null;

  const dismiss = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(NAGGED, "1");
    } catch (e) {
      log.debug("could not remember verification banner dismissal", { error: e });
    }
  };
  const left = Math.max(1, Math.ceil((me.registeredAt + UNVERIFIED_DAYS * 86400 - Date.now() / 1000) / 86400));
  const resend = () => {
    setNote(t("common.sending"));
    api<Ok>("/me/verify", { body: {} }).then(
      () => setNote(t("common.sentCheck", { email: me.email })),
      (e) => setNote(e instanceof Error ? e.message : String(e))
    );
  };
  const restrictions = (
    <> {tx("common.verifyRestrictions", { days: <strong>{t("common.days", { count: left })}</strong> })}</>
  );
  return (
    <div className={`${banner} warning ${bannerTone.warning}`} role="status">
      <div className={bannerWrap}>
        <span className={bannerText}>
          {tx("common.verifyPrompt", { email: <strong>{me.email}</strong> })}
          {!me.admin && restrictions}{" "}
          {note || (
            <button type="button" className={bannerLink} onClick={resend}>
              {t("common.resendVerification")}
            </button>
          )}
        </span>
        <Button kind={bannerDismiss} type="button" aria-label={t("common.hideForNow")} onClick={dismiss}>
          <CloseIcon />
        </Button>
      </div>
    </div>
  );
});
import { Username } from "./ui/username";

const ORBIT_DISMISSED = "spin.orbit.dismissed";

// wrapped season: all of December, plus January for anyone catching up
function orbitYear(now: Date) {
  const month = now.getMonth();
  if (month === 11) return now.getFullYear();
  if (month === 0) return now.getFullYear() - 1;
  return null;
}

function readOrbitDismissed() {
  try {
    return Number(localStorage.getItem(ORBIT_DISMISSED)) || 0;
  } catch (e) {
    log.debug("could not read full orbit banner dismissal", { error: e });
    return 0;
  }
}

export const OrbitBanner = memo(function OrbitBanner() {
  const { me } = useAuth();
  const [hidden, setHidden] = useState<number>(readOrbitDismissed);
  const year = orbitYear(new Date());
  if (!me || me.impersonating || !year || hidden === year) return null;
  const dismiss = () => {
    setHidden(year);
    try {
      localStorage.setItem(ORBIT_DISMISSED, String(year));
    } catch (e) {
      log.debug("could not save full orbit banner dismissal", { error: e });
    }
  };
  return (
    <section
      className="orbit-banner border-b [border-bottom-color:var(--sun-dark)] bg-site-sun text-site-on-sun"
      aria-label={t("common.userTabFullOrbit")}
    >
      <div className="wrap orbit-banner-in flex items-center gap-[12px]">
        <Link
          to={`/user/${encodeURIComponent(me.username)}/full-orbit/${year}`}
          className="orbit-banner-link group/orbit flex min-w-0 flex-1 items-center gap-[16px] py-[14px] text-inherit no-underline hover:text-inherit focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-site-on-sun upto-640:flex-wrap upto-640:gap-[12px]"
        >
          <span className="orbit-banner-mark grid size-[52px] flex-none place-items-center rounded-[50%] [--ring-mid:#e3b532] [--ring-dark:#cca035] [background:var(--bar)] text-site-sun upto-640:size-[40px] [:root[data-profile-shell=custom]_&]:[--ring-dark:initial] [:root[data-profile-shell=custom]_&]:[--ring-mid:initial] [:root[data-profile-shell=custom]_&]:bg-site-on-sun">
            <Mark className="brand-mark size-[34px] upto-640:size-[26px]" />
          </span>
          <span className="orbit-banner-text grid min-w-0 flex-1 gap-[2px]">
            <small className="text-[12px] font-bold tracking-[0.08em] text-inherit uppercase">
              {t("common.orbitBannerKicker")}
            </small>
            <strong className="font-site-display text-[clamp(22px,3.2vw,34px)] leading-[1.05] font-extrabold tracking-[-0.02em] text-inherit">
              {t("common.orbitBannerTitle", { year })}
            </strong>
          </span>
          <span className="orbit-banner-go inline-flex flex-none items-center gap-[8px] bg-site-on-sun px-[16px] py-[10px] font-bold text-site-sun group-hover/orbit:[background:var(--bar)] upto-640:w-full upto-640:justify-center">
            {t("common.orbitBannerOpen")} <Arrow say="" />
          </span>
        </Link>
        <Button
          kind="orbit-banner-x flex-none border-0 [background:none] p-[4px] text-inherit cursor-pointer opacity-70 hover:opacity-100"
          type="button"
          aria-label={t("common.dismissAnnouncement")}
          onClick={dismiss}
        >
          <CloseIcon />
        </Button>
      </div>
    </section>
  );
});
