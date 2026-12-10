import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  CheckCircle2,
  Edit3,
  Film,
  Flag,
  Grid,
  Heart,
  List,
  MapPin,
  MessageCircle,
  MessageSquare,
  Play,
  Shield,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { PostItem, SCHEMA_LIMITS, ShortVideoItem, UserProfile } from '../types/worldly';
import { toggleFollowUser, updateUserProfile } from '../lib/worldlyService';
import { uploadMediaToStorage } from '../lib/storage';
import { MediaAvatar, formatRelativeTime } from './MediaAvatar';
import { ReportModal } from './ReportModal';

export function ProfileView({
  currentUser,
  viewedUser,
  posts,
  videos,
  followingIds,
  isAdmin = false,
  onOpenAdmin,
  onFollowingChange,
  onProfileUpdated,
  onMessageUser,
}: {
  currentUser: UserProfile;
  viewedUser: UserProfile;
  posts: PostItem[];
  videos: ShortVideoItem[];
  followingIds: Set<string>;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  onFollowingChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onProfileUpdated: () => Promise<void>;
  onMessageUser: (uid: string) => void;
}) {
  const isMe = currentUser.uid === viewedUser.uid;
  const isFollowing = followingIds.has(viewedUser.uid);

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(viewedUser.displayName);
  const [username, setUsername] = useState(viewedUser.username);
  const [bio, setBio] = useState(viewedUser.bio || '');
  const [country, setCountry] = useState(viewedUser.country || 'Global');
  const [avatarUrl, setAvatarUrl] = useState(viewedUser.avatarUrl || '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'posts' | 'videos' | 'saved'>('posts');
  const [gridView, setGridView] = useState(true);
  const [lightboxPost, setLightboxPost] = useState<PostItem | null>(null);
  const [lightboxVideo, setLightboxVideo] = useState<ShortVideoItem | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [notice, setNotice] = useState('');

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const userPosts = posts.filter((p) => p.authorId === viewedUser.uid);
  const userVideos = videos.filter((v) => v.authorId === viewedUser.uid);

  const savedPosts = useMemo(() => {
    if (!isMe) return [];
    try {
      const raw = localStorage.getItem(`worldly_saved_posts_${currentUser.uid}`);
      const ids = raw ? new Set(JSON.parse(raw) as string[]) : new Set<string>();
      return posts.filter((p) => ids.has(p.id));
    } catch {
      return [];
    }
  }, [isMe, currentUser.uid, posts]);

  const savedVideos = useMemo(() => {
    if (!isMe) return [];
    try {
      const raw = localStorage.getItem(`worldly_saved_videos_${currentUser.uid}`);
      const ids = raw ? new Set(JSON.parse(raw) as string[]) : new Set<string>();
      return videos.filter((v) => ids.has(v.id));
    } catch {
      return [];
    }
  }, [isMe, currentUser.uid, videos]);

  async function handleAvatarUpload(file: File | undefined) {
    if (!file) return;
    setError('');
    setUploadingAvatar(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = await uploadMediaToStorage(
        file,
        `avatars/${currentUser.uid}/${Date.now()}_${safeName}`,
        'image'
      );
      setAvatarUrl(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Avatar upload failed.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await updateUserProfile(currentUser.uid, {
        displayName,
        username,
        bio,
        country,
        avatarUrl,
      });
      await onProfileUpdated();
      setEditing(false);
      setNotice('Profile saved.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleFollow() {
    const nextState = await toggleFollowUser(currentUser, viewedUser.uid, isFollowing);
    onFollowingChange((prev) => {
      const next = new Set(prev);
      if (nextState) next.add(viewedUser.uid);
      else next.delete(viewedUser.uid);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <MediaAvatar
              src={viewedUser.avatarUrl}
              alt={viewedUser.displayName}
              size="xl"
              isOnline={viewedUser.isOnline}
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold">{viewedUser.displayName}</h2>
                {viewedUser.monetizationStatus === 'approved' && (
                  <span title="Approved Creator" className="inline-flex">
                    <CheckCircle2 className="w-4 h-4 text-blue-400" />
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-400">@{viewedUser.username}</p>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {viewedUser.country || 'Global'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{viewedUser.isOnline ? 'Online' : 'Offline'}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isMe ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setDisplayName(viewedUser.displayName);
                    setUsername(viewedUser.username);
                    setBio(viewedUser.bio || '');
                    setCountry(viewedUser.country || 'Global');
                    setAvatarUrl(viewedUser.avatarUrl || '');
                    setEditing(true);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  Edit Profile
                </button>
                {onOpenAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      isAdmin
                        ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                        : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                    {isAdmin ? 'Admin Dashboard' : 'Admin Portal'}
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleFollow}
                  className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    isFollowing
                      ? 'bg-white/10 text-white hover:bg-white/15'
                      : 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                  }`}
                >
                  {isFollowing ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
                <button
                  type="button"
                  onClick={() => onMessageUser(viewedUser.uid)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  Message
                </button>
                <button
                  type="button"
                  onClick={() => setShowReport(true)}
                  aria-label="Report user"
                  className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {viewedUser.bio && <p className="text-sm text-slate-300 leading-relaxed">{viewedUser.bio}</p>}

        <div className="grid grid-cols-3 sm:grid-cols-4 gap-4 pt-4 border-t border-white/[0.06]">
          <div>
            <p className="text-lg font-bold font-mono-tabular">{viewedUser.followersCount}</p>
            <p className="text-xs text-slate-400">Followers</p>
          </div>
          <div>
            <p className="text-lg font-bold font-mono-tabular">{viewedUser.followingCount}</p>
            <p className="text-xs text-slate-400">Following</p>
          </div>
          <div>
            <p className="text-lg font-bold font-mono-tabular">{userPosts.length + userVideos.length}</p>
            <p className="text-xs text-slate-400">Creations</p>
          </div>
          <div className="hidden sm:block">
            <p className="text-lg font-bold font-mono-tabular">{viewedUser.totalLegitimateViews}</p>
            <p className="text-xs text-slate-400">Verified Views</p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300">
          {notice}
        </div>
      )}

      {/* Instagram-style Tabs & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#08090e] border border-white/[0.08] rounded-xl overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('posts')}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'posts'
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            Posts ({userPosts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('videos')}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'videos'
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            Reels ({userVideos.length})
          </button>
          {isMe && (
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`min-h-[36px] px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'saved'
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              Saved ({savedPosts.length + savedVideos.length})
            </button>
          )}
        </div>

        {tab === 'posts' && userPosts.length > 0 && (
          <div className="inline-flex items-center p-1 bg-[#08090e] border border-white/[0.08] rounded-xl">
            <button
              type="button"
              onClick={() => setGridView(true)}
              aria-label="Grid view"
              className={`w-9 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                gridView ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setGridView(false)}
              aria-label="List view"
              className={`w-9 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                !gridView ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {tab === 'posts' ? (
        userPosts.length === 0 ? (
          <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-8 text-center text-xs text-slate-500">
            No posts published yet.
          </div>
        ) : gridView ? (
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
            {userPosts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setLightboxPost(p)}
                className="group relative aspect-square rounded-xl overflow-hidden border border-white/[0.08] bg-[#08090e] text-left cursor-pointer"
              >
                {p.mediaUrl && p.mediaType === 'image' ? (
                  <img
                    src={p.mediaUrl}
                    alt={p.content || 'Post'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : p.mediaUrl && p.mediaType === 'video' ? (
                  <>
                    <video
                      src={p.mediaUrl}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 flex items-center justify-center">
                      <Play className="w-3 h-3 text-white fill-white" />
                    </span>
                  </>
                ) : (
                  <div className="w-full h-full p-3 bg-gradient-to-br from-[#0f172a] via-[#131126] to-[#08090e] flex items-center justify-center text-center">
                    <p className="text-[11px] sm:text-xs text-slate-200 line-clamp-4 leading-relaxed">
                      {p.content}
                    </p>
                  </div>
                )}

                <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-xs font-semibold text-white font-mono-tabular">
                  <span className="inline-flex items-center gap-1">
                    <Heart className="w-4 h-4 fill-white" />
                    {p.likesCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="w-4 h-4 fill-white" />
                    {p.commentsCount}
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {userPosts.map((p) => (
              <div
                key={p.id}
                className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{formatRelativeTime(p.createdAt?.toMillis?.())}</span>
                  <span className="font-mono-tabular">
                    {p.likesCount} likes · {p.commentsCount} comments
                  </span>
                </div>
                {p.content && <p className="text-sm text-slate-200">{p.content}</p>}
                {p.mediaUrl && p.mediaType === 'image' && (
                  <img
                    src={p.mediaUrl}
                    alt="Post"
                    referrerPolicy="no-referrer"
                    className="rounded-xl max-h-72 object-cover"
                  />
                )}
                {p.mediaUrl && p.mediaType === 'video' && (
                  <video src={p.mediaUrl} controls playsInline className="rounded-xl max-h-72 w-full bg-black" />
                )}
              </div>
            ))}
          </div>
        )
      ) : tab === 'videos' ? (
        userVideos.length === 0 ? (
          <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-8 text-center text-xs text-slate-500">
            No Reels uploaded yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {userVideos.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setLightboxVideo(v)}
                className="group relative aspect-[9/16] rounded-2xl overflow-hidden border border-white/[0.08] bg-black text-left cursor-pointer"
              >
                <video
                  src={v.videoUrl}
                  muted
                  playsInline
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/20" />
                <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-1">
                  <p className="text-xs font-semibold text-white truncate">{v.title}</p>
                  <div className="flex items-center gap-2 text-[11px] text-slate-200 font-mono-tabular">
                    <span className="inline-flex items-center gap-1">
                      <Play className="w-3 h-3 fill-white" />
                      {v.legitimateViewsCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3 h-3" />
                      {v.likesCount}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )
      ) : savedPosts.length === 0 && savedVideos.length === 0 ? (
        <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-8 text-center text-xs text-slate-500">
          Bookmark posts or Reels to access them anytime in your Saved collection.
        </div>
      ) : (
        <div className="space-y-4">
          {savedPosts.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-400">Saved Posts</p>
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                {savedPosts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setLightboxPost(p)}
                    className="group relative aspect-square rounded-xl overflow-hidden border border-white/[0.08] bg-[#08090e] text-left cursor-pointer"
                  >
                    {p.mediaUrl && p.mediaType === 'image' ? (
                      <img
                        src={p.mediaUrl}
                        alt={p.content || 'Saved post'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : p.mediaUrl && p.mediaType === 'video' ? (
                      <video src={p.mediaUrl} muted playsInline className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full p-3 bg-gradient-to-br from-[#0f172a] via-[#131126] to-[#08090e] flex items-center justify-center text-center">
                        <p className="text-[11px] text-slate-200 line-clamp-4">{p.content}</p>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {savedVideos.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-400">Saved Reels</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {savedVideos.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setLightboxVideo(v)}
                    className="group relative aspect-[9/16] rounded-2xl overflow-hidden border border-white/[0.08] bg-black text-left cursor-pointer"
                  >
                    <video src={v.videoUrl} muted playsInline className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                    <div className="absolute bottom-2.5 left-2.5 right-2.5">
                      <p className="text-xs font-semibold text-white truncate">{v.title}</p>
                      <p className="text-[11px] text-slate-300">@{v.authorUsername}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Post Lightbox Modal */}
      {lightboxPost && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxPost(null)}
        >
          <div
            className="w-full max-w-lg bg-[#0b0d14] border border-white/10 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MediaAvatar src={lightboxPost.authorAvatar} alt={lightboxPost.authorName} size="sm" />
                <div>
                  <p className="text-xs font-semibold text-white">{lightboxPost.authorName}</p>
                  <p className="text-[11px] text-slate-400">
                    @{lightboxPost.authorUsername} · {formatRelativeTime(lightboxPost.createdAt?.toMillis?.())}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPost(null)}
                aria-label="Close post preview"
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {lightboxPost.mediaUrl && lightboxPost.mediaType === 'image' && (
              <img
                src={lightboxPost.mediaUrl}
                alt="Post"
                referrerPolicy="no-referrer"
                className="w-full max-h-[60vh] object-contain bg-black"
              />
            )}
            {lightboxPost.mediaUrl && lightboxPost.mediaType === 'video' && (
              <video
                src={lightboxPost.mediaUrl}
                controls
                autoPlay
                playsInline
                className="w-full max-h-[60vh] bg-black"
              />
            )}
            <div className="p-4 space-y-2.5">
              {lightboxPost.content && (
                <p className="text-sm text-slate-100 whitespace-pre-wrap">{lightboxPost.content}</p>
              )}
              <div className="flex items-center gap-4 text-xs text-slate-400 font-mono-tabular pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-pink-400" />
                  {lightboxPost.likesCount} likes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 text-blue-400" />
                  {lightboxPost.commentsCount} comments
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reel Lightbox Modal */}
      {lightboxVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxVideo(null)}
        >
          <div
            className="w-full max-w-sm bg-[#0b0d14] border border-white/10 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{lightboxVideo.title}</p>
                <p className="text-[11px] text-slate-400">@{lightboxVideo.authorUsername}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxVideo(null)}
                aria-label="Close reel preview"
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              src={lightboxVideo.videoUrl}
              controls
              autoPlay
              playsInline
              className="w-full aspect-[9/16] max-h-[65vh] object-contain bg-black"
            />
            <div className="p-3.5 text-xs text-slate-400 font-mono-tabular flex items-center justify-between">
              <span>{lightboxVideo.legitimateViewsCount} verified views</span>
              <span>{lightboxVideo.likesCount} likes</span>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0b0d14] border border-white/10 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Edit Profile</h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4">
                <MediaAvatar src={avatarUrl} alt={displayName} size="lg" />
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-blue-400" />
                  {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Display Name</label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Username</label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.USERNAME_MAX}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  className="w-full min-h-[44px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Bio</label>
                <textarea
                  rows={3}
                  maxLength={SCHEMA_LIMITS.BIO_MAX}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full p-3 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Country</label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.COUNTRY_MAX}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {error && <p className="text-xs text-red-400">{error}</p>}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingAvatar}
                  className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReport && (
        <ReportModal
          reporterId={currentUser.uid}
          targetType="user"
          targetId={viewedUser.uid}
          targetAuthorId={viewedUser.uid}
          onClose={() => setShowReport(false)}
          onSubmitted={() => setNotice('User reported for administrator review.')}
        />
      )}
    </div>
  );
}
