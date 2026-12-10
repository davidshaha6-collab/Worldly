import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Compass,
  FileText,
  Film,
  Hash,
  Home,
  LifeBuoy,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandLogo } from './components/BrandLogo';
import { AuthView } from './components/AuthView';
import { HomeFeedView } from './components/HomeFeedView';
import { ShortVideosView } from './components/ShortVideosView';
import { DiscoverView } from './components/DiscoverView';
import { MessagingView } from './components/MessagingView';
import { CreatorStudioView } from './components/CreatorStudioView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { HelpCentreView } from './components/HelpCentreView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { MediaAvatar } from './components/MediaAvatar';
import {
  Advertisement,
  AppSection,
  NotificationItem,
  PostItem,
  ShortVideoItem,
  StoryItem,
  TrendingTopic,
  UserProfile,
} from './types/worldly';
import {
  computeAvailableBalanceUsd,
  fetchActiveAds,
  fetchActiveStories,
  fetchActiveUsers,
  fetchMyFollowingIds,
  fetchMyLikedPostIds,
  fetchMyLikedVideoIds,
  fetchPosts,
  fetchShortVideos,
  fetchTrendingTopics,
  fetchUserById,
  subscribeNotifications,
  toggleFollowUser,
} from './lib/worldlyService';

function WorldlyShell() {
  const {
    authReady,
    firebaseUser,
    profile,
    isAdmin,
    platformConfig,
    platformTheme,
    refreshProfile,
    refreshPlatformConfig,
    refreshPlatformTheme,
    logout,
  } = useAuth();

  const [section, setSection] = useState<AppSection>(() =>
    window.location.pathname === '/admin' ? 'admin' : 'feed'
  );
  const [viewedUser, setViewedUser] = useState<UserProfile | null>(null);
  const [chatTargetUid, setChatTargetUid] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [discoverQuery, setDiscoverQuery] = useState('');
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [videos, setVideos] = useState<ShortVideoItem[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [trendingTopics, setTrendingTopics] = useState<TrendingTopic[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [likedVideoIds, setLikedVideoIds] = useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [loadingFeed, setLoadingFeed] = useState(false);

  const navigateTo = useCallback((next: AppSection) => {
    setSection(next);
    const targetPath = next === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setSection(window.location.pathname === '/admin' ? 'admin' : 'feed');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadWorkspaceData = useCallback(async (uid: string) => {
    setLoadingFeed(true);
    try {
      const [
        loadedPosts,
        loadedVideos,
        loadedStories,
        loadedUsers,
        loadedFollowing,
        loadedLikedPosts,
        loadedLikedVideos,
        loadedTrending,
        loadedAds,
      ] = await Promise.all([
        fetchPosts(),
        fetchShortVideos(),
        fetchActiveStories(),
        fetchActiveUsers(),
        fetchMyFollowingIds(uid),
        fetchMyLikedPostIds(uid),
        fetchMyLikedVideoIds(uid),
        fetchTrendingTopics(),
        fetchActiveAds(),
      ]);
      setPosts(loadedPosts);
      setVideos(loadedVideos);
      setStories(loadedStories);
      setUsers(loadedUsers);
      setFollowingIds(loadedFollowing);
      setLikedPostIds(loadedLikedPosts);
      setLikedVideoIds(loadedLikedVideos);
      setTrendingTopics(loadedTrending);
      setAds(loadedAds);
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !profile?.uid || profile.accountStatus !== 'active') return;
    loadWorkspaceData(profile.uid);
  }, [authReady, profile?.uid, profile?.accountStatus, loadWorkspaceData]);

  // Real-time notifications subscription
  useEffect(() => {
    if (!authReady || !profile?.uid || profile.accountStatus !== 'active') return;
    const unsub = subscribeNotifications(profile.uid, setNotifications);
    return unsub;
  }, [authReady, profile?.uid, profile?.accountStatus]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const suggestedCreators = useMemo(() => {
    if (!profile) return [];
    return users.filter((u) => u.uid !== profile.uid).slice(0, 5);
  }, [users, profile]);

  const topHashtags = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => (p.hashtags || []).forEach((h) => counts.set(h, (counts.get(h) || 0) + 1)));
    videos.forEach((v) => (v.hashtags || []).forEach((h) => counts.set(h, (counts.get(h) || 0) + 2)));
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [posts, videos]);

  const searchResults = useMemo(() => {
    const raw = globalSearch.trim().toLowerCase();
    if (!raw) {
      return { creators: [], hashtags: [] as [string, number][], videos: [], posts: [] };
    }
    const clean = raw.replace(/^[@#]/, '');
    const creators = users
      .filter(
        (u) =>
          u.displayName.toLowerCase().includes(clean) ||
          u.username.toLowerCase().includes(clean) ||
          (u.country || '').toLowerCase().includes(clean)
      )
      .slice(0, 4);

    const tagCounts = new Map<string, number>();
    posts.forEach((p) => (p.hashtags || []).forEach((h) => tagCounts.set(h, (tagCounts.get(h) || 0) + 1)));
    videos.forEach((v) => (v.hashtags || []).forEach((h) => tagCounts.set(h, (tagCounts.get(h) || 0) + 2)));
    trendingTopics.forEach((t) => tagCounts.set(t.tag, (tagCounts.get(t.tag) || 0) + t.boostScore));
    const hashtags = Array.from(tagCounts.entries())
      .filter(([tag]) => tag.toLowerCase().includes(clean))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    const matchedVideos = videos
      .filter(
        (v) =>
          v.title.toLowerCase().includes(clean) ||
          (v.caption || '').toLowerCase().includes(clean) ||
          v.authorUsername.toLowerCase().includes(clean) ||
          (v.hashtags || []).some((h) => h.toLowerCase().includes(clean))
      )
      .slice(0, 3);

    const matchedPosts = posts
      .filter(
        (p) =>
          p.content.toLowerCase().includes(clean) ||
          p.authorName.toLowerCase().includes(clean) ||
          p.authorUsername.toLowerCase().includes(clean) ||
          (p.hashtags || []).some((h) => h.toLowerCase().includes(clean))
      )
      .slice(0, 3);

    return { creators, hashtags, videos: matchedVideos, posts: matchedPosts };
  }, [globalSearch, users, posts, videos, trendingTopics]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function runGlobalSearch(queryOverride?: string) {
    const nextQ = (queryOverride ?? globalSearch).trim();
    setDiscoverQuery(nextQ);
    setSearchOpen(false);
    navigateTo('discover');
  }

  async function openUserProfile(uid: string) {
    if (!profile) return;
    if (uid === profile.uid) {
      setViewedUser(profile);
      navigateTo('profile');
      return;
    }
    const found = users.find((u) => u.uid === uid) || (await fetchUserById(uid));
    if (found) {
      setViewedUser(found);
      navigateTo('profile');
    }
  }

  function openDirectMessage(uid: string) {
    setChatTargetUid(uid);
    navigateTo('messages');
  }

  if (!authReady) {
    return (
      <div className="min-h-screen text-white flex flex-col items-center justify-center gap-4">
        <div className="animate-pulse">
          <BrandLogo size="lg" showTagline tagline={platformTheme.brandTagline} />
        </div>
        <p className="text-xs text-slate-400">Connecting to WORLDLY...</p>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
    return (
      <AuthView
        initialAdminPortal={section === 'admin'}
        onSwitchPortal={(isAdminPortal) => navigateTo(isAdminPortal ? 'admin' : 'feed')}
      />
    );
  }

  if (profile.accountStatus !== 'active') {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#0a0b10] border border-red-500/30 rounded-2xl p-7 space-y-5 text-center">
          <div className="w-12 h-12 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-xl font-bold capitalize">
              Account {profile.accountStatus}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              This WORLDLY account has been {profile.accountStatus} by an administrator and cannot publish or access platform feeds.
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // Separate Secure Admin Dashboard Portal
  if (section === 'admin') {
    if (!isAdmin) {
      return (
        <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#0a0b10] border border-white/10 rounded-2xl p-7 space-y-5 text-center">
            <div className="w-12 h-12 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 mx-auto">
              <Shield className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-xl font-bold">Administrator Access Required</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                You are currently signed in as{' '}
                <span className="text-white font-medium">{firebaseUser.email || `@${profile.username}`}</span>, which
                does not have administrator privileges.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={logout}
                className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-sm font-semibold text-white cursor-pointer"
              >
                Sign out & Sign in as Administrator
              </button>
              <button
                type="button"
                onClick={() => navigateTo('feed')}
                className="w-full min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Return to WORLDLY
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <AdminDashboardView
        adminProfile={profile}
        platformConfig={platformConfig}
        platformTheme={platformTheme}
        onConfigUpdated={refreshPlatformConfig}
        onThemeUpdated={refreshPlatformTheme}
        onExitAdmin={() => navigateTo('feed')}
        onLogout={logout}
      />
    );
  }

  const isWideView = section === 'videos' || section === 'messages' || section === 'studio';
  const availableUsd = computeAvailableBalanceUsd(profile, platformConfig);

  const navLinks: {
    id: AppSection;
    label: string;
    icon: React.ReactNode;
    accentClass: string;
    badge?: number;
  }[] = [
    { id: 'feed', label: 'Home Feed', icon: <Home className="w-5 h-5" />, accentClass: 'text-blue-400' },
    { id: 'videos', label: 'Short Videos', icon: <Film className="w-5 h-5" />, accentClass: 'text-purple-400' },
    { id: 'discover', label: 'Discover', icon: <Compass className="w-5 h-5" />, accentClass: 'text-cyan-400' },
    { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-5 h-5" />, accentClass: 'text-indigo-400' },
    { id: 'studio', label: 'Creator Studio', icon: <Sparkles className="w-5 h-5" />, accentClass: 'text-fuchsia-400' },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="w-5 h-5" />,
      accentClass: 'text-rose-400',
      badge: unreadNotifCount,
    },
    { id: 'profile', label: 'Profile', icon: <UserIcon className="w-5 h-5" />, accentClass: 'text-sky-400' },
    { id: 'help', label: 'Help Centre', icon: <LifeBuoy className="w-5 h-5" />, accentClass: 'text-emerald-400' },
  ];

  const sectionLabelMap: Record<AppSection, string> = {
    feed: 'Home Feed',
    videos: 'Short Videos',
    discover: 'Discover Global',
    messages: 'Private Messaging',
    studio: 'Creator Studio',
    notifications: 'Notifications',
    profile: 'Creator Profile',
    help: 'Help Centre',
    admin: 'Administrator Console',
  };

  return (
    <div className="min-h-screen text-white pb-20 lg:pb-8">
      {/* Mobile Compact Header (<= 56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 border-b border-white/[0.08] glass-bar flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTo('feed')}
          className="cursor-pointer min-w-0"
        >
          <BrandLogo size="sm" showTagline tagline={platformTheme.brandTagline} />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => navigateTo('help')}
            aria-label="Open Help Centre"
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
              section === 'help'
                ? 'brand-gradient-bg text-white'
                : 'bg-white/5 border border-white/10 text-slate-300'
            }`}
          >
            <LifeBuoy className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigateTo('admin')}
            aria-label="Open Admin Console"
            className={`h-9 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              isAdmin
                ? 'brand-gradient-bg text-white'
                : 'bg-white/5 border border-white/10 text-slate-300'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Admin
          </button>
          <button
            type="button"
            onClick={() => navigateTo('notifications')}
            aria-label="Notifications"
            className="relative w-10 h-10 rounded-xl hover:bg-white/10 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {unreadNotifCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-purple-600 text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setViewedUser(profile);
              navigateTo('profile');
            }}
            aria-label="Open profile"
            className="cursor-pointer"
          >
            <MediaAvatar src={profile.avatarUrl} alt={profile.displayName} size="sm" isOnline />
          </button>
        </div>
      </header>

      {/* Main 3-Column Desktop Shell */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 lg:pt-6 grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Rail */}
        <aside className="hidden lg:flex lg:col-span-3 sticky top-6 flex-col justify-between min-h-[calc(100vh-3rem)] space-y-6">
          <div className="space-y-6">
            {/* Brand Zone */}
            <button
              type="button"
              onClick={() => navigateTo('feed')}
              className="w-full px-2 py-1.5 rounded-xl cursor-pointer text-left hover:opacity-95 transition-opacity"
            >
              <BrandLogo size="md" showTagline tagline={platformTheme.brandTagline} />
            </button>

            {/* Primary Navigation */}
            <nav className="space-y-1">
              {navLinks.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'profile') setViewedUser(profile);
                      navigateTo(item.id);
                    }}
                    className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'brand-gradient-soft text-white border shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <span className={active ? 'text-white' : item.accentClass}>{item.icon}</span>
                      {item.label}
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="px-2 py-0.5 rounded-md brand-gradient-bg text-[11px] font-bold text-white font-mono-tabular">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => navigateTo('admin')}
                  className="w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold text-white brand-gradient-soft hover:brightness-110 border mt-3 cursor-pointer"
                >
                  <Shield className="w-5 h-5 brand-accent-text" />
                  Admin Dashboard
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo('admin')}
                  className="w-full min-h-[42px] px-3.5 rounded-xl flex items-center gap-3 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.04] mt-3 cursor-pointer"
                >
                  <Shield className="w-4 h-4" />
                  Admin Portal
                </button>
              )}
            </nav>
          </div>

          {/* Account Footer Card */}
          <div className="surface-card rounded-2xl p-3.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setViewedUser(profile);
                navigateTo('profile');
              }}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <MediaAvatar src={profile.avatarUrl} alt={profile.displayName} size="md" isOnline />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{profile.displayName}</p>
                <p className="text-[11px] text-slate-400 truncate">@{profile.username}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="w-9 h-9 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-300 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className={isWideView ? 'lg:col-span-9' : 'lg:col-span-9 xl:col-span-6'}>
          {/* Editorial Section Header + Global Search Bar */}
          <div className="mb-5 pb-4 border-b border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                  {sectionLabelMap[section]}
                </h1>
                <p className="text-xs text-slate-400 truncate">
                  WORLDLY · {platformTheme.brandTagline}
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadWorkspaceData(profile.uid)}
                className="min-h-[38px] px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors active:scale-[0.98]"
              >
                <RefreshCw className={`w-3.5 h-3.5 brand-accent-text ${loadingFeed ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {/* Global Search Bar */}
            <div ref={searchBoxRef} className="relative">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runGlobalSearch();
                }}
                className="relative flex items-center"
              >
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearch}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    setSearchOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSearchOpen(false);
                  }}
                  placeholder="Search WORLDLY creators, @handles, reels, posts, or #hashtags..."
                  aria-label="Global search"
                  className="w-full min-h-[44px] pl-10 pr-24 surface-card text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/25 transition-colors"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlobalSearch('');
                      setDiscoverQuery('');
                    }}
                    aria-label="Clear search"
                    className="absolute right-20 w-7 h-7 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="submit"
                  className="absolute right-1.5 min-h-[34px] px-3 rounded-lg brand-gradient-bg text-xs font-semibold text-white cursor-pointer"
                >
                  Search
                </button>
              </form>

              {searchOpen && globalSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-2 z-40 surface-card border border-white/15 shadow-2xl p-3 space-y-3 max-h-[70vh] overflow-y-auto">
                  {searchResults.creators.length === 0 &&
                  searchResults.hashtags.length === 0 &&
                  searchResults.videos.length === 0 &&
                  searchResults.posts.length === 0 ? (
                    <div className="py-4 text-center space-y-2">
                      <p className="text-xs text-slate-400">
                        No instant matches for &ldquo;{globalSearch.trim()}&rdquo;.
                      </p>
                      <button
                        type="button"
                        onClick={() => runGlobalSearch()}
                        className="text-xs font-semibold brand-accent-text hover:underline cursor-pointer"
                      >
                        Search in Discover
                      </button>
                    </div>
                  ) : (
                    <>
                      {searchResults.creators.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Creators
                          </p>
                          {searchResults.creators.map((u) => (
                            <button
                              key={u.uid}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                openUserProfile(u.uid);
                              }}
                              className="w-full px-2.5 py-2 rounded-xl hover:bg-white/[0.06] flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <MediaAvatar src={u.avatarUrl} alt={u.displayName} size="sm" isOnline={u.isOnline} />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate">{u.displayName}</p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    @{u.username} · {u.country || 'Global'}
                                  </p>
                                </div>
                              </div>
                              <span className="text-[11px] text-slate-400 font-mono-tabular shrink-0">
                                {u.followersCount} followers
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.hashtags.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Hashtags
                          </p>
                          <div className="flex flex-wrap gap-1.5 px-2">
                            {searchResults.hashtags.map(([tag, score]) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => runGlobalSearch(`#${tag}`)}
                                className="min-h-[34px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Hash className="w-3.5 h-3.5 brand-accent-text" />
                                <span>{tag}</span>
                                <span className="text-[10px] text-slate-400 font-mono-tabular">{score}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {searchResults.videos.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Short Videos
                          </p>
                          {searchResults.videos.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => runGlobalSearch(v.title)}
                              className="w-full px-2.5 py-2 rounded-xl hover:bg-white/[0.06] flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                                  <Film className="w-4 h-4 brand-accent-text" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate">{v.title}</p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    @{v.authorUsername} · {v.legitimateViewsCount} views
                                  </p>
                                </div>
                              </div>
                              <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.posts.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Posts
                          </p>
                          {searchResults.posts.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => runGlobalSearch(p.content.slice(0, 40))}
                              className="w-full px-2.5 py-2 rounded-xl hover:bg-white/[0.06] flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                                  <FileText className="w-4 h-4 text-slate-300" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs text-white truncate">{p.content}</p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    @{p.authorUsername} · {p.likesCount} likes
                                  </p>
                                </div>
                              </div>
                              <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => runGlobalSearch()}
                        className="w-full min-h-[38px] rounded-xl brand-gradient-soft border text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>View all results in Discover</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {section === 'feed' && (
            <HomeFeedView
              profile={profile}
              posts={posts}
              stories={stories}
              ads={ads}
              likedPostIds={likedPostIds}
              followingIds={followingIds}
              onPostsChange={setPosts}
              onStoriesChange={setStories}
              onLikedChange={setLikedPostIds}
              onFollowingChange={setFollowingIds}
              onOpenUserProfile={openUserProfile}
            />
          )}

          {section === 'videos' && (
            <ShortVideosView
              profile={profile}
              videos={videos}
              platformConfig={platformConfig}
              likedVideoIds={likedVideoIds}
              followingIds={followingIds}
              onVideosChange={setVideos}
              onLikedChange={setLikedVideoIds}
              onFollowingChange={setFollowingIds}
              onOpenUserProfile={openUserProfile}
            />
          )}

          {section === 'discover' && (
            <DiscoverView
              profile={profile}
              users={users}
              posts={posts}
              videos={videos}
              trendingTopics={trendingTopics}
              ads={ads}
              followingIds={followingIds}
              initialQuery={discoverQuery}
              onFollowingChange={setFollowingIds}
              onOpenUserProfile={openUserProfile}
              onMessageUser={openDirectMessage}
            />
          )}

          {section === 'messages' && (
            <MessagingView
              profile={profile}
              allUsers={users}
              initialTargetUserId={chatTargetUid}
            />
          )}

          {section === 'studio' && (
            <CreatorStudioView
              profile={profile}
              email={firebaseUser.email || ''}
              platformConfig={platformConfig}
              posts={posts}
              videos={videos}
              onProfileUpdated={refreshProfile}
            />
          )}

          {section === 'notifications' && <NotificationsView notifications={notifications} />}

          {section === 'profile' && (
            <ProfileView
              currentUser={profile}
              viewedUser={viewedUser || profile}
              posts={posts}
              videos={videos}
              followingIds={followingIds}
              isAdmin={isAdmin}
              onOpenAdmin={() => navigateTo('admin')}
              onFollowingChange={setFollowingIds}
              onProfileUpdated={refreshProfile}
              onMessageUser={openDirectMessage}
            />
          )}

          {section === 'help' && <HelpCentreView profile={profile} />}
        </main>

        {/* Right Context Rail (Desktop XL) */}
        {!isWideView && (
          <aside className="hidden xl:block xl:col-span-3 sticky top-6 space-y-5">
            {/* Refresh + Creator Earnings Quick Summary */}
            <div className="surface-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-slate-100">Creator Balance</span>
                <button
                  type="button"
                  onClick={() => loadWorkspaceData(profile.uid)}
                  aria-label="Refresh feed"
                  className="w-8 h-8 rounded-lg hover:bg-white/10 text-blue-300 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingFeed ? 'animate-spin' : ''}`} />
                </button>
              </div>
              <p className="text-2xl font-bold font-mono-tabular brand-gradient-text">
                ${availableUsd.toFixed(2)}
              </p>
              <p className="text-xs text-slate-400 font-mono-tabular">
                {profile.totalLegitimateViews.toLocaleString()} verified views ·{' '}
                <span className="capitalize text-purple-300">{profile.monetizationStatus}</span>
              </p>
              <button
                type="button"
                onClick={() => navigateTo('studio')}
                className="w-full min-h-[38px] rounded-xl brand-gradient-soft hover:brightness-110 border text-xs font-semibold text-white cursor-pointer transition-all"
              >
                Open Creator Studio
              </button>
            </div>

            {/* Trending Hashtags */}
            <div className="surface-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">Trending on WORLDLY</h3>
                <button
                  type="button"
                  onClick={() => {
                    setDiscoverQuery('');
                    navigateTo('discover');
                  }}
                  className="text-xs brand-accent-text hover:opacity-80 cursor-pointer"
                >
                  See all
                </button>
              </div>
              {topHashtags.length === 0 ? (
                <p className="text-xs text-slate-400">Use #hashtags in posts and videos to surface trends.</p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {topHashtags.map(([tag, score]) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setDiscoverQuery(`#${tag}`);
                        navigateTo('discover');
                      }}
                      className="w-full py-2 flex items-center justify-between text-left group cursor-pointer"
                    >
                      <span className="text-xs font-medium brand-accent-text group-hover:underline">
                        #{tag}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono-tabular">{score}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Creators Worldwide */}
            <div className="surface-card rounded-2xl p-4 space-y-3">
              <h3 className="font-display text-sm font-semibold text-white">Creators Worldwide</h3>
              {suggestedCreators.length === 0 ? (
                <p className="text-xs text-slate-500">New verified creators will appear here.</p>
              ) : (
                <div className="space-y-3">
                  {suggestedCreators.map((u) => {
                    const isFollowing = followingIds.has(u.uid);
                    return (
                      <div key={u.uid} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openUserProfile(u.uid)}
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <MediaAvatar src={u.avatarUrl} alt={u.displayName} size="sm" isOnline={u.isOnline} />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{u.displayName}</p>
                            <p className="text-[11px] text-slate-400 truncate">@{u.username}</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextState = await toggleFollowUser(profile, u.uid, isFollowing);
                            setFollowingIds((prev) => {
                              const next = new Set(prev);
                              if (nextState) next.add(u.uid);
                              else next.delete(u.uid);
                              return next;
                            });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer shrink-0 ${
                            isFollowing
                              ? 'bg-white/10 text-slate-300'
                              : 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                          }`}
                        >
                          {isFollowing ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Fixed Bottom Thumb Navigation (<= 64px height, 5 items) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe glass-bar border-t border-white/[0.08] grid grid-cols-5 items-center">
        {[
          { id: 'feed' as AppSection, label: 'Home', icon: <Home className="w-5 h-5" />, activeClass: 'text-blue-400' },
          { id: 'videos' as AppSection, label: 'Reels', icon: <Film className="w-5 h-5" />, activeClass: 'text-purple-400' },
          { id: 'discover' as AppSection, label: 'Discover', icon: <Compass className="w-5 h-5" />, activeClass: 'text-cyan-400' },
          { id: 'messages' as AppSection, label: 'Chat', icon: <MessageSquare className="w-5 h-5" />, activeClass: 'text-indigo-400' },
          { id: 'studio' as AppSection, label: 'Studio', icon: <Sparkles className="w-5 h-5" />, activeClass: 'text-fuchsia-400' },
        ].map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`relative h-full flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                active ? item.activeClass : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {active && (
                <span className="absolute top-0 w-7 h-0.5 rounded-full brand-gradient-bg" />
              )}
              {item.icon}
              <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <WorldlyShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
