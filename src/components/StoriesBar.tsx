import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { StoryItem, UserProfile } from '../types/worldly';
import {
  createStory,
  deleteStory,
  incrementStoryView,
  sendMessage,
  startOrGetConversation,
} from '../lib/worldlyService';
import { uploadMediaToStorage } from '../lib/storage';
import { MediaAvatar, formatRelativeTime } from './MediaAvatar';

const STORY_DURATION_MS = 8000;
const QUICK_REACTIONS = ['🔥', '❤️', '👏', '😍', '🙌'];

export function StoriesBar({
  profile,
  stories,
  onStoryCreated,
  onStoryDeleted,
}: {
  profile: UserProfile;
  stories: StoryItem[];
  onStoryCreated: (story: StoryItem) => void;
  onStoryDeleted: (storyId: string) => void;
}) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [storyProgress, setStoryProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeStory = viewerIndex !== null ? stories[viewerIndex] : null;

  useEffect(() => {
    setStoryProgress(0);
    setReplyFeedback('');
    setReplyText('');
    if (!activeStory) return;
    incrementStoryView(activeStory.id);
  }, [activeStory?.id]);

  // Smooth animated story progress bar (pauses while holding or typing reply)
  useEffect(() => {
    if (!activeStory || viewerIndex === null || isHolding || replyText.trim().length > 0) return;

    const stepMs = 80;
    const incrementPct = (stepMs / STORY_DURATION_MS) * 100;
    const interval = window.setInterval(() => {
      setStoryProgress((prev) => {
        const next = prev + incrementPct;
        if (next >= 100) {
          if (viewerIndex < stories.length - 1) {
            setViewerIndex(viewerIndex + 1);
          } else {
            setViewerIndex(null);
          }
          return 0;
        }
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(interval);
  }, [activeStory?.id, viewerIndex, stories.length, isHolding, replyText]);

  async function handlePublishStory(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Select an image or short video for your story.');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const category = file.type.startsWith('video/') ? 'video' : 'image';
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = await uploadMediaToStorage(
        file,
        `stories/${profile.uid}/${Date.now()}_${safeName}`,
        category,
        setProgress
      );
      const created = await createStory(profile, {
        mediaUrl: url,
        mediaType: category,
        caption,
      });
      onStoryCreated(created);
      setShowCreate(false);
      setFile(null);
      setCaption('');
      setProgress(0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Story upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteCurrentStory() {
    if (!activeStory) return;
    await deleteStory(activeStory.id);
    onStoryDeleted(activeStory.id);
    setViewerIndex(null);
  }

  async function handleSendStoryReply(textToSend: string) {
    if (!activeStory || activeStory.authorId === profile.uid || !textToSend.trim()) return;
    setSendingReply(true);
    try {
      const convId = await startOrGetConversation(profile.uid, activeStory.authorId);
      const snippet = activeStory.caption
        ? `Replied to your story ("${activeStory.caption.slice(0, 40)}"): ${textToSend.trim()}`
        : `Replied to your story: ${textToSend.trim()}`;
      await sendMessage({
        conversationId: convId,
        sender: profile,
        recipientId: activeStory.authorId,
        text: snippet,
        mediaType: 'text',
      });
      setReplyText('');
      setReplyFeedback('Sent to DM');
      window.setTimeout(() => setReplyFeedback(''), 2000);
    } catch {
      setReplyFeedback('Could not send reply');
    } finally {
      setSendingReply(false);
    }
  }

  function getRemainingHours(story: StoryItem): string {
    const exp = story.expiresAt?.toMillis?.() ?? Date.now() + 24 * 3600 * 1000;
    const hrs = Math.max(1, Math.ceil((exp - Date.now()) / (1000 * 60 * 60)));
    return `${hrs}h left`;
  }

  return (
    <>
      <section className="bg-gradient-to-r from-[#090d1b] via-[#0b0916] to-[#08090e] border border-blue-500/20 rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-sm font-semibold text-blue-100">Stories</h2>
          <span className="text-xs text-purple-300/80">24-hour ephemeral moments</span>
        </div>
        <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] cursor-pointer group"
          >
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-600/20 to-purple-600/20 border border-dashed border-cyan-400/60 group-hover:border-cyan-300 flex items-center justify-center transition-colors">
              <Plus className="w-6 h-6 text-cyan-300" />
            </div>
            <span className="text-xs text-blue-200 font-medium truncate max-w-[72px]">Add Story</span>
          </button>

          {stories.length === 0 ? (
            <div className="flex items-center px-3 py-2 text-xs text-slate-400">
              No active stories right now. Share a photo or video that disappears in 24 hours.
            </div>
          ) : (
            stories.map((story, idx) => (
              <button
                key={story.id}
                type="button"
                onClick={() => setViewerIndex(idx)}
                className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] cursor-pointer group"
              >
                <div className="p-[2px] rounded-full bg-gradient-to-tr from-cyan-400 via-blue-500 to-purple-500 group-hover:scale-[1.03] transition-transform">
                  <div className="p-[2px] rounded-full bg-black">
                    <MediaAvatar src={story.authorAvatar} alt={story.authorName} size="lg" />
                  </div>
                </div>
                <span className="text-xs text-slate-200 truncate max-w-[72px]">{story.authorName}</span>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Create Story Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0b0d14] border border-white/10 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Publish 24h Story</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishStory} className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-8 px-4 rounded-2xl border border-dashed border-white/15 hover:border-blue-500/60 bg-[#05060a] flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
              >
                <Upload className="w-6 h-6 text-blue-400" />
                <span className="text-sm font-medium text-white">
                  {file ? file.name : 'Choose Photo or Video'}
                </span>
                <span className="text-xs text-slate-500">
                  Images up to 10 MB · Videos up to 50 MB · Auto-expires in 24h
                </span>
              </button>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Caption (optional)</label>
                <input
                  type="text"
                  maxLength={240}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add context to your story..."
                  className="w-full min-h-[44px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              {uploading && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-400 font-mono-tabular">Uploading {progress}%</p>
                </div>
              )}

              {error && <p className="text-xs text-red-400">{error}</p>}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-sm font-medium text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !file}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {uploading ? 'Publishing...' : 'Share Story'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Instagram-Style Story Viewer */}
      {activeStory && viewerIndex !== null && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-2 sm:p-6">
          <div
            onMouseDown={() => setIsHolding(true)}
            onMouseUp={() => setIsHolding(false)}
            onMouseLeave={() => setIsHolding(false)}
            onTouchStart={() => setIsHolding(true)}
            onTouchEnd={() => setIsHolding(false)}
            className="relative w-full max-w-md h-[88vh] max-h-[800px] rounded-3xl overflow-hidden bg-[#08090e] border border-white/15 flex flex-col justify-between select-none"
          >
            {activeStory.mediaType === 'video' ? (
              <video
                src={activeStory.mediaUrl}
                autoPlay
                playsInline
                controls={false}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <img
                src={activeStory.mediaUrl}
                alt={activeStory.caption || activeStory.authorName}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-transparent to-black/90 pointer-events-none" />

            {/* Tap Zones for Prev / Next */}
            <button
              type="button"
              onClick={() => viewerIndex > 0 && setViewerIndex(viewerIndex - 1)}
              aria-label="Previous story zone"
              className="absolute inset-y-20 left-0 w-1/3 z-[5] cursor-pointer"
            />
            <button
              type="button"
              onClick={() =>
                viewerIndex < stories.length - 1 ? setViewerIndex(viewerIndex + 1) : setViewerIndex(null)
              }
              aria-label="Next story zone"
              className="absolute inset-y-20 right-0 w-1/3 z-[5] cursor-pointer"
            />

            {/* Top Header */}
            <div className="relative z-10 p-4 space-y-3">
              <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${stories.length}, minmax(0, 1fr))` }}>
                {stories.map((s, idx) => {
                  const widthPct = idx < viewerIndex ? 100 : idx === viewerIndex ? storyProgress : 0;
                  return (
                    <div key={s.id} className="h-1 rounded-full bg-white/25 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-purple-400 transition-[width] duration-75"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MediaAvatar src={activeStory.authorAvatar} alt={activeStory.authorName} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{activeStory.authorName}</p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-300">
                      <span>{formatRelativeTime(activeStory.createdAt?.toMillis?.())}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {getRemainingHours(activeStory)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeStory.authorId === profile.uid && (
                    <button
                      type="button"
                      onClick={handleDeleteCurrentStory}
                      aria-label="Delete story"
                      className="w-9 h-9 rounded-full bg-black/50 hover:bg-red-600/70 flex items-center justify-center text-white cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewerIndex(null)}
                    aria-label="Close story viewer"
                    className="w-9 h-9 rounded-full bg-black/50 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Left / Right Nav Arrows */}
            <div className="relative z-10 flex items-center justify-between px-2 pointer-events-none">
              <button
                type="button"
                disabled={viewerIndex === 0}
                onClick={() => setViewerIndex(Math.max(0, viewerIndex - 1))}
                aria-label="Previous story"
                className="pointer-events-auto w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 flex items-center justify-center text-white disabled:opacity-20 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  viewerIndex < stories.length - 1 ? setViewerIndex(viewerIndex + 1) : setViewerIndex(null)
                }
                aria-label="Next story"
                className="pointer-events-auto w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 flex items-center justify-center text-white cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Bottom Caption, Quick Emoji Reactions & DM Reply */}
            <div className="relative z-10 p-4 space-y-3">
              {activeStory.caption && (
                <p className="text-sm text-white leading-relaxed">{activeStory.caption}</p>
              )}
              <div className="flex items-center justify-between text-xs text-slate-300 font-mono-tabular">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  {activeStory.viewsCount} views
                </span>
                {replyFeedback && <span className="text-cyan-300 font-sans">{replyFeedback}</span>}
              </div>

              {activeStory.authorId !== profile.uid && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        disabled={sendingReply}
                        onClick={() => handleSendStoryReply(emoji)}
                        className="flex-1 h-9 rounded-full bg-white/10 hover:bg-white/20 text-base flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendStoryReply(replyText);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      maxLength={300}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={`Reply to ${activeStory.authorName}...`}
                      className="flex-1 min-h-[42px] px-4 rounded-full bg-black/60 border border-white/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      aria-label="Send story reply"
                      className="w-10 h-10 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
