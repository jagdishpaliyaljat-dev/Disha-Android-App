import React from "react";
import { Newspaper, Image as ImageIcon, Users, HelpCircle, Bell, Mail } from "lucide-react";

export type EditorialTabId = "news" | "banners" | "directory" | "doubts" | "notifications" | "messages";

interface EditorialTabsNavProps {
  value: EditorialTabId;
  onChange: (id: EditorialTabId) => void;
  canViewContent: boolean;
  canViewUsers: boolean;
  canViewSupport: boolean;
  canSendBroadcasts: boolean;
}

interface NavItem {
  id: EditorialTabId;
  label: string;
  icon: React.ElementType;
}

const pillCls = (active: boolean) =>
  `flex items-center justify-center sm:justify-start gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer min-h-[44px] active:scale-[0.98] ${
    active
      ? "bg-disha-purple text-white shadow-xs"
      : "bg-slate-100/80 dark:bg-ink-900/60 text-slate-700 dark:text-slate-200 hover:bg-disha-purple/10 dark:hover:bg-disha-purple-light/10 hover:text-slate-900 dark:hover:text-white"
  }`;

/**
 * Editorial & Users pillar navigation — grouped into Content and People
 * so the pillar reads as two clear areas instead of one flat tab row.
 */
export const EditorialTabsNav: React.FC<EditorialTabsNavProps> = ({
  value,
  onChange,
  canViewContent,
  canViewUsers,
  canViewSupport,
  canSendBroadcasts,
}) => {
  const contentItems: NavItem[] = canViewContent
    ? [
        { id: "news", label: "Articles", icon: Newspaper },
        { id: "banners", label: "Banners", icon: ImageIcon },
      ]
    : [];
  const peopleItems: NavItem[] = [
    ...(canViewUsers ? [{ id: "directory", label: "Students", icon: Users } as NavItem] : []),
    ...(canViewSupport ? [{ id: "doubts", label: "Doubts", icon: HelpCircle } as NavItem] : []),
    ...(canSendBroadcasts ? [{ id: "notifications", label: "Alerts", icon: Bell } as NavItem] : []),
    ...(canViewSupport ? [{ id: "messages", label: "Inbox", icon: Mail } as NavItem] : []),
  ];

  const renderGroup = (title: string, items: NavItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="min-w-0">
        <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500 px-1 pb-1.5">
          {title}
        </p>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = value === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                aria-label={item.label}
                onClick={() => onChange(item.id)}
                className={pillCls(active)}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <nav
      aria-label="Editorial tabs"
      className="admin-surface admin-shadow-card rounded-[20px] sm:rounded-3xl p-3.5 sm:p-4 flex flex-col sm:flex-row gap-3 sm:gap-5"
    >
      {renderGroup("Content & Media", contentItems)}
      {contentItems.length > 0 && peopleItems.length > 0 && (
        <div className="hidden sm:block w-px self-stretch bg-slate-200/80 dark:bg-ink-600" aria-hidden="true" />
      )}
      {renderGroup("People & Support", peopleItems)}
    </nav>
  );
};
