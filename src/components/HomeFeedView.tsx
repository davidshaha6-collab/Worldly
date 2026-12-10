import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  ExternalLink,
  Flag,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Send,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import {
  Advertisement,
  CommentItem,
  MediaType,
  PostItem,
  SCHEMA_LIMITS,
  StoryItem,
  UserProfile,
} from '../types/worldly';
import {
  addPostComment,
  createPost,
  deletePost,
  fetchPostComments,
  recordAdImpression,
  sharePost,
  toggleFollowUser,
  toggleLikePost,
} from '../lib/worldlyService';
import { sanitizeExternalUrl, uploadMediaToStorage } from '../lib/storage';
import { MediaAvatar, formatRelativeTime } from './MediaAvatar';
import { StoriesBar } from './StoriesBar';
import { ReportModal } from './ReportModal';

export function HomeFeedView({
  profile,
  posts,
  stories,
  ads,
  likedPostIds,
  followingIds,
  onPostsChange,
  onStoriesChange,
  onLikedChange,
  onFollowingChange,
  onOpenUserProfile,
}: {
  profile: UserProfile;
  posts: PostItem[];
  stories: StoryItem[];
  ads: Advertisement[];
  likedPostIds: Set<string>;
  followingIds: Set<string>;
  onPostsChange: React.Dispatch<React.SetStateAction<PostItem[]>>;
  onStoriesChange: React.Dispatch<React.SetStateAction<StoryItem[]>>;
  onLikedChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onFollowingChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onOpenUserProfile: (uid: string) => void;
}) {
  const [sortMode, setSortMode] = useState<'newest' | 'following' | 'recommended' | 'saved'>('newest');
  const [content, setContent] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string>('');
  const [mediaType, setMediaType] = useState<MediaType>('none');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [composerError, setComposerError] = useState('');

  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, CommentItem[]>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [shareNoticeId, setShareNoticeId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<PostItem | null>(null);
  const [reportToast, setReportToast] = useState('');
  const [burstPostId, setBurstPostId] = useState<string | null>(null);
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`worldly_saved_posts_${profile.uid}`);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const trackedAdIds = useRef<Set<string>>(new Set());
  const burstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`worldly_saved_posts_${profile.uid}`);
      setSavedPostIds(raw ? new Set(JSON.parse(raw) as string[]) : new Set());
    } catch {
      setSavedPostIds(new Set());
    }
  }, [profile.uid]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
    };
  }, []);

  const storyAuthorIds = useMemo(() => new Set(stories.map((s) => s.authorId)), [stories]);

  const feedAds = useMemo(
    () => ads.filter((a) => a.placement === 'feed' && a.status === 'active'),
    [ads]
  );

  useEffect(() => {
    feedAds.forEach((ad) => {
      if (!trackedAdIds.current.has(ad.id)) {
        trackedAdIds.current.add(ad.id);
        recordAdImpression(ad.id);
      }
    });
  }, [feedAds]);

  const displayedPosts = useMemo(() => {
    let list = [...posts];
    if (sortMode === 'following') {
      list = list.filter((p) => followingIds.has(p.authorId) || p.authorId === profile.uid);
    } else if (sortMode === 'saved') {
      list = list.filter((p) => savedPostIds.has(p.id));
    }
    if (sortMode === 'recommended') {
      return list.sort((a, b) => {
        const scoreA = a.likesCount * 2 + a.commentsCount * 3 + a.sharesCount * 4 + (followingIds.has(a.authorId) ? 5 : 0);
        const scoreB = b.likesCount * 2 + b.commentsCount * 3 + b.sharesCount * 4 + (followingIds.has(b.authorId) ? 5 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
      });
    }
    return list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  }, [posts, sortMode, followingIds, profile.uid, savedPostIds]);

  function handleSelectMedia(file: File | undefined, type: 'image' | 'video') {
    if (!file) return;
    setComposerError('');
    setMediaFile(file);
    setMediaType(type);
    setMediaPreview(URL.createObjectURL(file));
  }

  function clearMedia() {
    setMediaFile(null);
    setMediaType('none');
    setMediaPreview('');
    setUploadProgress(0);
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setComposerError('');
    if (!content.trim() && !mediaFile) {
      setComposerError('Add text or attach a photo/video before publishing.');
      return;
    }
    setPublishing(true);
    try {
      let mediaUrl: string | undefined;
      if (mediaFile && (mediaType === 'image' || mediaType === 'video')) {
        const safeName = mediaFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        mediaUrl = await uploadMediaToStorage(
          mediaFile,
          `posts/${profile.uid}/${Date.now()}_${safeName}`,
          mediaType,
          setUploadProgress
        );
      }
      const created = await createPost(profile, {
        content,
        mediaUrl,
        mediaType,
      });
      onPostsChange((prev) => [created, ...prev]);
      setContent('');
      clearMedia();
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : 'Failed to publish post.');
    } finally {
      setPublishing(false);
    }
  }

  async function handleLike(post: PostItem) {
    const isLiked = likedPostIds.has(post.id);
    // Optimistic UI
    onLikedChange((prev) => {
      const next = new Set(prev);
      if (isLiked) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    onPostsChange((prev) =>
      prev.map((p) =>
        p.id === post.id ? { ...p, likesCount: Math.max(0, p.likesCount + (isLiked ? -1 : 1)) } : p
      )
    );
    try {
      await toggleLikePost(profile, post, isLiked);
    } catch {
      // Revert on failure
      onLikedChange((prev) => {
        const next = new Set(prev);
        if (isLiked) next.add(post.id);
        else next.delete(post.id);
        return next;
      });
    }
  }

  async function handleToggleComments(postId: string) {
    if (openCommentsPostId === postId) {
      setOpenCommentsPostId(null);
      return;
    }
    setOpenCommentsPostId(postId);
    if (!commentsMap[postId]) {
      setLoadingComments(true);
      try {
        const list = await fetchPostComments(postId);
        setCommentsMap((prev) => ({ ...prev, [postId]: list }));
      } finally {
        setLoadingComments(false);
      }
    }
  }

  async function handleAddComment(e: React.FormEvent, post: PostItem) {
    e.preventDefault();
    if (!commentDraft.trim()) return;
    const text = commentDraft.trim();
    setCommentDraft('');
    const created = await addPostComment(profile, post, text);
    setCommentsMap((prev) => ({
      ...prev,
      [post.id]: [...(prev[post.id] || []), created],
    }));
    onPostsChange((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, commentsCount: p.commentsCount + 1 } : p))
    );
  }

  async function handleShare(post: PostItem) {
    await sharePost(post.id);
    onPostsChange((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, sharesCount: p.sharesCount + 1 } : p))
    );
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?post=${post.id}`);
    } catch {
      // Clipboard optional
    }
    setShareNoticeId(post.id);
    window.setTimeout(() => setShareNoticeId(null), 2000);
  }

  async function handleFollowToggle(targetUid: string) {
    const currentlyFollowing = followingIds.has(targetUid);
    const nextState = await toggleFollowUser(profile, targetUid, currentlyFollowing);
    onFollowingChange((prev) => {
      const next = new Set(prev);
      if (nextState) next.add(targetUid);
      else next.delete(targetUid);
      return next;
    });
  }

  async function handleDeletePost(postId: string) {
    await deletePost(postId);
    onPostsChange((prev) => prev.filter((p) => p.id !== postId));
  }

  function handleDoubleTapMedia(post: PostItem) {
    if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
    setBurstPostId(post.id);
    burstTimerRef.current = window.setTimeout(() => setBurstPostId(null), 700);
    if (!likedPostIds.has(post.id)) {
      void handleLike(post);
    }
  }

  function toggleSavePost(postId: string) {
    setSavedPostIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      try {
        localStorage.setItem(`worldly_saved_posts_${profile.uid}`, JSON.stringify(Array.from(next)));
      } catch {
        // Ignore storage quota issues
      }
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <StoriesBar
        profile={profile}
        stories={stories}
        onStoryCreated={(s) => onStoriesChange((prev) => [s, ...prev])}
        onStoryDeleted={(id) => onStoriesChange((prev) => prev.filter((s) => s.id !== id))}
      />

      {/* Composer */}
      <form
        onSubmit={handlePublish}
        className="surface-card rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <MediaAvatar src={profile.avatarUrl} alt={profile.displayName} size="md" isOnline />
          <textarea
            rows={3}
            maxLength={SCHEMA_LIMITS.POST_CONTENT_MAX}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share a thought, photo, video, or #topic with the world..."
            className="w-full bg-transparent text-sm sm:text-base text-white placeholder:text-slate-500 focus:outline-none resize-none leading-relaxed"
          />
        </div>

        {mediaPreview && (
          <div className="relative rounded-xl overflow-hidden border border-white/10 bg-black">
            <button
              type="button"
              onClick={clearMedia}
              aria-label="Remove attachment"
              className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {mediaType === 'video' ? (
              <video src={mediaPreview} controls className="w-full max-h-80 object-contain" />
            ) : (
              <img src={mediaPreview} alt="Upload preview" className="w-full max-h-80 object-cover" />
            )}
          </div>
        )}

        {publishing && mediaFile && (
          <div className="space-y-1">
            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-500 transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 font-mono-tabular">Uploading media {uploadProgress}%</p>
          </div>
        )}

        {composerError && <p className="text-xs text-red-400">{composerError}</p>}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-2">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => handleSelectMedia(e.target.files?.[0], 'image')}
              className="hidden"
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => handleSelectMedia(e.target.files?.[0], 'video')}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 text-xs font-medium text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              Photo
            </button>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 text-xs font-medium text-purple-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <VideoIcon className="w-4 h-4 text-purple-400" />
              Video
            </button>
          </div>
          <div className="flex items-center gap-3">
            {content.length > 0 && (
              <span className="text-[11px] text-slate-500 font-mono-tabular">
                {content.length}/{SCHEMA_LIMITS.POST_CONTENT_MAX}
              </span>
            )}
            <button
              type="submit"
              disabled={publishing}
              className="min-h-[40px] px-5 py-2 rounded-xl brand-gradient-bg text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-md active:scale-[0.98] transition-all"
            >
              {publishing ? 'Publishing...' : 'Publish Post'}
            </button>
          </div>
        </div>
      </form>

      {/* Feed Filter Switcher */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#0a0b10] border border-white/[0.08] rounded-xl overflow-x-auto max-w-full">
          {(
            [
              { id: 'newest', label: 'Newest' },
              { id: 'following', label: 'Following' },
              { id: 'recommended', label: 'Recommended' },
              { id: 'saved', label: `Saved (${savedPostIds.size})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSortMode(tab.id)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                sortMode === tab.id
                  ? 'brand-gradient-bg text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 font-mono-tabular shrink-0">
          {displayedPosts.length} {displayedPosts.length === 1 ? 'post' : 'posts'}
        </span>
      </div>

      {reportToast && (
        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300">
          {reportToast}
        </div>
      )}

      {/* Sponsored Placement */}
      {feedAds.slice(0, 1).map((ad) => (
        <article
          key={ad.id}
          className="bg-[#090b12] border border-blue-500/25 rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Sponsored · {ad.sponsorName}</span>
            <a
              href={sanitizeExternalUrl(ad.targetUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 font-medium"
            >
              {ad.ctaLabel}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <h3 className="font-display text-base font-bold text-white">{ad.title}</h3>
          <p className="text-sm text-slate-300 leading-relaxed">{ad.body}</p>
          {ad.mediaUrl && (
            <img
              src={ad.mediaUrl}
              alt={ad.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-64 object-cover rounded-xl border border-white/10"
            />
          )}
        </article>
      ))}

      {/* Posts List */}
      {displayedPosts.length === 0 ? (
        <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-10 text-center space-y-2">
          <p className="font-display text-base font-semibold text-white">Your feed is ready</p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Publish the first post above or follow creators in Discover to fill your global stream.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedPosts.map((post) => {
            const isLiked = likedPostIds.has(post.id);
            const isMine = post.authorId === profile.uid;
            const isFollowing = followingIds.has(post.authorId);
            const commentsOpen = openCommentsPostId === post.id;
            const comments = commentsMap[post.id] || [];

            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="surface-card hover:border-blue-500/30 transition-colors rounded-2xl p-5 space-y-4"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile(post.authorId)}
                    className="flex items-center gap-3 text-left min-w-0 cursor-pointer group"
                  >
                    <div
                      className={
                        storyAuthorIds.has(post.authorId)
                          ? 'p-[2px] rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 shrink-0'
                          : 'shrink-0'
                      }
                    >
                      <div className={storyAuthorIds.has(post.authorId) ? 'p-[1.5px] rounded-full bg-[#080910]' : ''}>
                        <MediaAvatar src={post.authorAvatar} alt={post.authorName} size="md" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white group-hover:text-blue-400 transition-colors truncate">
                        {post.authorName}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        <span className="truncate">@{post.authorUsername}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(post.createdAt?.toMillis?.())}</span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isMine && (
                      <button
                        type="button"
                        onClick={() => handleFollowToggle(post.authorId)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isFollowing
                            ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                            : 'bg-blue-600/20 text-blue-300 hover:bg-blue-600/30 border border-blue-500/30'
                        }`}
                      >
                        {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                    {isMine ? (
                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id)}
                        aria-label="Delete post"
                        className="w-9 h-9 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setReportTarget(post)}
                        aria-label="Report post"
                        className="w-9 h-9 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Content */}
                {post.content && (
                  <p className="text-sm sm:text-[15px] text-slate-100 leading-relaxed whitespace-pre-wrap">
                    {post.content}
                  </p>
                )}

                {/* Media */}
                {post.mediaUrl && post.mediaType === 'image' && (
                  <div
                    onDoubleClick={() => handleDoubleTapMedia(post)}
                    className="relative rounded-xl overflow-hidden border border-white/[0.08] bg-black select-none cursor-pointer"
                    title="Double-tap to like"
                  >
                    <img
                      src={post.mediaUrl}
                      alt="Post attachment"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[520px] object-cover"
                    />
                    <AnimatePresence>
                      {burstPostId === post.id && (
                        <motion.div
                          initial={{ scale: 0.4, opacity: 0 }}
                          animate={{ scale: [0.4, 1.25, 1], opacity: [0, 1, 0] }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.65 }}
                          className="absolute inset-0 flex items-center justify-center pointer-events-none"
                        >
                          <Heart className="w-24 h-24 text-pink-500 fill-pink-500 drop-shadow-[0_0_24px_rgba(236,72,153,0.75)]" />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
                {post.mediaUrl && post.mediaType === 'video' && (
                  <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-black">
                    <video
                      src={post.mediaUrl}
                      controls
                      playsInline
                      className="w-full max-h-[520px] object-contain"
                    />
                  </div>
                )}

                {/* Hashtags (unboxed zero-pill typography) */}
                {post.hashtags && post.hashtags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs brand-accent-text">
                    {post.hashtags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs text-slate-400">
                  <div className="flex items-center gap-1 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => handleLike(post)}
                      className={`min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer font-mono-tabular ${
                        isLiked ? 'text-pink-400 bg-pink-500/15' : 'hover:bg-pink-500/10 hover:text-pink-300'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                      <span>{post.likesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleComments(post.id)}
                      className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 hover:bg-blue-500/10 hover:text-blue-300 transition-colors cursor-pointer font-mono-tabular"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{post.commentsCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShare(post)}
                      className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 hover:bg-cyan-500/10 hover:text-cyan-300 transition-colors cursor-pointer font-mono-tabular"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>{post.sharesCount}</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {shareNoticeId === post.id && (
                      <span className="text-xs text-blue-400">Link copied</span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSavePost(post.id)}
                      aria-label={savedPostIds.has(post.id) ? 'Remove bookmark' : 'Save post'}
                      className={`min-h-[40px] w-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        savedPostIds.has(post.id)
                          ? 'text-amber-400 bg-amber-500/15'
                          : 'hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${savedPostIds.has(post.id) ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Comments Section */}
                {commentsOpen && (
                  <div className="pt-3 border-t border-white/[0.06] space-y-3">
                    {loadingComments ? (
                      <p className="text-xs text-slate-500">Loading comments...</p>
                    ) : comments.length === 0 ? (
                      <p className="text-xs text-slate-500">No comments yet. Start the conversation.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                        {comments.map((c) => (
                          <div key={c.id} className="flex items-start gap-2.5 text-sm">
                            <MediaAvatar src={c.authorAvatar} alt={c.authorName} size="sm" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-semibold text-white">{c.authorName}</span>
                                <span className="text-slate-500">@{c.authorUsername}</span>
                                <span className="text-slate-600">·</span>
                                <span className="text-slate-500">
                                  {formatRelativeTime(c.createdAt?.toMillis?.())}
                                </span>
                              </div>
                              <p className="text-xs sm:text-sm text-slate-200 mt-0.5 break-words">{c.text}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={(e) => handleAddComment(e, post)} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.COMMENT_MAX}
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder="Write a comment..."
                        className="flex-1 min-h-[40px] px-3.5 bg-[#040509] border border-white/10 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Send comment"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      {reportTarget && (
        <ReportModal
          reporterId={profile.uid}
          targetType="post"
          targetId={reportTarget.id}
          targetAuthorId={reportTarget.authorId}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => setReportToast('Report submitted for administrator review.')}
        />
      )}
    </div>
  );
}
