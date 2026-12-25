import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Language, NavigationTab } from '../types';
import {
  Menu,
  PanelLeftOpen,
  Globe,
  Bell,
  ChevronDown,
  Settings,
  LogOut,
  Users,
} from 'lucide-react';

export const TopHeader: React.FC = () => {
  const {
    currentTab,
    setCurrentTab,
    language,
    setLanguage,
    user,
    actionItems,
    sidebarCollapsed,
    setSidebarCollapsed,
    setMobileSidebarOpen,
    setShowLogoutConfirm,
    loginDemo,
    t,
  } = useApp();

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);

  const pendingUrgentCount = actionItems.filter(
    (item) => !item.completed && item.priority === 'urgent'
  ).length;

  const languages: { code: Language; label: string }[] = [
    { code: 'en', label: 'English' },
    { code: 'hi', label: 'हिंदी' },
    { code: 'kn', label: 'ಕನ್ನಡ' },
  ];

  const getPageInfo = (tab: NavigationTab) => {
    switch (tab) {
      case 'overview':
        return { section: t.navSections.overview, title: t.nav.overview };
      case 'profit':
        return { section: t.navSections.businessIntelligence, title: t.profitView.title };
      case 'sales':
        return { section: t.navSections.businessIntelligence, title: t.salesView.title };
      case 'discounts':
        return { section: t.navSections.businessIntelligence, title: t.discountView.title };
      case 'demand':
        return { section: t.navSections.predictiveAnalytics, title: t.demandView.title };
      case 'stock':
        return { section: t.navSections.predictiveAnalytics, title: t.stockView.title };
      case 'returns':
        return { section: t.navSections.predictiveAnalytics, title: t.returnsView.title };
      case 'reasons':
        return { section: t.navSections.predictiveAnalytics, title: t.reasonsView.title };
      case 'products':
        return { section: t.navSections.predictiveAnalytics, title: t.productsView.title };
      case 'whatif':
        return { section: t.navSections.aiDecisionSupport, title: t.whatifView.title };
      case 'explain':
        return { section: t.navSections.aiDecisionSupport, title: t.explainView.title };
      case 'copilot':
        return { section: t.navSections.aiDecisionSupport, title: t.copilotView.title };
      case 'actions':
        return { section: t.navSections.aiDecisionSupport, title: t.actionCenter.title };
      case 'upload':
        return { section: t.navSections.management, title: t.dataUpload.title };
      case 'settings':
        return { section: t.navSections.management, title: t.reportsSettings.title };
      default:
        return { section: t.navSections.overview, title: t.nav.overview };
    }
  };

  const pageInfo = getPageInfo(currentTab);
  const isAngel = user.email === 'angelkumawat2810@gmail.com';

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 h-14">
      <div className="h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: Mobile hamburger + Desktop expand toggle (when collapsed) + Minimal Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setMobileSidebarOpen(true)}
            className="md:hidden p-1.5 -ml-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            aria-label="Open sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="hidden md:inline-flex items-center gap-1.5 px-2 py-1 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 text-xs font-medium cursor-pointer"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="w-4 h-4 text-[#073F35]" />
              <span>Menu</span>
            </button>
          )}

          <nav className="flex items-center gap-1.5 text-xs text-slate-500 min-w-0 font-medium">
            <span className="hidden sm:inline hover:text-slate-700 truncate">{pageInfo.section}</span>
            <span className="hidden sm:inline text-slate-300">/</span>
            <h1 className="text-slate-900 font-semibold truncate text-xs sm:text-sm">
              {pageInfo.title}
            </h1>
          </nav>
        </div>

        {/* Right: Language, Notifications, User */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="relative"
            onMouseLeave={() => setLangMenuOpen(false)}
          >
            <button
              onClick={() => {
                setLangMenuOpen((prev) => !prev);
                setNotificationOpen(false);
                setUserMenuOpen(false);
              }}
              className="h-8 px-2.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <span>{language === 'en' ? 'EN' : language === 'hi' ? 'हिंदी' : 'ಕನ್ನಡ'}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {langMenuOpen && (
              <div className="absolute right-0 top-full pt-1.5 z-50">
                <div className="w-36 bg-white rounded-lg shadow-lg py-1 border border-slate-200 text-xs">
                  {languages.map((l) => (
                    <button
                      key={l.code}
                      onClick={() => {
                        setLanguage(l.code);
                        setLangMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 font-medium transition-colors flex items-center justify-between cursor-pointer ${
                        language === l.code
                          ? 'bg-[#073F35]/5 text-[#073F35] font-semibold'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span>{l.label}</span>
                      {language === l.code && <span className="w-1.5 h-1.5 rounded-full bg-[#073F35]" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div
            className="relative"
            onMouseLeave={() => setNotificationOpen(false)}
          >
            <button
              onClick={() => {
                setNotificationOpen((prev) => !prev);
                setLangMenuOpen(false);
                setUserMenuOpen(false);
              }}
              className="h-8 w-8 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center relative transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {pendingUrgentCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F18D78]" />
              )}
            </button>

            {notificationOpen && (
              <div className="absolute right-0 top-full pt-1.5 z-50">
                <div className="w-80 bg-white rounded-xl shadow-xl p-3 border border-slate-200 text-xs">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <span className="font-semibold text-slate-800">Alerts & Actions</span>
                    <span className="text-[10px] text-slate-500">
                      {actionItems.filter((i) => !i.completed).length} pending
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {actionItems.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          setCurrentTab('actions');
                          setNotificationOpen(false);
                        }}
                        className="p-2 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer border border-transparent hover:border-slate-100"
                      >
                        <p className="font-medium text-slate-800 line-clamp-1">
                          {language === 'hi' ? item.titleHi : language === 'kn' ? item.titleKn : item.title}
                        </p>
                        <span className="text-[10px] text-[#F18D78] font-medium">{item.priority}</span>
                      </div>
                    ))}
                    {actionItems.length === 0 && (
                      <p className="text-slate-400 py-3 text-center">No active alerts for this seller.</p>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      setCurrentTab('actions');
                      setNotificationOpen(false);
                    }}
                    className="w-full mt-2 pt-2 border-t border-slate-100 text-center font-medium text-[#073F35] hover:underline cursor-pointer"
                  >
                    Go to Action Center →
                  </button>
                </div>
              </div>
            )}
          </div>

          <div
            className="relative"
            onMouseLeave={() => setUserMenuOpen(false)}
          >
            <button
              onClick={() => {
                setUserMenuOpen((prev) => !prev);
                setLangMenuOpen(false);
                setNotificationOpen(false);
              }}
              className="h-8 pl-1.5 pr-2 rounded-md hover:bg-slate-100 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <div className="w-5 h-5 rounded bg-[#073F35] text-white font-bold flex items-center justify-center text-[10px]">
                {user.name.charAt(0)}
              </div>
              <span className="text-xs font-medium text-slate-700 hidden sm:inline">{user.name}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 top-full pt-1.5 z-50">
                <div className="w-56 bg-white rounded-lg shadow-lg py-1 border border-slate-200 text-xs">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="font-semibold text-slate-900 truncate">{user.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{user.businessName}</p>
                    <p className="text-[10px] text-slate-400 truncate">{user.email}</p>
                  </div>

                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      loginDemo(isAngel ? 'apex' : 'angel').catch(() => {});
                    }}
                    className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-medium"
                  >
                    <Users className="w-3.5 h-3.5 text-[#28B99B]" />
                    <span>{isAngel ? 'Switch to Seller 2 (Apex)' : "Switch to Seller 1 (Angel's)"}</span>
                  </button>

                  <button
                    onClick={() => {
                      setCurrentTab('settings');
                      setUserMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-medium"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" />
                    <span>{t.reportsSettings.title}</span>
                  </button>

                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      setShowLogoutConfirm(true);
                    }}
                    className="w-full text-left px-3 py-2 text-[#F18D78] hover:bg-slate-50 flex items-center gap-2 border-t border-slate-100 cursor-pointer font-medium"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.auth.logout}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
