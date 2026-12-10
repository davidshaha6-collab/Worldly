import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  CheckCircle2,
  Clock,
  DollarSign,
  Flag,
  Globe,
  LifeBuoy,
  LogOut,
  Megaphone,
  Palette,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  ShieldCheck,
  ShieldOff,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import {
  AccountStatus,
  AdminRecord,
  Advertisement,
  ContentReport,
  HelpArticle,
  HelpCategory,
  HelpQuestion,
  HelpQuestionStatus,
  MonetizationStatus,
  PlatformConfig,
  PlatformTheme,
  PostItem,
  SCHEMA_LIMITS,
  ShortVideoItem,
  StoryItem,
  ThemeCardRadius,
  ThemeSurfaceStyle,
  TransactionRecord,
  TrendingTopic,
  UserProfile,
  WithdrawalRequest,
} from '../types/worldly';
import {
  DEFAULT_PLATFORM_THEME,
  THEME_PRESETS,
  adminAnswerHelpQuestion,
  adminCreateAd,
  adminDeleteAd,
  adminDeleteHelpArticle,
  adminDeleteTrendingTopic,
  adminFetchAdmins,
  adminFetchAllAds,
  adminFetchAllHelpQuestions,
  adminFetchAllPosts,
  adminFetchAllStories,
  adminFetchAllUsers,
  adminFetchAllVideos,
  adminFetchReports,
  adminFetchTransactions,
  adminFetchWithdrawals,
  adminGrantAdminRole,
  adminResolveReport,
  adminReviewWithdrawal,
  adminRevokeAdminRole,
  adminSaveHelpArticle,
  adminSavePlatformConfig,
  adminSavePlatformTheme,
  adminSaveTrendingTopic,
  adminSetAccountStatus,
  adminSetMonetizationStatus,
  adminToggleAdStatus,
  applyPlatformTheme,
  deleteHelpQuestion,
  deletePost,
  deleteShortVideo,
  deleteStory,
  fetchHelpArticles,
  fetchTrendingTopics,
} from '../lib/worldlyService';
import { BrandLogo } from './BrandLogo';
import { MediaAvatar, formatRelativeTime } from './MediaAvatar';

type AdminTab =
  | 'overview'
  | 'design'
  | 'help'
  | 'users'
  | 'content'
  | 'reports'
  | 'monetization'
  | 'withdrawals'
  | 'ads'
  | 'trending'
  | 'transactions';

export function AdminDashboardView({
  adminProfile,
  platformConfig,
  platformTheme,
  onConfigUpdated,
  onThemeUpdated,
  onExitAdmin,
  onLogout,
}: {
  adminProfile: UserProfile;
  platformConfig: PlatformConfig;
  platformTheme: PlatformTheme;
  onConfigUpdated: () => Promise<void>;
  onThemeUpdated: () => Promise<void>;
  onExitAdmin: () => void;
  onLogout: () => Promise<void>;
}) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [videos, setVideos] = useState<ShortVideoItem[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [trending, setTrending] = useState<TrendingTopic[]>([]);
  const [helpQuestions, setHelpQuestions] = useState<HelpQuestion[]>([]);
  const [helpArticles, setHelpArticles] = useState<HelpArticle[]>([]);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Filters & search
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | AccountStatus>('all');
  const [contentSearch, setContentSearch] = useState('');
  const [reportFilter, setReportFilter] = useState<'all' | 'open' | 'resolved' | 'dismissed'>('all');
  const [monetizationFilter, setMonetizationFilter] = useState<'all' | MonetizationStatus>('all');
  const [withdrawalFilter, setWithdrawalFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [customNotes, setCustomNotes] = useState<Record<string, string>>({});

  // Help Centre admin state
  const [helpFilter, setHelpFilter] = useState<'all' | HelpQuestionStatus>('all');
  const [helpSearch, setHelpSearch] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [answerPublicMap, setAnswerPublicMap] = useState<Record<string, boolean>>({});
  const [faqCategory, setFaqCategory] = useState<HelpCategory>('general');
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqPinned, setFaqPinned] = useState(true);

  // Config editor state
  const [cfg, setCfg] = useState<PlatformConfig>(platformConfig);
  const [savingCfg, setSavingCfg] = useState(false);

  // Design & Theme editor state
  const [draftTheme, setDraftTheme] = useState<PlatformTheme>(platformTheme);
  const [savingTheme, setSavingTheme] = useState(false);

  // Ad creator state
  const [adTitle, setAdTitle] = useState('');
  const [adBody, setAdBody] = useState('');
  const [adSponsor, setAdSponsor] = useState('');
  const [adCta, setAdCta] = useState('Learn More');
  const [adUrl, setAdUrl] = useState('https://');
  const [adPlacement, setAdPlacement] = useState<'feed' | 'discover'>('feed');

  // Trending creator state
  const [topicTag, setTopicTag] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [topicCategory, setTopicCategory] = useState('Culture');
  const [topicBoost, setTopicBoost] = useState('100');
  const [topicPinned, setTopicPinned] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [u, adm, p, v, s, r, w, t, a, tr, hq, ha] = await Promise.all([
        adminFetchAllUsers(),
        adminFetchAdmins(),
        adminFetchAllPosts(),
        adminFetchAllVideos(),
        adminFetchAllStories(),
        adminFetchReports(),
        adminFetchWithdrawals(),
        adminFetchTransactions(),
        adminFetchAllAds(),
        fetchTrendingTopics(),
        adminFetchAllHelpQuestions(),
        fetchHelpArticles(),
      ]);
      setUsers(u);
      setAdmins(adm);
      setPosts(p);
      setVideos(v);
      setStories(s);
      setReports(r);
      setWithdrawals(w);
      setTransactions(t);
      setAds(a);
      setTrending(tr);
      setHelpQuestions(hq);
      setHelpArticles(ha);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setCfg(platformConfig);
  }, [platformConfig]);

  useEffect(() => {
    setDraftTheme(platformTheme);
  }, [platformTheme]);

  useEffect(() => {
    if (tab === 'design') {
      applyPlatformTheme(draftTheme);
    } else {
      applyPlatformTheme(platformTheme);
    }
    return () => {
      applyPlatformTheme(platformTheme);
    };
  }, [tab, draftTheme, platformTheme]);

  async function runAdminAction(fn: () => Promise<void>, successMessage: string) {
    setBusyAction(true);
    setError('');
    setNotice('');
    try {
      await fn();
      await loadAll();
      setNotice(successMessage);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Admin operation failed.');
    } finally {
      setBusyAction(false);
    }
  }

  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);

  const totalLegitViews = users.reduce((acc, u) => acc + (u.totalLegitimateViews || 0), 0);
  const totalFlaggedViews = users.reduce((acc, u) => acc + (u.totalFlaggedViews || 0), 0);
  const totalViewsAll = totalLegitViews + totalFlaggedViews;
  const legitViewRate = totalViewsAll > 0 ? Math.round((totalLegitViews / totalViewsAll) * 100) : 100;

  const activeUsersCount = users.filter((u) => u.accountStatus === 'active').length;
  const suspendedOrBannedCount = users.length - activeUsersCount;
  const openReportsCount = reports.filter((r) => r.status === 'open').length;
  const openQuestionsCount = helpQuestions.filter((q) => q.status === 'open').length;
  const pendingWithdrawalsCount = withdrawals.filter((w) => w.status === 'pending').length;
  const pendingMonetizationUsers = users.filter((u) => u.monetizationStatus === 'pending');
  const totalPaidOutUsd = transactions
    .filter((t) => t.type === 'withdrawal_payout' && t.status === 'completed')
    .reduce((acc, t) => acc + (t.amountUsd || 0), 0);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userStatusFilter !== 'all' && u.accountStatus !== userStatusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userStatusFilter]);

  const filteredPosts = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter(
      (p) =>
        p.content.toLowerCase().includes(q) ||
        p.authorUsername.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q)
    );
  }, [posts, contentSearch]);

  const filteredVideos = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.authorUsername.toLowerCase().includes(q) ||
        v.authorName.toLowerCase().includes(q)
    );
  }, [videos, contentSearch]);

  const filteredStories = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    if (!q) return stories;
    return stories.filter(
      (s) =>
        (s.caption || '').toLowerCase().includes(q) ||
        s.authorUsername.toLowerCase().includes(q) ||
        s.authorName.toLowerCase().includes(q)
    );
  }, [stories, contentSearch]);

  const filteredReports = useMemo(
    () => reports.filter((r) => reportFilter === 'all' || r.status === reportFilter),
    [reports, reportFilter]
  );

  const filteredMonetizationUsers = useMemo(
    () => users.filter((u) => monetizationFilter === 'all' || u.monetizationStatus === monetizationFilter),
    [users, monetizationFilter]
  );

  const filteredWithdrawals = useMemo(
    () => withdrawals.filter((w) => withdrawalFilter === 'all' || w.status === withdrawalFilter),
    [withdrawals, withdrawalFilter]
  );

  const filteredHelpQuestions = useMemo(() => {
    const q = helpSearch.trim().toLowerCase();
    return helpQuestions.filter((item) => {
      if (helpFilter !== 'all' && item.status !== helpFilter) return false;
      if (!q) return true;
      return (
        item.subject.toLowerCase().includes(q) ||
        item.question.toLowerCase().includes(q) ||
        item.askerName.toLowerCase().includes(q) ||
        item.askerUsername.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [helpQuestions, helpFilter, helpSearch]);

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingCfg(true);
    setNotice('');
    setError('');
    try {
      await adminSavePlatformConfig(adminProfile.uid, cfg);
      await onConfigUpdated();
      setNotice('Platform monetization rules updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update platform config.');
    } finally {
      setSavingCfg(false);
    }
  }

  async function handleSaveTheme(e: React.FormEvent) {
    e.preventDefault();
    setSavingTheme(true);
    setNotice('');
    setError('');
    try {
      await adminSavePlatformTheme(adminProfile.uid, draftTheme);
      applyPlatformTheme(draftTheme);
      await onThemeUpdated();
      setNotice('App design and color theme published live to all WORLDLY users.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save app theme.');
    } finally {
      setSavingTheme(false);
    }
  }

  function handleResetThemeDraft() {
    setDraftTheme(DEFAULT_PLATFORM_THEME);
    applyPlatformTheme(DEFAULT_PLATFORM_THEME);
    setNotice('Reset design preview to WORLDLY default palette. Click Publish Design Update to apply live.');
  }

  async function handleCreateAd(e: React.FormEvent) {
    e.preventDefault();
    await runAdminAction(async () => {
      await adminCreateAd(adminProfile.uid, {
        title: adTitle,
        body: adBody,
        sponsorName: adSponsor,
        ctaLabel: adCta,
        targetUrl: adUrl,
        placement: adPlacement,
      });
      setAdTitle('');
      setAdBody('');
      setAdSponsor('');
      setAdUrl('https://');
    }, 'Advertisement published.');
  }

  async function handleCreateTrending(e: React.FormEvent) {
    e.preventDefault();
    await runAdminAction(async () => {
      await adminSaveTrendingTopic(adminProfile.uid, {
        tag: topicTag,
        title: topicTitle,
        category: topicCategory,
        boostScore: Number(topicBoost) || 0,
        isPinned: topicPinned,
      });
      setTopicTag('');
      setTopicTitle('');
    }, 'Trending topic saved.');
  }

  async function handleCreateFaq(e: React.FormEvent) {
    e.preventDefault();
    await runAdminAction(async () => {
      await adminSaveHelpArticle(adminProfile.uid, {
        category: faqCategory,
        question: faqQuestion,
        answer: faqAnswer,
        isPinned: faqPinned,
      });
      setFaqQuestion('');
      setFaqAnswer('');
    }, 'Official Help Centre FAQ published.');
  }

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Platform Stats', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'design', label: 'App Design & Theme', icon: <Palette className="w-4 h-4" /> },
    { id: 'help', label: 'Help Centre Q&A', icon: <LifeBuoy className="w-4 h-4" />, badge: openQuestionsCount },
    { id: 'users', label: 'Users & Access', icon: <Users className="w-4 h-4" /> },
    { id: 'content', label: 'Content & Stories', icon: <Video className="w-4 h-4" /> },
    { id: 'reports', label: 'Reported Content', icon: <Flag className="w-4 h-4" />, badge: openReportsCount },
    {
      id: 'monetization',
      label: 'Monetization',
      icon: <Sliders className="w-4 h-4" />,
      badge: pendingMonetizationUsers.length,
    },
    {
      id: 'withdrawals',
      label: 'Withdrawals',
      icon: <DollarSign className="w-4 h-4" />,
      badge: pendingWithdrawalsCount,
    },
    { id: 'ads', label: 'Advertisements', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'trending', label: 'Trending Control', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'transactions', label: 'Transactions', icon: <CheckCircle2 className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen text-white flex flex-col">
      {/* Separate Admin Top Header */}
      <header className="sticky top-0 z-30 h-16 px-4 lg:px-8 border-b border-white/[0.08] glass-bar flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl brand-gradient-bg flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold tracking-tight truncate">
              WORLDLY Administrator Console
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              Authorized Session · @{adminProfile.username}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAll}
            disabled={loading || busyAction}
            className="min-h-[38px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onExitAdmin}
            className="min-h-[38px] px-3.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-xs font-semibold text-blue-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Exit to WORLDLY
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-red-500/20 text-slate-300 hover:text-red-300 flex items-center justify-center cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-8 py-6 grid lg:grid-cols-12 gap-6">
        {/* Sidebar Nav */}
        <aside className="lg:col-span-3 space-y-1">
          <div className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar pb-2 lg:pb-0">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  tab === item.id
                    ? 'brand-gradient-bg text-white'
                    : 'bg-[#08090e] lg:bg-transparent border border-white/[0.06] lg:border-0 text-slate-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-black/40 text-[11px] font-mono-tabular">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="lg:col-span-9 space-y-5">
          {notice && (
            <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300">
              {notice}
            </div>
          )}
          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Total Users</p>
                  <p className="text-2xl font-bold font-mono-tabular mt-1">{users.length}</p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                    {activeUsersCount} active · {suspendedOrBannedCount} restricted
                  </p>
                </div>
                <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Content Volume</p>
                  <p className="text-2xl font-bold font-mono-tabular mt-1">
                    {posts.length + videos.length + stories.length}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                    {posts.length} posts · {videos.length} videos · {stories.length} stories
                  </p>
                </div>
                <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Verified Views</p>
                  <p className="text-2xl font-bold font-mono-tabular mt-1">{totalLegitViews}</p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                    {legitViewRate}% legit · {totalFlaggedViews} flagged
                  </p>
                </div>
                <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Payouts & Safety</p>
                  <p className="text-2xl font-bold font-mono-tabular mt-1">${totalPaidOutUsd.toFixed(2)}</p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                    {openReportsCount} open reports · {pendingWithdrawalsCount} payouts
                  </p>
                </div>
              </div>

              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold">Pending Action Queues</h3>
                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setTab('reports')}
                    className="p-4 rounded-xl bg-[#0c0e16] border border-white/[0.06] hover:border-blue-500/40 text-left cursor-pointer"
                  >
                    <p className="text-slate-400">Reported Content</p>
                    <p className="text-lg font-bold font-mono-tabular mt-1">{openReportsCount} open</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('monetization')}
                    className="p-4 rounded-xl bg-[#0c0e16] border border-white/[0.06] hover:border-blue-500/40 text-left cursor-pointer"
                  >
                    <p className="text-slate-400">Creator Applications</p>
                    <p className="text-lg font-bold font-mono-tabular mt-1">
                      {pendingMonetizationUsers.length} pending
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('withdrawals')}
                    className="p-4 rounded-xl bg-[#0c0e16] border border-white/[0.06] hover:border-blue-500/40 text-left cursor-pointer"
                  >
                    <p className="text-slate-400">Withdrawal Requests</p>
                    <p className="text-lg font-bold font-mono-tabular mt-1">
                      {pendingWithdrawalsCount} awaiting review
                    </p>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'design' && (
            <form onSubmit={handleSaveTheme} className="space-y-5">
              {/* Preset Palettes */}
              <section className="surface-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold">Curated Theme Presets</h3>
                    <p className="text-xs text-slate-400">
                      Preview a palette instantly, fine-tune colors below, and publish live to every user.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetThemeDraft}
                    className="min-h-[36px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Default
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {THEME_PRESETS.map((preset) => {
                    const isSelected =
                      draftTheme.primaryColor.toLowerCase() === preset.theme.primaryColor.toLowerCase() &&
                      draftTheme.secondaryColor.toLowerCase() === preset.theme.secondaryColor.toLowerCase() &&
                      draftTheme.backgroundColor.toLowerCase() === preset.theme.backgroundColor.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() =>
                          setDraftTheme({
                            ...preset.theme,
                            brandTagline: draftTheme.brandTagline || preset.theme.brandTagline,
                          })
                        }
                        className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'brand-gradient-soft border-white/35'
                            : 'bg-black/35 border-white/[0.08] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-xs font-semibold text-white">{preset.name}</span>
                          <div className="flex items-center gap-1">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: preset.theme.primaryColor }}
                            />
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: preset.theme.secondaryColor }}
                            />
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: preset.theme.accentColor }}
                            />
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 capitalize">
                          {preset.theme.surfaceStyle} · {preset.theme.cardRadius} corners
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Color Pickers */}
              <section className="surface-card rounded-2xl p-5 space-y-4">
                <h3 className="font-display text-base font-bold">Color Palette Controls</h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(
                    [
                      { key: 'primaryColor', label: 'Primary Color' },
                      { key: 'secondaryColor', label: 'Secondary Gradient' },
                      { key: 'accentColor', label: 'Highlight Accent' },
                      { key: 'backgroundColor', label: 'App Canvas Background' },
                      { key: 'surfaceColor', label: 'Card Surface' },
                      { key: 'textColor', label: 'Primary Text' },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.key}
                      className="p-3 rounded-xl bg-black/35 border border-white/[0.08] space-y-2"
                    >
                      <label className="block text-xs font-medium text-slate-300">{item.label}</label>
                      <div className="flex items-center gap-2.5">
                        <input
                          type="color"
                          value={draftTheme[item.key]}
                          onChange={(e) =>
                            setDraftTheme((prev) => ({ ...prev, [item.key]: e.target.value }))
                          }
                          aria-label={item.label}
                          className="w-10 h-9 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={draftTheme[item.key]}
                          maxLength={7}
                          onChange={(e) =>
                            setDraftTheme((prev) => ({ ...prev, [item.key]: e.target.value }))
                          }
                          className="w-full min-h-[36px] px-2.5 bg-[#05060a] border border-white/10 rounded-lg text-xs font-mono-tabular text-white uppercase focus:outline-none focus:border-white/30"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Layout, Material & Tagline */}
              <section className="surface-card rounded-2xl p-5 space-y-4">
                <h3 className="font-display text-base font-bold">Layout, Surface & Branding</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-300">Card Corner Radius</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['sharp', 'rounded', 'pill'] as ThemeCardRadius[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setDraftTheme((prev) => ({ ...prev, cardRadius: opt }))}
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                            draftTheme.cardRadius === opt
                              ? 'brand-gradient-bg border-transparent text-white'
                              : 'bg-black/35 border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-300">Surface Material</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['glass', 'solid', 'gradient'] as ThemeSurfaceStyle[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setDraftTheme((prev) => ({ ...prev, surfaceStyle: opt }))}
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                            draftTheme.surfaceStyle === opt
                              ? 'brand-gradient-bg border-transparent text-white'
                              : 'bg-black/35 border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 items-end">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">
                      Platform Brand Tagline
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      required
                      value={draftTheme.brandTagline}
                      onChange={(e) =>
                        setDraftTheme((prev) => ({ ...prev, brandTagline: e.target.value }))
                      }
                      placeholder="One World. One Platform."
                      className="w-full min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-white/30"
                    />
                  </div>

                  <label className="min-h-[42px] px-3.5 rounded-xl bg-black/35 border border-white/[0.08] flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs font-medium text-slate-200 inline-flex items-center gap-2">
                      <Sparkles className="w-4 h-4 brand-accent-text" />
                      Ambient Hero Color Glow
                    </span>
                    <input
                      type="checkbox"
                      checked={draftTheme.showHeroGlow}
                      onChange={(e) =>
                        setDraftTheme((prev) => ({ ...prev, showHeroGlow: e.target.checked }))
                      }
                      className="w-4 h-4 cursor-pointer"
                    />
                  </label>
                </div>
              </section>

              {/* Live App Preview Card */}
              <section className="surface-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <BrandLogo size="md" showTagline tagline={draftTheme.brandTagline || 'One World. One Platform.'} />
                  <span className="text-xs text-slate-400">Live App Preview</span>
                </div>
                <div className="p-4 rounded-xl border border-white/[0.08] bg-black/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">Creator Stream Preview</p>
                    <p className="text-xs text-slate-300">
                      Exploring global stories with <span className="brand-accent-text font-medium">#worldly</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="min-h-[36px] px-4 rounded-xl brand-gradient-soft border text-xs font-semibold inline-flex items-center">
                      Secondary Pill
                    </span>
                    <span className="min-h-[36px] px-4 rounded-xl brand-gradient-bg text-xs font-semibold text-white inline-flex items-center">
                      Primary Action
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTheme(platformTheme);
                      applyPlatformTheme(platformTheme);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 cursor-pointer"
                  >
                    Discard Unsaved Changes
                  </button>
                  <button
                    type="submit"
                    disabled={savingTheme}
                    className="min-h-[42px] px-6 rounded-xl brand-gradient-bg text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-50 shadow-lg"
                  >
                    {savingTheme ? 'Publishing Theme...' : 'Publish Design Update'}
                  </button>
                </div>
              </section>
            </form>
          )}

          {tab === 'help' && (
            <div className="space-y-5">
              {/* User Support Questions Queue */}
              <section className="surface-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold">Help Centre Questions Queue</h3>
                    <p className="text-xs text-slate-400">
                      Answer user questions directly, notify them automatically, and optionally publish helpful replies to the public FAQ.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={helpSearch}
                        onChange={(e) => setHelpSearch(e.target.value)}
                        placeholder="Search questions or @user"
                        className="min-h-[36px] pl-8 pr-3 bg-[#05060a] border border-white/10 rounded-xl text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-white/25"
                      />
                    </div>
                    <select
                      value={helpFilter}
                      onChange={(e) => setHelpFilter(e.target.value as 'all' | HelpQuestionStatus)}
                      className="min-h-[36px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-xs text-white"
                    >
                      <option value="all">All ({helpQuestions.length})</option>
                      <option value="open">Open ({openQuestionsCount})</option>
                      <option value="answered">Answered</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                </div>

                {filteredHelpQuestions.length === 0 ? (
                  <p className="text-xs text-slate-500">No user support questions match this filter.</p>
                ) : (
                  <div className="space-y-4">
                    {filteredHelpQuestions.map((hq) => {
                      const draftVal = answerDrafts[hq.id] ?? hq.answer ?? '';
                      const isPublicVal = answerPublicMap[hq.id] ?? hq.isPublic;
                      return (
                        <article
                          key={hq.id}
                          className="p-4 rounded-xl bg-black/35 border border-white/[0.08] space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <MediaAvatar src={hq.askerAvatar} alt={hq.askerName} size="sm" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-white truncate">
                                  {hq.askerName}{' '}
                                  <span className="text-slate-400 font-normal">@{hq.askerUsername}</span>
                                </p>
                                <p className="text-[11px] text-slate-400 capitalize">
                                  {hq.category} · {formatRelativeTime(hq.createdAt?.toMillis?.())}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-semibold capitalize ${
                                  hq.status === 'open'
                                    ? 'text-amber-400'
                                    : hq.status === 'answered'
                                      ? 'text-emerald-400'
                                      : 'text-slate-400'
                                }`}
                              >
                                {hq.status === 'answered' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5" />
                                )}
                                {hq.status}
                              </span>
                              {hq.isPublic && hq.status === 'answered' && (
                                <span className="text-[11px] text-cyan-300 inline-flex items-center gap-1">
                                  <Globe className="w-3 h-3" /> Public FAQ
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() =>
                                  runAdminAction(() => deleteHelpQuestion(hq.id), 'Help question deleted.')
                                }
                                aria-label="Delete question"
                                className="w-8 h-8 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-300 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <h4 className="text-sm font-bold text-white">{hq.subject}</h4>
                            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                              {hq.question}
                            </p>
                          </div>

                          <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                            <textarea
                              rows={3}
                              maxLength={SCHEMA_LIMITS.HELP_ANSWER_MAX}
                              value={draftVal}
                              onChange={(e) =>
                                setAnswerDrafts((prev) => ({ ...prev, [hq.id]: e.target.value }))
                              }
                              placeholder="Write your official Help Centre reply..."
                              className="w-full p-3 bg-[#05060a] border border-white/10 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/25 resize-none"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={isPublicVal}
                                  onChange={(e) =>
                                    setAnswerPublicMap((prev) => ({ ...prev, [hq.id]: e.target.checked }))
                                  }
                                  className="rounded cursor-pointer"
                                />
                                Show answer publicly in Help Centre FAQ
                              </label>

                              <div className="flex items-center gap-2">
                                {hq.status !== 'closed' && (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() =>
                                      runAdminAction(
                                        () =>
                                          adminAnswerHelpQuestion({
                                            admin: adminProfile,
                                            question: hq,
                                            answer: draftVal,
                                            isPublic: false,
                                            status: 'closed',
                                          }),
                                        `Closed question from @${hq.askerUsername}.`
                                      )
                                    }
                                    className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-50"
                                  >
                                    Close
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyAction || draftVal.trim().length < 2}
                                  onClick={() =>
                                    runAdminAction(
                                      () =>
                                        adminAnswerHelpQuestion({
                                          admin: adminProfile,
                                          question: hq,
                                          answer: draftVal,
                                          isPublic: isPublicVal,
                                          status: 'answered',
                                        }),
                                      `Answer sent to @${hq.askerUsername}.`
                                    )
                                  }
                                  className="min-h-[36px] px-4 rounded-lg brand-gradient-bg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  {hq.status === 'answered' ? 'Update Answer' : 'Send Answer'}
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Official FAQ Builder */}
              <form onSubmit={handleCreateFaq} className="surface-card p-5 space-y-4">
                <div>
                  <h3 className="font-display text-base font-bold">Publish Official Help Centre FAQ</h3>
                  <p className="text-xs text-slate-400">
                    Create reusable Help Centre answers visible to all users right away.
                  </p>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <select
                    value={faqCategory}
                    onChange={(e) => setFaqCategory(e.target.value as HelpCategory)}
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-xs sm:text-sm text-white"
                  >
                    <option value="general">Category: General</option>
                    <option value="account">Category: Account & Safety</option>
                    <option value="monetization">Category: Monetization & Payouts</option>
                    <option value="content">Category: Feed, Reels & Stories</option>
                    <option value="technical">Category: App & Technical</option>
                  </select>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={SCHEMA_LIMITS.HELP_ARTICLE_Q_MAX}
                    value={faqQuestion}
                    onChange={(e) => setFaqQuestion(e.target.value)}
                    placeholder="FAQ Question (e.g. How do payouts work?)"
                    className="sm:col-span-2 min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
                  />
                </div>

                <textarea
                  rows={3}
                  required
                  minLength={2}
                  maxLength={SCHEMA_LIMITS.HELP_ARTICLE_A_MAX}
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  placeholder="Write the official Help Centre answer..."
                  className="w-full p-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white resize-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={faqPinned}
                      onChange={(e) => setFaqPinned(e.target.checked)}
                      className="rounded cursor-pointer"
                    />
                    Pin FAQ at top of Help Centre
                  </label>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="min-h-[40px] px-4 rounded-xl brand-gradient-bg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    Publish FAQ
                  </button>
                </div>
              </form>

              {/* Published FAQs List */}
              <section className="surface-card p-5 space-y-3">
                <h3 className="font-display text-base font-bold">
                  Published Help Centre FAQs ({helpArticles.length})
                </h3>
                {helpArticles.length === 0 ? (
                  <p className="text-xs text-slate-500">No custom FAQ articles published yet.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {helpArticles.map((art) => (
                      <div key={art.id} className="py-3 flex items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-white">
                            {art.question}{' '}
                            <span className="text-xs font-normal text-slate-400 capitalize">
                              · {art.category} {art.isPinned ? '· Pinned' : ''}
                            </span>
                          </p>
                          <p className="text-xs text-slate-300 line-clamp-2">{art.answer}</p>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            runAdminAction(() => adminDeleteHelpArticle(art.id), 'FAQ article deleted.')
                          }
                          aria-label="Delete FAQ"
                          className="w-9 h-9 rounded-lg bg-red-600/20 text-red-300 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-5">
              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="font-display text-base font-bold">Manage Users & Account Access</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search name, @handle, UID"
                        className="min-h-[36px] pl-8 pr-3 bg-[#05060a] border border-white/10 rounded-xl text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <select
                      value={userStatusFilter}
                      onChange={(e) => setUserStatusFilter(e.target.value as 'all' | AccountStatus)}
                      className="min-h-[36px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-xs text-white"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                      <option value="banned">Banned</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">User</th>
                        <th className="py-2.5 px-3 font-medium">Status</th>
                        <th className="py-2.5 px-3 font-medium">Role</th>
                        <th className="py-2.5 px-3 font-medium text-right">Verified Views</th>
                        <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredUsers.map((u) => {
                        const hasDelegatedAdmin = adminUidSet.has(u.uid);
                        return (
                          <tr key={u.uid}>
                            <td className="py-3 pr-4">
                              <div className="flex items-center gap-2.5">
                                <MediaAvatar src={u.avatarUrl} alt={u.displayName} size="sm" />
                                <div>
                                  <p className="font-semibold text-white">{u.displayName}</p>
                                  <p className="text-slate-400">@{u.username}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 capitalize">
                              <span
                                className={
                                  u.accountStatus === 'active'
                                    ? 'text-blue-400'
                                    : u.accountStatus === 'suspended'
                                      ? 'text-amber-400'
                                      : 'text-red-400'
                                }
                              >
                                {u.accountStatus}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              {u.uid === adminProfile.uid || hasDelegatedAdmin ? (
                                <span className="text-purple-300 font-medium">Admin</span>
                              ) : (
                                <span className="text-slate-400 capitalize">{u.monetizationStatus}</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono-tabular">{u.totalLegitimateViews}</td>
                            <td className="py-3 pl-3 text-right">
                              <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                                {u.uid !== adminProfile.uid && (
                                  <>
                                    {u.accountStatus !== 'active' ? (
                                      <button
                                        type="button"
                                        disabled={busyAction}
                                        onClick={() =>
                                          runAdminAction(
                                            () => adminSetAccountStatus(u.uid, 'active'),
                                            `Activated @${u.username}`
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-blue-600/20 text-blue-300 hover:bg-blue-600/30 cursor-pointer disabled:opacity-50"
                                      >
                                        Activate
                                      </button>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          disabled={busyAction}
                                          onClick={() =>
                                            runAdminAction(
                                              () => adminSetAccountStatus(u.uid, 'suspended'),
                                              `Suspended @${u.username}`
                                            )
                                          }
                                          className="px-2.5 py-1.5 rounded-lg bg-amber-600/20 text-amber-300 hover:bg-amber-600/30 cursor-pointer disabled:opacity-50"
                                        >
                                          Suspend
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busyAction}
                                          onClick={() =>
                                            runAdminAction(
                                              () => adminSetAccountStatus(u.uid, 'banned'),
                                              `Banned @${u.username}`
                                            )
                                          }
                                          className="px-2.5 py-1.5 rounded-lg bg-red-600/20 text-red-300 hover:bg-red-600/30 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                        >
                                          <Ban className="w-3 h-3" /> Ban
                                        </button>
                                      </>
                                    )}
                                    {hasDelegatedAdmin ? (
                                      <button
                                        type="button"
                                        disabled={busyAction}
                                        onClick={() =>
                                          runAdminAction(
                                            () => adminRevokeAdminRole(u.uid),
                                            `Revoked admin role from @${u.username}`
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-300 hover:bg-white/15 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                      >
                                        <ShieldOff className="w-3 h-3" /> Revoke Admin
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={busyAction || u.accountStatus !== 'active'}
                                        onClick={() =>
                                          runAdminAction(
                                            () => adminGrantAdminRole(adminProfile.uid, u),
                                            `Granted admin access to @${u.username}`
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-purple-600/20 text-purple-300 hover:bg-purple-600/30 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                                      >
                                        <ShieldCheck className="w-3 h-3" /> Make Admin
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold">Delegated Administrators ({admins.length})</h3>
                {admins.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No delegated administrator records created yet. Grant admin access to any active user above.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {admins.map((adm) => (
                      <div key={adm.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-medium text-white">{adm.email}</p>
                          <p className="text-slate-500 font-mono-tabular">UID: {adm.uid}</p>
                        </div>
                        {adm.uid !== adminProfile.uid && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              runAdminAction(
                                () => adminRevokeAdminRole(adm.uid),
                                `Revoked admin access for ${adm.email}`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-red-600/20 text-red-300 hover:bg-red-600/30 cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'content' && (
            <div className="space-y-5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={contentSearch}
                  onChange={(e) => setContentSearch(e.target.value)}
                  placeholder="Filter posts, short videos, or stories by text or @author..."
                  className="w-full min-h-[42px] pl-10 pr-4 bg-[#08090e] border border-white/10 rounded-xl text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-base font-bold">Posts Moderation ({filteredPosts.length})</h3>
                {filteredPosts.length === 0 ? (
                  <p className="text-xs text-slate-500">No posts match this filter.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {filteredPosts.map((p) => (
                      <div key={p.id} className="py-3 flex items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs text-slate-400">
                            <span className="font-semibold text-white">@{p.authorUsername}</span> ·{' '}
                            {formatRelativeTime(p.createdAt?.toMillis?.())}
                          </p>
                          <p className="text-sm text-slate-200 line-clamp-2">
                            {p.content || `[${p.mediaType} post]`}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => runAdminAction(() => deletePost(p.id), 'Post deleted.')}
                          className="min-h-[36px] px-3 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs text-red-300 inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-base font-bold">
                  Short Videos Moderation ({filteredVideos.length})
                </h3>
                {filteredVideos.length === 0 ? (
                  <p className="text-xs text-slate-500">No short videos match this filter.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {filteredVideos.map((v) => (
                      <div key={v.id} className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{v.title}</p>
                          <p className="text-xs text-slate-400 font-mono-tabular">
                            @{v.authorUsername} · {v.legitimateViewsCount} verified / {v.flaggedViewsCount} flagged
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => runAdminAction(() => deleteShortVideo(v.id), 'Video deleted.')}
                          className="min-h-[36px] px-3 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs text-red-300 inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-base font-bold">
                  24-Hour Stories Moderation ({filteredStories.length})
                </h3>
                {filteredStories.length === 0 ? (
                  <p className="text-xs text-slate-500">No stories match this filter.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {filteredStories.map((s) => (
                      <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">
                            {s.caption || `${s.mediaType.toUpperCase()} story`}
                          </p>
                          <p className="text-xs text-slate-400 font-mono-tabular">
                            @{s.authorUsername} · {s.viewsCount} views · {s.status}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => runAdminAction(() => deleteStory(s.id), 'Story deleted.')}
                          className="min-h-[36px] px-3 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs text-red-300 inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold">Reported Content Queue</h3>
                <select
                  value={reportFilter}
                  onChange={(e) => setReportFilter(e.target.value as 'all' | 'open' | 'resolved' | 'dismissed')}
                  className="min-h-[36px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-xs text-white"
                >
                  <option value="all">All Reports ({reports.length})</option>
                  <option value="open">Open ({openReportsCount})</option>
                  <option value="resolved">Resolved</option>
                  <option value="dismissed">Dismissed</option>
                </select>
              </div>
              {filteredReports.length === 0 ? (
                <p className="text-xs text-slate-500">No reports match this filter.</p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {filteredReports.map((r) => (
                    <div key={r.id} className="py-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-white uppercase">{r.targetType}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-400">Reason: {r.reason}</span>
                            <span className="text-slate-500">·</span>
                            <span
                              className={
                                r.status === 'open'
                                  ? 'text-amber-400'
                                  : r.status === 'resolved'
                                    ? 'text-blue-400'
                                    : 'text-slate-400'
                              }
                            >
                              {r.status}
                            </span>
                          </div>
                          {r.details && <p className="text-xs text-slate-300">{r.details}</p>}
                          {r.resolutionNote && (
                            <p className="text-xs text-blue-300">Resolution: {r.resolutionNote}</p>
                          )}
                          <p className="text-[11px] text-slate-500 font-mono-tabular">Target ID: {r.targetId}</p>
                        </div>

                        {r.status === 'open' && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <input
                              type="text"
                              value={customNotes[r.id] || ''}
                              onChange={(e) => setCustomNotes({ ...customNotes, [r.id]: e.target.value })}
                              placeholder="Optional resolution note"
                              className="min-h-[36px] px-3 bg-[#05060a] border border-white/10 rounded-lg text-xs text-white placeholder:text-slate-600"
                            />
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                runAdminAction(
                                  () =>
                                    adminResolveReport(
                                      adminProfile.uid,
                                      r,
                                      'resolved',
                                      customNotes[r.id] || 'Removed violating content/account',
                                      true
                                    ),
                                  'Report resolved and target actioned.'
                                )
                              }
                              className="min-h-[36px] px-3 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs font-medium text-red-300 cursor-pointer"
                            >
                              Remove & Resolve
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                runAdminAction(
                                  () =>
                                    adminResolveReport(
                                      adminProfile.uid,
                                      r,
                                      'dismissed',
                                      customNotes[r.id] || 'No violation found',
                                      false
                                    ),
                                  'Report dismissed.'
                                )
                              }
                              className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'monetization' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveConfig}
                className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-4"
              >
                <h3 className="font-display text-base font-bold">Revenue-Sharing & Anti-Bot Configuration</h3>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">RPM Rate (USD per 1k views)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="100"
                      value={cfg.rpmRateUsd}
                      onChange={(e) => setCfg({ ...cfg, rpmRateUsd: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-sm font-mono-tabular text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Creator Share (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={cfg.creatorSharePercent}
                      onChange={(e) => setCfg({ ...cfg, creatorSharePercent: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-sm font-mono-tabular text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Min Eligible Views</label>
                    <input
                      type="number"
                      min="0"
                      value={cfg.minEligibleViews}
                      onChange={(e) => setCfg({ ...cfg, minEligibleViews: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-sm font-mono-tabular text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Min Followers Required</label>
                    <input
                      type="number"
                      min="0"
                      max="10000000"
                      step="100"
                      value={cfg.minFollowers ?? 10000}
                      onChange={(e) => setCfg({ ...cfg, minFollowers: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-sm font-mono-tabular text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Min Withdrawal (USD)</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={cfg.minWithdrawalUsd}
                      onChange={(e) => setCfg({ ...cfg, minWithdrawalUsd: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-sm font-mono-tabular text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Min Watch Threshold (sec)</label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={cfg.minWatchSeconds}
                      onChange={(e) => setCfg({ ...cfg, minWatchSeconds: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-sm font-mono-tabular text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingCfg}
                  className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {savingCfg ? 'Saving...' : 'Save Monetization Config'}
                </button>
              </form>

              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-base font-bold">Creator Monetization Eligibility</h3>
                  <select
                    value={monetizationFilter}
                    onChange={(e) => setMonetizationFilter(e.target.value as 'all' | MonetizationStatus)}
                    className="min-h-[36px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-xs text-white"
                  >
                    <option value="all">All Creators</option>
                    <option value="pending">Pending ({pendingMonetizationUsers.length})</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="none">Not Applied</option>
                  </select>
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {filteredMonetizationUsers.map((u) => {
                    const requiredFollowers = cfg.minFollowers ?? 10000;
                    const meetsFollowers = (u.followersCount || 0) >= requiredFollowers;
                    return (
                      <div key={u.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-white">
                            {u.displayName} <span className="text-slate-400">@{u.username}</span>
                          </p>
                          <p className="text-xs text-slate-400 font-mono-tabular">
                            Status: {u.monetizationStatus} · {(u.followersCount || 0).toLocaleString()} /{' '}
                            {requiredFollowers.toLocaleString()} followers · {u.totalLegitimateViews} verified /{' '}
                            {u.totalFlaggedViews} flagged views
                          </p>
                          {!meetsFollowers && (
                            <p className="text-[11px] text-amber-400 mt-0.5">
                              Below {requiredFollowers.toLocaleString()} follower threshold
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyAction || !meetsFollowers}
                            title={
                              meetsFollowers
                                ? 'Approve creator monetization'
                                : `Requires at least ${requiredFollowers.toLocaleString()} followers`
                            }
                            onClick={() =>
                              runAdminAction(
                                () => adminSetMonetizationStatus(adminProfile, u, 'approved', requiredFollowers),
                                `Approved monetization for @${u.username}`
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-xs text-blue-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              runAdminAction(
                                () => adminSetMonetizationStatus(adminProfile, u, 'rejected', requiredFollowers),
                                `Rejected monetization for @${u.username}`
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-slate-300 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'withdrawals' && (
            <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold">Withdrawal Requests</h3>
                <select
                  value={withdrawalFilter}
                  onChange={(e) =>
                    setWithdrawalFilter(e.target.value as 'all' | 'pending' | 'approved' | 'rejected')
                  }
                  className="min-h-[36px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-xs text-white"
                >
                  <option value="all">All Requests ({withdrawals.length})</option>
                  <option value="pending">Pending ({pendingWithdrawalsCount})</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              {filteredWithdrawals.length === 0 ? (
                <p className="text-xs text-slate-500">No withdrawal requests match this filter.</p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {filteredWithdrawals.map((w) => (
                    <div key={w.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-white">
                          {w.creatorName} (@{w.creatorUsername}) ·{' '}
                          <span className="font-mono-tabular text-blue-300">${w.amountUsd.toFixed(2)}</span>
                        </p>
                        <p className="text-xs text-slate-400">
                          {w.payoutMethod}: {w.payoutDestination} · Status:{' '}
                          <span className="capitalize text-white">{w.status}</span>
                        </p>
                        {w.adminNote && <p className="text-xs text-slate-300">Note: {w.adminNote}</p>}
                      </div>
                      {w.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={customNotes[w.id] || ''}
                            onChange={(e) => setCustomNotes({ ...customNotes, [w.id]: e.target.value })}
                            placeholder="Optional payout note"
                            className="min-h-[36px] px-3 bg-[#05060a] border border-white/10 rounded-lg text-xs text-white placeholder:text-slate-600"
                          />
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              runAdminAction(
                                () =>
                                  adminReviewWithdrawal({
                                    admin: adminProfile,
                                    withdrawal: w,
                                    decision: 'approved',
                                    adminNote: customNotes[w.id] || 'Verified & paid',
                                  }),
                                `Approved $${w.amountUsd.toFixed(2)} withdrawal.`
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              runAdminAction(
                                () =>
                                  adminReviewWithdrawal({
                                    admin: adminProfile,
                                    withdrawal: w,
                                    decision: 'rejected',
                                    adminNote: customNotes[w.id] || 'Did not pass payout verification',
                                  }),
                                'Withdrawal rejected.'
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs font-semibold text-red-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'ads' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateAd}
                className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-4"
              >
                <h3 className="font-display text-base font-bold">Create Platform Advertisement</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={adTitle}
                    onChange={(e) => setAdTitle(e.target.value)}
                    placeholder="Campaign Title"
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
                  />
                  <input
                    type="text"
                    required
                    value={adSponsor}
                    onChange={(e) => setAdSponsor(e.target.value)}
                    placeholder="Sponsor Brand Name"
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
                  />
                  <input
                    type="text"
                    required
                    value={adCta}
                    onChange={(e) => setAdCta(e.target.value)}
                    placeholder="CTA Label (e.g. Explore)"
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
                  />
                  <input
                    type="url"
                    required
                    value={adUrl}
                    onChange={(e) => setAdUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={adBody}
                  onChange={(e) => setAdBody(e.target.value)}
                  placeholder="Ad copy..."
                  className="w-full p-3 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white resize-none"
                />
                <div className="flex items-center justify-between gap-3">
                  <select
                    value={adPlacement}
                    onChange={(e) => setAdPlacement(e.target.value as 'feed' | 'discover')}
                    className="min-h-[40px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-xs text-white"
                  >
                    <option value="feed">Placement: Home Feed</option>
                    <option value="discover">Placement: Discover</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" /> Publish Ad
                  </button>
                </div>
              </form>

              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-base font-bold">Active & Paused Campaigns</h3>
                {ads.length === 0 ? (
                  <p className="text-xs text-slate-500">No ads created yet.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {ads.map((ad) => (
                      <div key={ad.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-white">
                            {ad.title} <span className="text-xs text-slate-400">· {ad.sponsorName}</span>
                          </p>
                          <p className="text-xs text-slate-400 font-mono-tabular">
                            {ad.placement} · {ad.status} · {ad.impressions} impressions
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              runAdminAction(
                                () => adminToggleAdStatus(ad),
                                `Campaign ${ad.status === 'active' ? 'paused' : 'resumed'}.`
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            {ad.status === 'active' ? (
                              <>
                                <PauseCircle className="w-3.5 h-3.5" /> Pause
                              </>
                            ) : (
                              <>
                                <PlayCircle className="w-3.5 h-3.5" /> Resume
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              runAdminAction(() => adminDeleteAd(ad.id), 'Advertisement deleted.')
                            }
                            aria-label="Delete ad"
                            className="w-9 h-9 rounded-lg bg-red-600/20 text-red-300 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'trending' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateTrending}
                className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-4"
              >
                <h3 className="font-display text-base font-bold">Curate Trending Topic</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={topicTag}
                    onChange={(e) => setTopicTag(e.target.value)}
                    placeholder="Hashtag (e.g. worldlycreators)"
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
                  />
                  <input
                    type="text"
                    required
                    value={topicTitle}
                    onChange={(e) => setTopicTitle(e.target.value)}
                    placeholder="Display Headline"
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
                  />
                  <input
                    type="text"
                    required
                    value={topicCategory}
                    onChange={(e) => setTopicCategory(e.target.value)}
                    placeholder="Category"
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
                  />
                  <input
                    type="number"
                    min="0"
                    max="10000"
                    value={topicBoost}
                    onChange={(e) => setTopicBoost(e.target.value)}
                    placeholder="Boost Score"
                    className="min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm font-mono-tabular text-white"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={topicPinned}
                      onChange={(e) => setTopicPinned(e.target.checked)}
                      className="rounded"
                    />
                    Pin to top of Discover Trending
                  </label>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    Save Topic
                  </button>
                </div>
              </form>

              <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-base font-bold">Managed Trending Topics</h3>
                {trending.length === 0 ? (
                  <p className="text-xs text-slate-500">No curated trending topics yet.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {trending.map((t) => (
                      <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-white">
                            {t.title} <span className="text-xs text-blue-400">#{t.tag}</span>
                          </p>
                          <p className="text-xs text-slate-400 font-mono-tabular">
                            {t.category} · Boost {t.boostScore} · {t.isPinned ? 'Pinned' : 'Standard'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            runAdminAction(
                              () => adminDeleteTrendingTopic(t.id),
                              'Trending topic removed.'
                            )
                          }
                          aria-label="Delete trending topic"
                          className="w-9 h-9 rounded-lg bg-red-600/20 text-red-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'transactions' && (
            <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold">Platform Transaction History</h3>
                <span className="text-xs text-slate-400 font-mono-tabular">
                  Total Completed Payouts: ${totalPaidOutUsd.toFixed(2)}
                </span>
              </div>
              {transactions.length === 0 ? (
                <p className="text-xs text-slate-500">No payout transactions recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Creator</th>
                        <th className="py-2.5 px-3 font-medium">Description</th>
                        <th className="py-2.5 px-3 font-medium">Status</th>
                        <th className="py-2.5 pl-3 font-medium text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-3 pr-4 font-medium text-white">{tx.creatorName}</td>
                          <td className="py-3 px-3 text-slate-300">{tx.description}</td>
                          <td
                            className={`py-3 px-3 capitalize ${
                              tx.status === 'completed' ? 'text-blue-400' : 'text-red-400'
                            }`}
                          >
                            {tx.status}
                          </td>
                          <td className="py-3 pl-3 text-right font-mono-tabular font-semibold text-white">
                            ${tx.amountUsd.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
