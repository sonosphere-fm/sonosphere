import { lazy } from "react";
import { NavLink } from "react-router-dom";
import { useAuth, useTitle } from "../lib";
import { t, type MessageKey } from "../i18n";
import { Pane, pageTitleClass } from "../ui/base";
import { tabsClass } from "../ui/tab-classes";
import { settingsTabs } from "./settings/tabs";

const ProfileSettings = lazy(() =>
  settingsTabs.profile().then((m) => ({
    default: () => (
      <>
        <m.ProfileSettings />
        <m.InviteSettings />
      </>
    ),
  }))
);
const AppearanceSettings = lazy(() => settingsTabs.appearance().then((m) => ({ default: m.AppearanceSettings })));
const PrivacySettings = lazy(() => settingsTabs.privacy().then((m) => ({ default: m.PrivacySettings })));
const NotificationSettings = lazy(() =>
  settingsTabs.notifications().then((m) => ({ default: m.NotificationSettings }))
);
const AccountSettings = lazy(() => settingsTabs.account().then((m) => ({ default: m.AccountSettings })));
const AppSettings = lazy(() => settingsTabs.applications().then((m) => ({ default: m.AppSettings })));
const DataSettings = lazy(() => settingsTabs.data().then((m) => ({ default: m.DataSettings })));

const TABS: [string, MessageKey][] = [
  ["", "settings.tabProfile"],
  ["/appearance", "settings.appearance"],
  ["/privacy", "settings.tabPrivacy"],
  ["/notifications", "settings.tabNotifications"],
  ["/account", "settings.tabAccount"],
  ["/applications", "settings.tabApplications"],
  ["/data", "settings.tabData"],
];

export function Settings({ tab }: { tab: string }) {
  const { me } = useAuth();
  useTitle(t("settings.title"));
  return (
    <div className="wrap page">
      <h1 className={`${pageTitleClass} mb-[18px]`}>{t("settings.title")}</h1>
      <nav className={`${tabsClass} mb-6`}>
        {TABS.map(([p, l]) => (
          <NavLink key={p} to={`/settings${p}`} end>
            {t(l)}
          </NavLink>
        ))}
      </nav>
      <div className={tab === "appearance" ? undefined : "narrow-col [&:not(:has(>.state))]:max-w-[640px]"}>
        <Pane key={me?.id}>
          {tab === "profile" && <ProfileSettings />}
          {tab === "appearance" && <AppearanceSettings />}
          {tab === "privacy" && <PrivacySettings />}
          {tab === "notifications" && <NotificationSettings />}
          {tab === "account" && <AccountSettings />}
          {tab === "applications" && <AppSettings />}
          {tab === "data" && <DataSettings />}
        </Pane>
      </div>
    </div>
  );
}
