import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Disc3,
  Eye,
  Flag,
  Heart,
  MessageCircle,
  Music2,
  Play,
  Plus,
  Send,
  Share2,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CommentItem,
  PlatformConfig,
  SCHEMA_LIMITS,
  ShortVideoItem,
  UserProfile,
} from '../types/worldly';
import {
  addVideoComment,
  createShortVideo,
  deleteShortVideo,
  fetchVideoComments,
  recordVideoView,
  shareVideo,
  toggleFollowUser,
  toggleLikeVideo,
} from '../lib/worldlyService';
import { uploadMediaToStorage } from '../lib/storage';
import { MediaAvatar, formatRelativeTime } from './MediaAvatar';
import { ReportModal } from './ReportModal';

export function ShortVideosView({
  profile,
  videos,
  platformConfig,
  likedVideoIds,
  followingIds,
  onVideosChange,
  onLikedChange,
  onFollowingChange,
  onOpenUserProfile,
}: {
  profile: UserProfile;
  videos: ShortVideoItem[];
  platformConfig: PlatformConfig;
  likedVideoIds: Set<string>;
  followingIds: Set<string>;
  onVideosChange: React.Dispatch<React.SetStateAction<ShortVideoItem[]>>;
  onLikedChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onFollowingChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onOpenUserProfile: (uid: string) => void;
}) {
  const [feedTab, setFeedTab] = useState<'foryou' | 'following' | 'saved'>('foryou');
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [playbackPct, setPlaybackPct] = useState(0);
  const [showHeartBurst, setShowHeartBurst] = useState(false);

  const [savedVideoIds, setSavedVideoIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`worldly_saved_videos_${profile.uid}`);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const [showUpload, setShowUpload] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [reportTarget, setReportTarget] = useState<ShortVideoItem | null>(null);
  const [statusNotice, setStatusNotice] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const watchedSecondsRef = useRef(0);
  const recordedIdsRef = useRef<Set<string>>(new Set());
  const tapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const wheelLockRef = useRef(0);

  const displayedVideos = useMemo(() => {
    if (feedTab === 'following') {
      return videos.filter((v) => followingIds.has(v.authorId) || v.authorId === profile.uid);
    }
    if (feedTab === 'saved') {
      return videos.filter((v) => savedVideoIds.has(v.id));
    }
    // For You: blend engagement + recency
    return [...videos].sort((a, b) => {
      const scoreA = a.likesCount * 2 + a.legitimateViewsCount + a.sharesCount * 3;
      const scoreB = b.likesCount * 2 + b.legitimateViewsCount + b.sharesCount * 3;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
    });
  }, [videos, feedTab, followingIds, profile.uid, savedVideoIds]);

  const currentVideo = displayedVideos[activeIndex] || null;

  useEffect(() => {
    setActiveIndex(0);
  }, [feedTab]);

  useEffect(() => {
    if (activeIndex >= displayedVideos.length && displayedVideos.length > 0) {
      setActiveIndex(0);
    }
  }, [displayedVideos.length, activeIndex]);

  useEffect(() => {
    setPaused(false);
    setPlaybackPct(0);
    watchedSecondsRef.current = 0;
    setShowComments(false);
  }, [currentVideo?.id]);

  // Keyboard Up / Down arrow navigation (TikTok desktop ergonomics)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showUpload || showComments || reportTarget) return;
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(displayedVideos.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [displayedVideos.length, showUpload, showComments, reportTarget]);

  // Accurate watch-time tracking for anti-bot view verification + progress bar
  useEffect(() => {
    if (!currentVideo) return;
    const vid = currentVideo;

    const interval = window.setInterval(() => {
      const el = videoRef.current;
      if (el) {
        if (el.duration > 0) {
          setPlaybackPct(Math.min(100, (el.currentTime / el.duration) * 100));
        }
        if (!el.paused && !el.ended) {
          watchedSecondsRef.current += 0.5;
          if (
            watchedSecondsRef.current >= platformConfig.minWatchSeconds &&
            !recordedIdsRef.current.has(vid.id)
          ) {
            recordedIdsRef.current.add(vid.id);
            recordVideoView(profile.uid, vid, watchedSecondsRef.current, platformConfig.minWatchSeconds).then(
              (res) => {
                if (res.recorded) {
                  onVideosChange((prev) =>
                    prev.map((item) =>
                      item.id === vid.id
                        ? {
                            ...item,
                            viewsCount: item.viewsCount + 1,
                            legitimateViewsCount: item.legitimateViewsCount + (res.isLegitimate ? 1 : 0),
                            flaggedViewsCount: item.flaggedViewsCount + (res.isLegitimate ? 0 : 1),
                          }
                        : item
                    )
                  );
                }
              }
            );
          }
        }
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [currentVideo?.id, platformConfig.minWatchSeconds, profile.uid, onVideosChange]);

  function togglePlayPause() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setPaused(false);
    } else {
      el.pause();
      setPaused(true);
    }
  }

  function handleVideoStageTap() {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      // Double-tap -> TikTok heart burst & like
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      setShowHeartBurst(true);
      window.setTimeout(() => setShowHeartBurst(false), 750);
      if (currentVideo && !likedVideoIds.has(currentVideo.id)) {
        handleLike();
      }
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
      tapTimerRef.current = window.setTimeout(() => {
        togglePlayPause();
        tapTimerRef.current = null;
      }, 260);
    }
  }

  function handleStageWheel(e: React.WheelEvent) {
    const now = Date.now();
    if (now - wheelLockRef.current < 420) return;
    if (Math.abs(e.deltaY) > 25) {
      wheelLockRef.current = now;
      if (e.deltaY > 0) {
        setActiveIndex((i) => Math.min(displayedVideos.length - 1, i + 1));
      } else {
        setActiveIndex((i) => Math.max(0, i - 1));
      }
    }
  }

  function toggleSaveVideo(videoId: string) {
    setSavedVideoIds((prev) => {
      const next = new Set(prev);
      if (next.has(videoId)) next.delete(videoId);
      else next.add(videoId);
      try {
        localStorage.setItem(`worldly_saved_videos_${profile.uid}`, JSON.stringify(Array.from(next)));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }

  async function handleUploadVideo(e: React.FormEvent) {
    e.preventDefault();
    if (!videoFile) {
      setUploadError('Choose a video file (MP4, WebM, or MOV).');
      return;
    }
    setUploadError('');
    setUploading(true);
    try {
      const safeName = videoFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = await uploadMediaToStorage(
        videoFile,
        `videos/${profile.uid}/${Date.now()}_${safeName}`,
        'video',
        setUploadProgress
      );
      const created = await createShortVideo(profile, {
        title,
        caption,
        videoUrl: url,
        durationSec: 15,
      });
      onVideosChange((prev) => [created, ...prev]);
      setFeedTab('foryou');
      setActiveIndex(0);
      setShowUpload(false);
      setTitle('');
      setCaption('');
      setVideoFile(null);
      setUploadProgress(0);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleLike() {
    if (!currentVideo) return;
    const isLiked = likedVideoIds.has(currentVideo.id);
    onLikedChange((prev) => {
      const next = new Set(prev);
      if (isLiked) next.delete(currentVideo.id);
      else next.add(currentVideo.id);
      return next;
    });
    onVideosChange((prev) =>
      prev.map((v) =>
        v.id === currentVideo.id
          ? { ...v, likesCount: Math.max(0, v.likesCount + (isLiked ? -1 : 1)) }
          : v
      )
    );
    await toggleLikeVideo(profile, currentVideo, isLiked);
  }

  async function handleOpenComments() {
    if (!currentVideo) return;
    setShowComments(true);
    const list = await fetchVideoComments(currentVideo.id);
    setComments(list);
  }

  async function handleSendComment(e: React.FormEvent) {
    e.preventDefault();
    if (!currentVideo || !commentDraft.trim()) return;
    const text = commentDraft.trim();
    setCommentDraft('');
    const created = await addVideoComment(profile, currentVideo, text);
    setComments((prev) => [...prev, created]);
    onVideosChange((prev) =>
      prev.map((v) => (v.id === currentVideo.id ? { ...v, commentsCount: v.commentsCount + 1 } : v))
    );
  }

  async function handleShare() {
    if (!currentVideo) return;
    await shareVideo(currentVideo.id);
    onVideosChange((prev) =>
      prev.map((v) => (v.id === currentVideo.id ? { ...v, sharesCount: v.sharesCount + 1 } : v))
    );
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?video=${currentVideo.id}`);
    } catch {
      // Optional
    }
    setStatusNotice('Video link copied');
    window.setTimeout(() => setStatusNotice(''), 2000);
  }

  async function handleDelete() {
    if (!currentVideo) return;
    await deleteShortVideo(currentVideo.id);
    onVideosChange((prev) => prev.filter((v) => v.id !== currentVideo.id));
    setActiveIndex(0);
  }

  async function handleFollow() {
    if (!currentVideo) return;
    const currentlyFollowing = followingIds.has(currentVideo.authorId);
    const nextState = await toggleFollowUser(profile, currentVideo.authorId, currentlyFollowing);
    onFollowingChange((prev) => {
      const next = new Set(prev);
      if (nextState) next.add(currentVideo.authorId);
      else next.delete(currentVideo.authorId);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      {/* Header Bar with TikTok-style For You / Following / Saved Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#0a0b12] border border-purple-500/20 rounded-xl">
          {(
            [
              { id: 'foryou', label: 'For You' },
              { id: 'following', label: 'Following' },
              { id: 'saved', label: 'Saved' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFeedTab(t.id)}
              className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                feedTab === t.id
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowUpload(true)}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-md shadow-purple-600/20"
        >
          <Plus className="w-4 h-4" />
          Upload Reel
        </button>
      </div>

      {statusNotice && (
        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300">
          {statusNotice}
        </div>
      )}

      {!currentVideo ? (
        <div className="bg-[#08090e] border border-white/[0.08] rounded-2xl p-12 text-center space-y-4">
          <p className="font-display text-lg font-semibold text-white">
            {feedTab === 'saved'
              ? 'No saved videos yet'
              : feedTab === 'following'
                ? 'No clips from creators you follow yet'
                : 'No short videos uploaded yet'}
          </p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {feedTab === 'foryou'
              ? 'Upload a vertical MP4 or WebM clip to start streaming on WORLDLY and earning eligible views.'
              : 'Switch to For You or upload your own clip to get started.'}
          </p>
          {feedTab === 'foryou' && (
            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-sm font-semibold text-white cursor-pointer"
            >
              Upload First Short Video
            </button>
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Vertical TikTok-Style Player Stage */}
          <div className="lg:col-span-7 flex justify-center">
            <div
              onWheel={handleStageWheel}
              onTouchStart={(e) => {
                touchStartYRef.current = e.touches[0]?.clientY ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartYRef.current === null) return;
                const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
                const diff = touchStartYRef.current - endY;
                touchStartYRef.current = null;
                if (Math.abs(diff) > 48) {
                  if (diff > 0) {
                    setActiveIndex((i) => Math.min(displayedVideos.length - 1, i + 1));
                  } else {
                    setActiveIndex((i) => Math.max(0, i - 1));
                  }
                }
              }}
              className="relative w-full max-w-[420px] h-[76vh] min-h-[540px] max-h-[780px] rounded-3xl overflow-hidden bg-black border border-purple-500/25 shadow-2xl shadow-purple-900/20 select-none"
            >
              <video
                ref={videoRef}
                key={currentVideo.id}
                src={currentVideo.videoUrl}
                autoPlay
                loop
                playsInline
                muted={muted}
                onClick={handleVideoStageTap}
                className="w-full h-full object-cover cursor-pointer"
              />

              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-transparent to-black/45 pointer-events-none" />

              {/* Double-Tap Heart Burst */}
              <AnimatePresence>
                {showHeartBurst && (
                  <motion.div
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1.25, opacity: 1 }}
                    exit={{ scale: 1.6, opacity: 0 }}
                    transition={{ duration: 0.35 }}
                    className="absolute inset-0 m-auto w-24 h-24 flex items-center justify-center pointer-events-none"
                  >
                    <Heart className="w-20 h-20 text-pink-500 fill-pink-500 drop-shadow-[0_0_24px_rgba(236,72,153,0.75)]" />
                  </motion.div>
                )}
              </AnimatePresence>

              {paused && (
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label="Play video"
                  className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white cursor-pointer"
                >
                  <Play className="w-7 h-7 fill-current ml-0.5" />
                </button>
              )}

              {/* Top Controls */}
              <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-white/95 bg-black/55 backdrop-blur-md px-3 py-1.5 rounded-full font-mono-tabular">
                  <Eye className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{currentVideo.viewsCount} views</span>
                  {currentVideo.monetizationEligible && (
                    <span title="Monetization Eligible" className="inline-flex">
                      <CheckCircle2 className="w-3.5 h-3.5 text-purple-400" />
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center text-white cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </div>

              {/* TikTok Right Action Rail */}
              <div className="absolute right-3 bottom-6 flex flex-col items-center gap-3.5">
                {/* Creator Avatar + Quick Follow Badge */}
                <div className="relative mb-1">
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile(currentVideo.authorId)}
                    className="rounded-full p-[2px] bg-gradient-to-tr from-cyan-400 to-purple-500 cursor-pointer"
                  >
                    <MediaAvatar src={currentVideo.authorAvatar} alt={currentVideo.authorName} size="md" />
                  </button>
                  {currentVideo.authorId !== profile.uid && !followingIds.has(currentVideo.authorId) && (
                    <button
                      type="button"
                      onClick={handleFollow}
                      aria-label="Follow creator"
                      className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-pink-500 hover:bg-pink-400 text-white flex items-center justify-center shadow cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleLike}
                  className="flex flex-col items-center gap-1 text-white cursor-pointer min-w-[44px]"
                >
                  <div
                    className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center transition-colors ${
                      likedVideoIds.has(currentVideo.id)
                        ? 'bg-pink-600/85 text-white'
                        : 'bg-black/55 hover:bg-black/75'
                    }`}
                  >
                    <Heart
                      className={`w-5 h-5 ${likedVideoIds.has(currentVideo.id) ? 'fill-current' : ''}`}
                    />
                  </div>
                  <span className="text-xs font-mono-tabular">{currentVideo.likesCount}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenComments}
                  className="flex flex-col items-center gap-1 text-white cursor-pointer min-w-[44px]"
                >
                  <div className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md flex items-center justify-center">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono-tabular">{currentVideo.commentsCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSaveVideo(currentVideo.id)}
                  aria-label="Bookmark video"
                  className="flex flex-col items-center gap-1 text-white cursor-pointer min-w-[44px]"
                >
                  <div
                    className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center transition-colors ${
                      savedVideoIds.has(currentVideo.id)
                        ? 'bg-amber-500/85 text-white'
                        : 'bg-black/55 hover:bg-black/75'
                    }`}
                  >
                    <Bookmark
                      className={`w-5 h-5 ${savedVideoIds.has(currentVideo.id) ? 'fill-current' : ''}`}
                    />
                  </div>
                  <span className="text-[11px]">{savedVideoIds.has(currentVideo.id) ? 'Saved' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="flex flex-col items-center gap-1 text-white cursor-pointer min-w-[44px]"
                >
                  <div className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md flex items-center justify-center">
                    <Share2 className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono-tabular">{currentVideo.sharesCount}</span>
                </button>

                {currentVideo.authorId === profile.uid ? (
                  <button
                    type="button"
                    onClick={handleDelete}
                    aria-label="Delete video"
                    className="w-10 h-10 rounded-full bg-black/55 hover:bg-red-600/80 backdrop-blur-md flex items-center justify-center text-white cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReportTarget(currentVideo)}
                    aria-label="Report video"
                    className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md flex items-center justify-center text-white cursor-pointer"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                )}

                {/* Spinning Audio Disc */}
                <div
                  className={`w-10 h-10 rounded-full bg-gradient-to-tr from-slate-900 via-purple-900 to-blue-800 border border-white/25 flex items-center justify-center ${
                    paused ? '' : 'animate-spin'
                  }`}
                  style={{ animationDuration: '5s' }}
                  title={`Original Sound · @${currentVideo.authorUsername}`}
                >
                  <Disc3 className="w-5 h-5 text-cyan-300" />
                </div>
              </div>

              {/* Bottom Overlay Info + Sound Marquee */}
              <div className="absolute left-4 right-16 bottom-5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile(currentVideo.authorId)}
                    className="text-sm font-bold text-white hover:text-cyan-300 cursor-pointer"
                  >
                    @{currentVideo.authorUsername}
                  </button>
                  {currentVideo.authorId !== profile.uid && (
                    <button
                      type="button"
                      onClick={handleFollow}
                      className="px-2.5 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-medium text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      {followingIds.has(currentVideo.authorId) ? (
                        <>
                          <UserCheck className="w-3 h-3" /> Following
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3 h-3" /> Follow
                        </>
                      )}
                    </button>
                  )}
                </div>
                <p className="text-sm font-semibold text-white">{currentVideo.title}</p>
                {currentVideo.caption && (
                  <p className="text-xs text-slate-200 line-clamp-2">{currentVideo.caption}</p>
                )}
                {currentVideo.hashtags.length > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs text-cyan-300">
                    {currentVideo.hashtags.map((t) => (
                      <span key={t}>#{t}</span>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-1.5 text-[11px] text-slate-300 pt-0.5">
                  <Music2 className="w-3 h-3 text-purple-300 shrink-0" />
                  <span className="truncate">Original Sound · {currentVideo.authorName}</span>
                </div>
              </div>

              {/* Live Playback Scrubber Line */}
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/15">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-blue-500 to-pink-500 transition-[width] duration-200"
                  style={{ width: `${playbackPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Queue & Up Next Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#080910] border border-blue-500/20 rounded-2xl p-4 flex items-center justify-between">
              <div className="text-xs text-slate-300">
                <span className="font-mono-tabular font-semibold text-white">
                  Clip {activeIndex + 1} of {displayedVideos.length}
                </span>
                <p className="text-[11px] text-slate-400">Swipe, scroll, or use arrow keys · Double-tap to like</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white disabled:opacity-30 inline-flex items-center gap-1 text-xs cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" /> Prev
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= displayedVideos.length - 1}
                  onClick={() => setActiveIndex((i) => Math.min(displayedVideos.length - 1, i + 1))}
                  className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white disabled:opacity-30 inline-flex items-center gap-1 text-xs cursor-pointer"
                >
                  Next <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-[#080910] border border-white/[0.08] rounded-2xl p-4 space-y-3 max-h-[540px] overflow-y-auto">
              <h3 className="font-display text-sm font-semibold text-white">Up Next</h3>
              {displayedVideos.map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                    idx === activeIndex
                      ? 'bg-gradient-to-r from-blue-600/20 to-purple-600/20 border-blue-500/40'
                      : 'bg-[#0c0e16] border-white/[0.06] hover:border-white/15'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{v.title}</p>
                    <p className="text-xs text-slate-400 truncate">
                      @{v.authorUsername} · {v.legitimateViewsCount} verified views
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 font-mono-tabular shrink-0">
                    {formatRelativeTime(v.createdAt?.toMillis?.())}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Comments Drawer */}
      {showComments && currentVideo && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-[#0b0d14] border border-white/10 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Comments ({currentVideo.commentsCount})
              </h3>
              <button
                type="button"
                onClick={() => setShowComments(false)}
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5">
                    <MediaAvatar src={c.authorAvatar} alt={c.authorName} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-slate-400">
                        <span className="font-semibold text-white">{c.authorName}</span> ·{' '}
                        {formatRelativeTime(c.createdAt?.toMillis?.())}
                      </p>
                      <p className="text-sm text-slate-200 mt-0.5">{c.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendComment} className="flex items-center gap-2 pt-2 border-t border-white/10">
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.COMMENT_MAX}
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 min-h-[44px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Upload Video Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0b0d14] border border-white/10 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Upload Short Video</h3>
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUploadVideo} className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-7 px-4 rounded-2xl border border-dashed border-white/15 hover:border-purple-500/60 bg-[#05060a] flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
              >
                <Upload className="w-6 h-6 text-purple-400" />
                <span className="text-sm font-medium text-white">
                  {videoFile ? videoFile.name : 'Select MP4, WebM, or MOV video'}
                </span>
                <span className="text-xs text-slate-500">Maximum 50 MB</span>
              </button>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Video Title</label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.VIDEO_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Tokyo midnight street soundscape"
                  className="w-full min-h-[44px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Caption & Hashtags</label>
                <textarea
                  rows={2}
                  maxLength={SCHEMA_LIMITS.VIDEO_CAPTION_MAX}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Describe your clip and add #hashtags..."
                  className="w-full p-3 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              {uploading && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-400 font-mono-tabular">Uploading {uploadProgress}%</p>
                </div>
              )}

              {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-sm font-medium text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !videoFile}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {uploading ? 'Uploading...' : 'Publish Video'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reportTarget && (
        <ReportModal
          reporterId={profile.uid}
          targetType="video"
          targetId={reportTarget.id}
          targetAuthorId={reportTarget.authorId}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => setStatusNotice('Video reported for administrator review.')}
        />
      )}
    </div>
  );
}
