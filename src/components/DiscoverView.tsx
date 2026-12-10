import React, { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  Eye,
  Film,
  Globe,
  Hash,
  Heart,
  MessageSquare,
  Play,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Advertisement,
  PostItem,
  ShortVideoItem,
  TrendingTopic,
  UserProfile,
} from '../types/worldly';
import { toggleFollowUser } from '../lib/worldlyService';
import { sanitizeExternalUrl } from '../lib/storage';
import { MediaAvatar } from './MediaAvatar';

export function DiscoverView({
  profile,
  users,
  posts,
  videos,
  trendingTopics,
  ads,
  followingIds,
  initialQuery,
  onFollowingChange,
  onOpenUserProfile,
  onMessageUser,
}: {
  profile: UserProfile;
  users: UserProfile[];
  posts: PostItem[];
  videos: ShortVideoItem[];
  trendingTopics: TrendingTopic[];
  ads: Advertisement[];
  followingIds: Set<string>;
  initialQuery?: string;
  onFollowingChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onOpenUserProfile: (uid: string) => void;
  onMessageUser: (uid: string) => void;
}) {
  const [queryText, setQueryText] = useState(initialQuery || '');
  const [activeTab, setActiveTab] = useState<'all' | 'creators' | 'videos' | 'posts'>('all');
  const [selectedCountry, setSelectedCountry] = useState('All');
  const [selectedExploreItem, setSelectedExploreItem] = useState<
    { kind: 'post'; item: PostItem } | { kind: 'video'; item: ShortVideoItem } | null
  >(null);

  useEffect(() => {
    if (initialQuery !== undefined) {
      setQueryText(initialQuery);
    }
  }, [initialQuery]);

  const countries = useMemo(() => {
    const set = new Set<string>();
    users.forEach((u) => {
      if (u.country) set.add(u.country);
    });
    return ['All', ...Array.from(set).sort()];
  }, [users]);

  const computedHashtags = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) =>
      (p.hashtags || []).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1))
    );
    videos.forEach((v) =>
      (v.hashtags || []).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 2))
    );
    trendingTopics.forEach((t) => counts.set(t.tag, (counts.get(t.tag) || 0) + t.boostScore));
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [posts, videos, trendingTopics]);

  const q = queryText.trim().toLowerCase().replace(/^#/, '');

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (u.uid === profile.uid) return false;
      if (selectedCountry !== 'All' && u.country !== selectedCountry) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.country || '').toLowerCase().includes(q) ||
        (u.bio || '').toLowerCase().includes(q)
      );
    });
  }, [users, profile.uid, selectedCountry, q]);

  const filteredVideos = useMemo(() => {
    if (!q) return videos;
    return videos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        (v.caption || '').toLowerCase().includes(q) ||
        v.authorUsername.toLowerCase().includes(q) ||
        (v.hashtags || []).some((h) => h.includes(q))
    );
  }, [videos, q]);

  const filteredPosts = useMemo(() => {
    if (!q) return posts;
    return posts.filter(
      (p) =>
        p.content.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.authorUsername.toLowerCase().includes(q) ||
        (p.hashtags || []).some((h) => h.includes(q))
    );
  }, [posts, q]);

  const discoverAds = ads.filter((a) => a.placement === 'discover' && a.status === 'active');

  const exploreItems = useMemo(() => {
    const mediaPosts = filteredPosts
      .filter((p) => p.mediaUrl && (p.mediaType === 'image' || p.mediaType === 'video'))
      .map((p) => ({
        kind: 'post' as const,
        id: `post-${p.id}`,
        score: p.likesCount * 2 + p.commentsCount * 3,
        item: p,
      }));
    const reelItems = filteredVideos.map((v) => ({
      kind: 'video' as const,
      id: `video-${v.id}`,
      score: v.legitimateViewsCount + v.likesCount * 2,
      item: v,
    }));
    return [...reelItems, ...mediaPosts].sort((a, b) => b.score - a.score).slice(0, 9);
  }, [filteredPosts, filteredVideos]);

  async function handleFollow(targetUid: string) {
    const currentlyFollowing = followingIds.has(targetUid);
    const nextState = await toggleFollowUser(profile, targetUid, currentlyFollowing);
    onFollowingChange((prev) => {
      const next = new Set(prev);
      if (nextState) next.add(targetUid);
      else next.delete(targetUid);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      {/* Editorial Hero */}
      <div className="relative rounded-2xl overflow-hidden border border-white/10 min-h-[190px] flex items-end">
        <img
          src="/src/assets/images/discover_global_stage_1796911477767.jpg"
          alt="Discover WORLDLY creators worldwide"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/65 to-black/25" />
        <div className="relative z-10 p-6 w-full space-y-3">
          <div className="flex items-center gap-2 text-xs text-blue-300">
            <Globe className="w-4 h-4" />
            <span>Global Discovery</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Explore creators, videos, and conversations worldwide
          </h2>
          <div className="relative max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search creators, @handles, videos, posts, or #hashtags..."
              className="w-full min-h-[44px] pl-10 pr-4 bg-black/75 backdrop-blur-md border border-white/15 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Filter Tabs & Country Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#08090e] border border-white/[0.08] rounded-xl overflow-x-auto">
          {(['all', 'creators', 'videos', 'posts'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`min-h-[36px] px-4 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab
                  ? 'brand-gradient-bg text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <select
          value={selectedCountry}
          onChange={(e) => setSelectedCountry(e.target.value)}
          className="min-h-[40px] px-3.5 bg-[#08090e] border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500"
        >
          {countries.map((c) => (
            <option key={c} value={c}>
              Region: {c}
            </option>
          ))}
        </select>
      </div>

      {/* Trending Hashtags & Topics */}
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-blue-400" />
            <h3 className="font-display text-sm font-semibold">Trending Hashtags</h3>
          </div>
          {computedHashtags.length === 0 ? (
            <p className="text-xs text-slate-500">
              Hashtags from posts and short videos will rank here automatically.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {computedHashtags.map(([tag, score]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setQueryText(`#${tag}`)}
                  className="w-full py-2.5 flex items-center justify-between text-left hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <span className="text-sm font-medium">#{tag}</span>
                  <span className="text-xs text-slate-500 font-mono-tabular">{score} score</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-purple-400" />
            <h3 className="font-display text-sm font-semibold">Trending Topics</h3>
          </div>
          {trendingTopics.length === 0 ? (
            <p className="text-xs text-slate-500">
              No curated trending topics pinned yet. Administrators can feature topics from the Admin Dashboard.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {trendingTopics.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setQueryText(topic.tag)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:text-purple-300 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{topic.title}</p>
                    <p className="text-xs text-slate-400">
                      {topic.category} · #{topic.tag}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 font-mono-tabular shrink-0">
                    {topic.isPinned ? 'Featured' : `${topic.boostScore} pts`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Discover Ads */}
      {discoverAds.slice(0, 1).map((ad) => (
        <div
          key={ad.id}
          className="bg-[#090b12] border border-purple-500/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-xs text-slate-400">Sponsored · {ad.sponsorName}</p>
            <h3 className="font-display text-base font-bold">{ad.title}</h3>
            <p className="text-sm text-slate-300">{ad.body}</p>
          </div>
          <a
            href={sanitizeExternalUrl(ad.targetUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-4 py-2 rounded-xl brand-gradient-bg text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            {ad.ctaLabel}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      ))}

      {/* Instagram Explore Visual Mosaic */}
      {activeTab === 'all' && exploreItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-pink-400" />
              <h3 className="font-display text-base font-semibold">Explore Visuals</h3>
            </div>
            <span className="text-xs text-slate-400">Photos &amp; Reels worldwide</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
            {exploreItems.map((entry) => {
              if (entry.kind === 'video') {
                const v = entry.item;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedExploreItem({ kind: 'video', item: v })}
                    className="group relative aspect-square rounded-2xl overflow-hidden border border-white/[0.08] bg-black text-left cursor-pointer"
                  >
                    <video
                      src={v.videoUrl}
                      muted
                      playsInline
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
                    <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/70 border border-white/15 flex items-center justify-center">
                      <Film className="w-3.5 h-3.5 text-purple-300" />
                    </span>
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-xs text-white">
                      <span className="truncate font-medium">@{v.authorUsername}</span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular shrink-0 text-[11px] text-slate-200">
                        <Eye className="w-3.5 h-3.5 text-cyan-300" />
                        {v.legitimateViewsCount}
                      </span>
                    </div>
                  </button>
                );
              }
              const p = entry.item;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedExploreItem({ kind: 'post', item: p })}
                  className="group relative aspect-square rounded-2xl overflow-hidden border border-white/[0.08] bg-black text-left cursor-pointer"
                >
                  {p.mediaType === 'video' ? (
                    <>
                      <video
                        src={p.mediaUrl}
                        muted
                        playsInline
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/70 border border-white/15 flex items-center justify-center">
                        <Play className="w-3.5 h-3.5 text-white fill-white" />
                      </span>
                    </>
                  ) : (
                    <img
                      src={p.mediaUrl}
                      alt={p.content || 'Explore post'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-xs text-white">
                    <span className="truncate font-medium">@{p.authorUsername}</span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular shrink-0 text-[11px] text-slate-200">
                      <Heart className="w-3.5 h-3.5 text-pink-400 fill-pink-400" />
                      {p.likesCount}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Creators Worldwide */}
      {(activeTab === 'all' || activeTab === 'creators') && (
        <section className="space-y-3">
          <h3 className="font-display text-base font-semibold">Creators Worldwide</h3>
          {filteredUsers.length === 0 ? (
            <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-6 text-xs text-slate-400">
              No matching creators found.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {filteredUsers.map((u) => {
                const isFollowing = followingIds.has(u.uid);
                return (
                  <div
                    key={u.uid}
                    className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(u.uid)}
                      className="flex items-center gap-3 text-left min-w-0 cursor-pointer group"
                    >
                      <MediaAvatar src={u.avatarUrl} alt={u.displayName} size="md" isOnline={u.isOnline} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white group-hover:text-blue-400 truncate">
                          {u.displayName}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          @{u.username} · {u.country || 'Global'}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono-tabular">
                          {u.followersCount} followers
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMessageUser(u.uid)}
                        aria-label={`Message ${u.displayName}`}
                        className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFollow(u.uid)}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                          isFollowing
                            ? 'bg-white/10 text-slate-200'
                            : 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                        }`}
                      >
                        {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Matching Videos */}
      {(activeTab === 'all' || activeTab === 'videos') && filteredVideos.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display text-base font-semibold">Short Videos</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredVideos.slice(0, 6).map((v) => (
              <div
                key={v.id}
                className="bg-[#08090e] border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col"
              >
                <video
                  src={v.videoUrl}
                  controls
                  playsInline
                  className="w-full h-44 object-cover bg-black"
                />
                <div className="p-3.5 space-y-1">
                  <p className="text-sm font-semibold text-white truncate">{v.title}</p>
                  <p className="text-xs text-slate-400">
                    @{v.authorUsername} · {v.legitimateViewsCount} verified views
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Matching Posts */}
      {(activeTab === 'all' || activeTab === 'posts') && filteredPosts.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display text-base font-semibold">Posts</h3>
          <div className="space-y-3">
            {filteredPosts.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-white">
                    {p.authorName} · @{p.authorUsername}
                  </span>
                  <span className="font-mono-tabular">
                    {p.likesCount} likes · {p.commentsCount} comments
                  </span>
                </div>
                <p className="text-sm text-slate-200 line-clamp-3">{p.content}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Explore Preview Modal */}
      {selectedExploreItem && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedExploreItem(null)}
        >
          <div
            className="w-full max-w-md bg-[#0b0d14] border border-white/10 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const uid = selectedExploreItem.item.authorId;
                  setSelectedExploreItem(null);
                  onOpenUserProfile(uid);
                }}
                className="text-left cursor-pointer group"
              >
                <p className="text-sm font-semibold text-white group-hover:text-blue-400">
                  {selectedExploreItem.item.authorName}
                </p>
                <p className="text-xs text-slate-400">@{selectedExploreItem.item.authorUsername}</p>
              </button>
              <button
                type="button"
                onClick={() => setSelectedExploreItem(null)}
                aria-label="Close preview"
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedExploreItem.kind === 'video' ? (
              <>
                <video
                  src={selectedExploreItem.item.videoUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[60vh] bg-black"
                />
                <div className="p-4 space-y-2">
                  <p className="text-sm font-semibold text-white">{selectedExploreItem.item.title}</p>
                  {selectedExploreItem.item.caption && (
                    <p className="text-xs text-slate-300">{selectedExploreItem.item.caption}</p>
                  )}
                  <div className="flex items-center justify-between text-xs text-slate-400 font-mono-tabular pt-1">
                    <span>{selectedExploreItem.item.legitimateViewsCount} verified views</span>
                    <span>{selectedExploreItem.item.likesCount} likes</span>
                  </div>
                </div>
              </>
            ) : (
              <>
                {selectedExploreItem.item.mediaType === 'video' ? (
                  <video
                    src={selectedExploreItem.item.mediaUrl}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[60vh] bg-black"
                  />
                ) : (
                  <img
                    src={selectedExploreItem.item.mediaUrl}
                    alt="Explore post"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[60vh] object-contain bg-black"
                  />
                )}
                <div className="p-4 space-y-2">
                  {selectedExploreItem.item.content && (
                    <p className="text-sm text-slate-200">{selectedExploreItem.item.content}</p>
                  )}
                  <div className="flex items-center justify-between text-xs text-slate-400 font-mono-tabular pt-1">
                    <span>{selectedExploreItem.item.likesCount} likes</span>
                    <span>{selectedExploreItem.item.commentsCount} comments</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
