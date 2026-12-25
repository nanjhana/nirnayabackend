import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { NavigationTab } from '../types';
import {
  LayoutDashboard,
  DollarSign,
  TrendingUp,
  Tag,
  Zap,
  Package,
  RotateCcw,
  HelpCircle,
  Layers,
  Sliders,
  Sparkles,
  Bot,
  CheckSquare,
  UploadCloud,
  Settings,
  ChevronLeft,
  ChevronDown,
  LogOut,
  X,
  Compass,
} from 'lucide-react';

interface NavItemDef {
  id: NavigationTab;
  label: string;
  icon: React.ElementType;
  badge?: number | string;
}

interface NavSectionDef {
  sectionKey: string;
  title: string;
  icon: React.ElementType;
  items: NavItemDef[];
}

export const Sidebar: React.FC = () => {
  const {
    currentTab,
    setCurrentTab,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    user,
    actionItems,
    setShowLogoutConfirm,
    t,
  } = useApp();

  const pendingUrgentCount = actionItems.filter(
    (item) => !item.completed && item.priority === 'urgent'
  ).length;

  const sections: NavSectionDef[] = [
    {
      sectionKey: 'overview',
      title: t.navSections.overview,
      icon: LayoutDashboard,
      items: [
        {
          id: 'overview',
          label: t.nav.overview,
          icon: LayoutDashboard,
        },
      ],
    },
    {
      sectionKey: 'businessIntelligence',
      title: t.navSections.businessIntelligence,
      icon: TrendingUp,
      items: [
        {
          id: 'profit',
          label: t.nav.profit,
          icon: DollarSign,
        },
        {
          id: 'sales',
          label: t.nav.sales,
          icon: TrendingUp,
        },
        {
          id: 'discounts',
          label: t.nav.discounts,
          icon: Tag,
        },
      ],
    },
    {
      sectionKey: 'predictiveAnalytics',
      title: t.navSections.predictiveAnalytics,
      icon: Package,
      items: [
        {
          id: 'demand',
          label: t.nav.demand,
          icon: Zap,
        },
        {
          id: 'stock',
          label: t.nav.stock,
          icon: Package,
        },
        {
          id: 'returns',
          label: t.nav.returns,
          icon: RotateCcw,
        },
        {
          id: 'reasons',
          label: t.nav.reasons,
          icon: HelpCircle,
        },
        {
          id: 'products',
          label: t.nav.products,
          icon: Layers,
        },
      ],
    },
    {
      sectionKey: 'aiDecisionSupport',
      title: t.navSections.aiDecisionSupport,
      icon: Sparkles,
      items: [
        {
          id: 'whatif',
          label: t.nav.whatif,
          icon: Sliders,
        },
        {
          id: 'explain',
          label: t.nav.explain,
          icon: Sparkles,
        },
        {
          id: 'copilot',
          label: t.nav.copilot,
          icon: Bot,
        },
        {
          id: 'actions',
          label: t.nav.actions,
          icon: CheckSquare,
          badge: pendingUrgentCount > 0 ? pendingUrgentCount : undefined,
        },
      ],
    },
    {
      sectionKey: 'management',
      title: t.navSections.management,
      icon: Settings,
      items: [
        {
          id: 'upload',
          label: t.nav.upload,
          icon: UploadCloud,
        },
        {
          id: 'settings',
          label: t.reportsSettings.title,
          icon: Settings,
        },
      ],
    },
  ];

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    businessIntelligence: false,
    predictiveAnalytics: false,
    aiDecisionSupport: false,
    management: false,
  });

  // Automatically expand the dropdown category containing the active tab
  useEffect(() => {
    const activeSection = sections.find((sec) =>
      sec.items.some((item) => item.id === currentTab)
    );
    if (activeSection && activeSection.items.length > 1) {
      setOpenSections((prev) =>
        prev[activeSection.sectionKey]
          ? prev
          : {
              businessIntelligence: false,
              predictiveAnalytics: false,
              aiDecisionSupport: false,
              management: false,
              [activeSection.sectionKey]: true,
            }
      );
    }
  }, [currentTab]);

  const toggleSection = (sectionKey: string) => {
    setOpenSections((prev) =>
      prev[sectionKey]
        ? { ...prev, [sectionKey]: false }
        : {
            businessIntelligence: false,
            predictiveAnalytics: false,
            aiDecisionSupport: false,
            management: false,
            [sectionKey]: true,
          }
    );
  };

  const handleNavClick = (tabId: NavigationTab) => {
    setCurrentTab(tabId);
    setMobileSidebarOpen(false);
  };

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between bg-[#073F35] text-[#BCEBDD] text-sm select-none">
      {/* Brand Header */}
      <div className="h-14 px-4 border-b border-[#0B5145] flex items-center justify-between shrink-0">
        <button
          onClick={() => handleNavClick('overview')}
          className="flex items-center gap-2.5 text-left focus:outline-none group cursor-pointer"
        >
          <div className="w-8 h-8 bg-[#28B99B]/15 border border-[#28B99B]/30 flex items-center justify-center text-[#28B99B] group-hover:bg-[#28B99B]/25 transition-colors shrink-0">
            <Compass className="w-4 h-4 text-[#28B99B]" />
          </div>
          <div className="leading-tight">
            <span className="font-bold text-white tracking-tight text-sm">
              Nirnaya
            </span>
            <span className="block text-[10px] text-[#BCEBDD]/60 font-medium">
              Decision Platform
            </span>
          </div>
        </button>

        {/* Collapse toggle (desktop) */}
        <button
          onClick={() => setSidebarCollapsed(true)}
          className="hidden md:flex p-1.5 text-[#BCEBDD]/60 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Close button (mobile) */}
        <button
          onClick={() => setMobileSidebarOpen(false)}
          className="md:hidden p-1.5 text-[#BCEBDD]/60 hover:text-white hover:bg-white/5"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Dropdown Categories */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1.5">
        {sections.map((section) => {
          const isSingleItem = section.items.length === 1;
          const isExpanded = Boolean(openSections[section.sectionKey]);
          const hasActiveChild = section.items.some((i) => i.id === currentTab);
          const sectionUrgentCount = section.items.reduce(
            (sum, i) => sum + (typeof i.badge === 'number' ? i.badge : 0),
            0
          );
          const SectionIcon = section.icon;

          if (isSingleItem) {
            return (
              <div key={section.sectionKey} className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavClick(item.id)}
                      type="button"
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white/12 text-white font-semibold shadow-xs'
                          : 'text-[#BCEBDD]/80 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#28B99B]' : 'text-[#BCEBDD]/70'
                        }`}
                      />
                      <span className="truncate flex-1 text-left">{item.label}</span>
                      {item.badge && (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 bg-[#F18D78] text-white">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          }

          return (
            <div key={section.sectionKey} className="pt-1">
              <button
                type="button"
                onClick={() => toggleSection(section.sectionKey)}
                aria-expanded={isExpanded}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  hasActiveChild && !isExpanded
                    ? 'bg-white/10 text-white'
                    : hasActiveChild
                    ? 'text-white hover:bg-white/5'
                    : 'text-[#BCEBDD]/75 hover:text-white hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <SectionIcon
                    className={`w-4 h-4 shrink-0 ${
                      hasActiveChild ? 'text-[#28B99B]' : 'text-[#BCEBDD]/65'
                    }`}
                  />
                  <span className="truncate">{section.title}</span>
                </span>

                <span className="flex items-center gap-1.5 shrink-0">
                  {!isExpanded && sectionUrgentCount > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 bg-[#F18D78] text-white">
                      {sectionUrgentCount}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#BCEBDD]/60 transition-transform duration-200 ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {isExpanded && (
                <div className="mt-0.5 ml-3 pl-2.5 border-l border-[#0B5145] space-y-0.5">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentTab === item.id;

                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavClick(item.id)}
                        type="button"
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-white/12 text-white font-semibold shadow-xs'
                            : 'text-[#BCEBDD]/80 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive ? 'text-[#28B99B]' : 'text-[#BCEBDD]/65'
                          }`}
                        />
                        <span className="truncate flex-1 text-left">{item.label}</span>

                        {item.badge && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-[#F18D78] text-white">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Logout as part of Management group */}
        <div className="pt-1">
          <button
            onClick={() => setShowLogoutConfirm(true)}
            type="button"
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-medium text-[#F7C2AE]/80 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0 text-[#F18D78]" />
            <span>{t.auth.logout}</span>
          </button>
        </div>
      </div>

      {/* Account Info Footer */}
      <div className="p-3 border-t border-[#0B5145] bg-[#073F35]/70 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div
            onClick={() => handleNavClick('settings')}
            className="flex items-center gap-2 min-w-0 cursor-pointer group"
          >
            <div className="w-7 h-7 bg-[#28B99B]/20 text-[#28B99B] font-bold flex items-center justify-center text-xs shrink-0">
              {user.name.charAt(0)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate leading-tight group-hover:text-[#28B99B] transition-colors">
                {user.name}
              </p>
              <p className="text-[10px] text-[#BCEBDD]/60 truncate leading-tight">
                {user.businessName}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar (slides completely out when collapsed so zero icons remain visible) */}
      <aside
        aria-hidden={sidebarCollapsed}
        className={`hidden md:block fixed top-0 left-0 bottom-0 z-40 w-60 transition-transform duration-200 ease-in-out border-r border-[#0B5145] ${
          sidebarCollapsed ? '-translate-x-full pointer-events-none' : 'translate-x-0'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="md:hidden fixed inset-0 z-50 bg-[#073F35]/60 backdrop-blur-xs transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Mobile Drawer */}
      <aside
        className={`md:hidden fixed top-0 left-0 bottom-0 z-50 w-64 max-w-[80vw] transform transition-transform duration-200 ease-in-out shadow-2xl ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>
    </>
  );
};
