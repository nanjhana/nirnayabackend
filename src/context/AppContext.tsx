import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  Language,
  NavigationTab,
  DateRange,
  SalesChannel,
  Product,
  OrderRecord,
  OrderStatus,
  ActionItem,
  UserProfile,
  ToastNotification,
  AnalyticsSummary,
  CsvImportResult,
} from '../types';
import { translations, Translations } from '../translations';
import {
  apiFetch,
  ApiError,
  setInMemoryAccessToken,
  registerUnauthorizedHandler,
} from '../lib/api';
import confetti from 'canvas-confetti';

const initialUserProfile: UserProfile = {
  name: '',
  email: '',
  businessName: '',
  gstin: '',
  phone: '',
  preferredLanguage: 'en',
  primaryChannel: 'Amazon IN',
  hubLocation: '',
  guardrails: {
    maxDiscount: 25,
    minMarginFloor: 15,
    maxAutoPOSpend: 50000,
    emailAlerts: true,
    dailyEmailDigest: true,
    lowStockGuardrail: true,
  },
  privacySettings: {
    behavioralTracking: true,
    locationPersonalization: true,
    crossChannelAnalytics: true,
    deduplicateRecommendations: true,
    maxRecommendationsPerBucket: 3,
  },
  emailPreferences: {
    orderConfirmations: true,
    stockAndDemandAlerts: true,
    pricingAlerts: true,
  },
};

const emptyAnalytics: AnalyticsSummary = {
  totalSales: 0,
  totalOrders: 0,
  totalUnits: 0,
  avgOrderValue: 0,
  totalExpenses: 0,
  actualProfit: 0,
  profitMargin: 0,
  returnRate: 0,
  returnedCount: 0,
  rtoRate: 0,
  rtoCount: 0,
  reverseCourierLoss: 0,
  expenseBreakdown: { cogs: 0, shipping: 0, platformFee: 0, returnsLoss: 0 },
  dailyTrend: [],
  categoryDistribution: [],
  returnReasons: [],
};

interface AppContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Translations;
  currentTab: NavigationTab;
  setCurrentTab: (tab: NavigationTab) => void;
  dateRange: DateRange;
  setDateRange: (range: DateRange) => void;
  channel: SalesChannel;
  setChannel: (channel: SalesChannel) => void;
  products: Product[];
  orders: OrderRecord[];
  analytics: AnalyticsSummary;
  actionItems: ActionItem[];
  dataLoading: boolean;
  authLoading: boolean;
  user: UserProfile;
  isAuthenticated: boolean;
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  signupSeller: (params: {
    email: string;
    password: string;
    name: string;
    businessName: string;
  }) => Promise<void>;
  loginDemo: (sellerKey?: 'angel' | 'apex') => Promise<void>;
  logout: () => Promise<void>;
  simulateExpiredSession: () => Promise<void>;
  refreshSellerData: () => Promise<void>;
  createProduct: (input: Partial<Product>) => Promise<Product>;
  updateProduct: (idOrSku: string, updates: Partial<Product>) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  createOrder: (input: {
    customerName: string;
    city: string;
    pincode: string;
    sku: string;
    quantity?: number;
    amount?: number;
    courierCost?: number;
    channel?: 'amazon' | 'flipkart' | 'meesho' | 'direct';
    paymentMethod?: 'COD' | 'PREPAID';
  }) => Promise<OrderRecord>;
  updateOrderStatus: (orderId: string, status: OrderStatus, returnReason?: string) => Promise<OrderRecord>;
  deleteOrder: (orderId: string) => Promise<void>;
  toggleActionCompleted: (id: string) => Promise<void>;
  refreshActions: () => Promise<void>;
  updateUserProfile: (profile: Partial<UserProfile>) => Promise<void>;
  importCsv: (
    category: 'orders' | 'products' | 'inventory' | 'returns',
    fileName: string,
    csvText: string
  ) => Promise<CsvImportResult>;
  showWelcomeModal: boolean;
  setShowWelcomeModal: (show: boolean) => void;
  showAuthModal: boolean;
  setShowAuthModal: (show: boolean) => void;
  authModalMode: 'signin' | 'signup' | 'forgot';
  setAuthModalMode: (mode: 'signin' | 'signup' | 'forgot') => void;
  showLogoutConfirm: boolean;
  setShowLogoutConfirm: (show: boolean) => void;
  toasts: ToastNotification[];
  addToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  removeToast: (id: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  triggerConfetti: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  mobileSidebarOpen: boolean;
  setMobileSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('nirnaya_sidebar_collapsed') === 'true';
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('nirnaya_language');
    if (saved === 'hi' || saved === 'kn' || saved === 'en') {
      return saved;
    }
    return 'en';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('nirnaya_language', lang);
  };

  const t = translations[language] || translations.en;

  const [currentTab, setCurrentTab] = useState<NavigationTab>('overview');
  const [dateRange, setDateRange] = useState<DateRange>('30d');
  const [channel, setChannel] = useState<SalesChannel>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Seller-isolated data state
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary>(emptyAnalytics);
  const [dataLoading, setDataLoading] = useState<boolean>(false);

  // Auth & Session state (token held strictly in React/JS memory)
  const [user, setUser] = useState<UserProfile>(initialUserProfile);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const [showWelcomeModal, setShowWelcomeModal] = useState<boolean>(() => {
    return localStorage.getItem('nirnaya_seen_welcome') !== 'true';
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (message: string, type: 'success' | 'info' | 'warning' | 'error' = 'info') => {
      const id = Date.now().toString() + Math.random().toString();
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        removeToast(id);
      }, 4500);
    },
    [removeToast]
  );

  const triggerConfetti = useCallback(() => {
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#073F35', '#28B99B', '#BCEBDD', '#F18D78'],
      });
    } catch {
      // fallback safe
    }
  }, []);

  const clearAuthenticatedState = useCallback(() => {
    setInMemoryAccessToken(null);
    setIsAuthenticated(false);
    setProducts([]);
    setOrders([]);
    setActionItems([]);
    setAnalytics(emptyAnalytics);
    setUser(initialUserProfile);
  }, []);

  const expiredToastShownRef = useRef(false);

  useEffect(() => {
    registerUnauthorizedHandler((code, message) => {
      clearAuthenticatedState();
      setShowAuthModal(true);
      setAuthModalMode('signin');
      if (!expiredToastShownRef.current) {
        expiredToastShownRef.current = true;
        addToast(
          code === 'TOKEN_EXPIRED'
            ? 'Your session expired. Please sign in again.'
            : message || 'Authentication required. Please sign in.',
          'warning'
        );
        setTimeout(() => {
          expiredToastShownRef.current = false;
        }, 2000);
      }
    });
  }, [clearAuthenticatedState, addToast]);

  const fetchAnalyticsOnly = useCallback(
    async (range: DateRange, ch: SalesChannel) => {
      const res = await apiFetch<{ summary: AnalyticsSummary }>(
        `/api/analytics/summary?dateRange=${encodeURIComponent(range)}&channel=${encodeURIComponent(ch)}`
      );
      setAnalytics(res.summary);
    },
    []
  );

  const refreshSellerData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [prodRes, ordRes, actRes, analyticsRes, profRes] = await Promise.all([
        apiFetch<{ products: Product[] }>('/api/products'),
        apiFetch<{ orders: OrderRecord[] }>('/api/orders'),
        apiFetch<{ actionItems: ActionItem[] }>('/api/actions'),
        apiFetch<{ summary: AnalyticsSummary }>(
          `/api/analytics/summary?dateRange=${encodeURIComponent(dateRange)}&channel=${encodeURIComponent(channel)}`
        ),
        apiFetch<{ profile: UserProfile }>('/api/seller/profile'),
      ]);
      setProducts(prodRes.products);
      setOrders(ordRes.orders);
      setActionItems(actRes.actionItems);
      setAnalytics(analyticsRes.summary);
      setUser(profRes.profile);
    } finally {
      setDataLoading(false);
    }
  }, [dateRange, channel]);

  // Restore session across page refresh via HttpOnly cookie
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await apiFetch<{
          accessToken: string;
          expiresAt: number;
          seller: UserProfile;
        }>('/api/auth/session', { skipAuthRedirect: true });

        if (!mounted) return;
        setInMemoryAccessToken(res.accessToken);
        setUser(res.seller);
        setIsAuthenticated(true);
      } catch {
        if (!mounted) return;
        clearAuthenticatedState();
      } finally {
        if (mounted) setAuthLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [clearAuthenticatedState]);

  // Load seller data whenever authenticated or filters change
  useEffect(() => {
    if (!isAuthenticated) return;
    refreshSellerData().catch(() => {
      // handled by apiFetch 401 handler or toast
    });
  }, [isAuthenticated, refreshSellerData]);

  // Update analytics immediately when dateRange or channel changes
  useEffect(() => {
    if (!isAuthenticated) return;
    fetchAnalyticsOnly(dateRange, channel).catch(() => {});
  }, [isAuthenticated, dateRange, channel, fetchAnalyticsOnly]);

  const loginWithCredentials = async (email: string, password: string) => {
    const res = await apiFetch<{
      accessToken: string;
      expiresAt: number;
      seller: UserProfile;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRedirect: true,
    });
    setInMemoryAccessToken(res.accessToken);
    setUser(res.seller);
    setIsAuthenticated(true);
    setCurrentTab('overview');
    addToast(
      language === 'hi'
        ? 'सफलतापूर्वक साइन इन किया!'
        : language === 'kn'
        ? 'ಯಶಸ್ವಿಯಾಗಿ ಸೈನ್ ಇನ್ ಆಗಿದೆ!'
        : `Signed in as ${res.seller.businessName}`,
      'success'
    );
  };

  const signupSeller = async (params: {
    email: string;
    password: string;
    name: string;
    businessName: string;
  }) => {
    const res = await apiFetch<{
      accessToken: string;
      expiresAt: number;
      seller: UserProfile;
    }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ ...params, preferredLanguage: language }),
      skipAuthRedirect: true,
    });
    setInMemoryAccessToken(res.accessToken);
    setUser(res.seller);
    setIsAuthenticated(true);
    setCurrentTab('overview');
    addToast(`Account created for ${res.seller.businessName}!`, 'success');
  };

  const loginDemo = async (sellerKey: 'angel' | 'apex' = 'angel') => {
    const res = await apiFetch<{
      accessToken: string;
      expiresAt: number;
      seller: UserProfile;
    }>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ sellerKey }),
      skipAuthRedirect: true,
    });
    setInMemoryAccessToken(res.accessToken);
    setUser(res.seller);
    setIsAuthenticated(true);
    setCurrentTab('overview');
    addToast(`Switched to ${res.seller.businessName}`, 'success');
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
    } catch {
      // ignore network errors on logout
    }
    clearAuthenticatedState();
    setShowLogoutConfirm(false);
    addToast(
      language === 'hi'
        ? 'आप लॉगआउट हो गए हैं'
        : language === 'kn'
        ? 'ನೀವು ಲಾಗ್‌ಔಟ್ ಆಗಿದ್ದೀರಿ'
        : 'You have been logged out',
      'info'
    );
  };

  const simulateExpiredSession = async () => {
    try {
      await apiFetch('/api/auth/expire-session', { method: 'POST', skipAuthRedirect: true });
      // Trigger a protected API call with the now-revoked token to verify real 401 expiry recovery
      await apiFetch('/api/products');
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        addToast('Session expiry simulation failed.', 'error');
      }
    }
  };

  const createProduct = async (input: Partial<Product>): Promise<Product> => {
    const res = await apiFetch<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    await refreshSellerData();
    return res.product;
  };

  const updateProduct = async (idOrSku: string, updates: Partial<Product>): Promise<Product> => {
    const res = await apiFetch<{ product: Product }>(
      `/api/products/${encodeURIComponent(idOrSku)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }
    );
    await refreshSellerData();
    return res.product;
  };

  const deleteProduct = async (id: string): Promise<void> => {
    await apiFetch(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshSellerData();
  };

  const createOrder = async (input: {
    customerName: string;
    city: string;
    pincode: string;
    sku: string;
    quantity?: number;
    amount?: number;
    courierCost?: number;
    channel?: 'amazon' | 'flipkart' | 'meesho' | 'direct';
    paymentMethod?: 'COD' | 'PREPAID';
  }): Promise<OrderRecord> => {
    const res = await apiFetch<{ order: OrderRecord }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    await refreshSellerData();
    return res.order;
  };

  const updateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    returnReason?: string
  ): Promise<OrderRecord> => {
    const res = await apiFetch<{ order: OrderRecord }>(
      `/api/orders/${encodeURIComponent(orderId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, returnReason }),
      }
    );
    await refreshSellerData();
    return res.order;
  };

  const deleteOrder = async (orderId: string): Promise<void> => {
    await apiFetch(`/api/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' });
    await refreshSellerData();
  };

  const toggleActionCompleted = async (id: string): Promise<void> => {
    const res = await apiFetch<{ actionItem: ActionItem }>(
      `/api/actions/${encodeURIComponent(id)}`,
      { method: 'PATCH' }
    );
    setActionItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          if (res.actionItem.completed) {
            triggerConfetti();
          }
          return res.actionItem;
        }
        return item;
      })
    );
  };

  const refreshActions = async (): Promise<void> => {
    const res = await apiFetch<{ actionItems: ActionItem[] }>('/api/actions/refresh', {
      method: 'POST',
    });
    setActionItems(res.actionItems);
  };

  const updateUserProfile = async (updated: Partial<UserProfile>): Promise<void> => {
    const res = await apiFetch<{ profile: UserProfile }>('/api/seller/profile', {
      method: 'PATCH',
      body: JSON.stringify(updated),
    });
    setUser(res.profile);
  };

  const importCsv = async (
    category: 'orders' | 'products' | 'inventory' | 'returns',
    fileName: string,
    csvText: string
  ): Promise<CsvImportResult> => {
    const res = await apiFetch<{ result: CsvImportResult }>('/api/import/csv', {
      method: 'POST',
      body: JSON.stringify({ category, fileName, csvText }),
    });
    await refreshSellerData();
    return res.result;
  };

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t,
        currentTab,
        setCurrentTab,
        dateRange,
        setDateRange,
        channel,
        setChannel,
        products,
        orders,
        analytics,
        actionItems,
        dataLoading,
        authLoading,
        user,
        isAuthenticated,
        loginWithCredentials,
        signupSeller,
        loginDemo,
        logout,
        simulateExpiredSession,
        refreshSellerData,
        createProduct,
        updateProduct,
        deleteProduct,
        createOrder,
        updateOrderStatus,
        deleteOrder,
        toggleActionCompleted,
        refreshActions,
        updateUserProfile,
        importCsv,
        showWelcomeModal,
        setShowWelcomeModal,
        showAuthModal,
        setShowAuthModal,
        authModalMode,
        setAuthModalMode,
        showLogoutConfirm,
        setShowLogoutConfirm,
        toasts,
        addToast,
        removeToast,
        searchQuery,
        setSearchQuery,
        triggerConfetti,
        sidebarCollapsed,
        setSidebarCollapsed: (val) => {
          if (typeof val === 'function') {
            setSidebarCollapsed((prev) => {
              const next = val(prev);
              localStorage.setItem('nirnaya_sidebar_collapsed', String(next));
              return next;
            });
          } else {
            setSidebarCollapsed(val);
            localStorage.setItem('nirnaya_sidebar_collapsed', String(val));
          }
        },
        mobileSidebarOpen,
        setMobileSidebarOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
