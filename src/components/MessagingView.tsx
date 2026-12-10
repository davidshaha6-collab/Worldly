import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Image as ImageIcon,
  MessageSquarePlus,
  Mic,
  Send,
  Square,
  Video as VideoIcon,
} from 'lucide-react';
import { ConversationItem, MessageItem, SCHEMA_LIMITS, UserProfile } from '../types/worldly';
import {
  markMessagesRead,
  sendMessage,
  startOrGetConversation,
  subscribeConversations,
  subscribeMessages,
} from '../lib/worldlyService';
import { uploadMediaToStorage } from '../lib/storage';
import { MediaAvatar, formatRelativeTime } from './MediaAvatar';

export function MessagingView({
  profile,
  allUsers,
  initialTargetUserId,
}: {
  profile: UserProfile;
  allUsers: UserProfile[];
  initialTargetUserId?: string | null;
}) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [textDraft, setTextDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialTargetUserId));

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecRef = useRef(0);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    allUsers.forEach((u) => map.set(u.uid, u));
    return map;
  }, [allUsers]);

  // Subscribe to conversations
  useEffect(() => {
    const unsub = subscribeConversations(profile.uid, (items) => {
      setConversations(items);
      if (!activeConvId && items.length > 0 && !initialTargetUserId) {
        setActiveConvId(items[0].id);
      }
    });
    return unsub;
  }, [profile.uid, activeConvId, initialTargetUserId]);

  // Open direct conversation if navigated from profile/discover
  useEffect(() => {
    if (!initialTargetUserId || initialTargetUserId === profile.uid) return;
    startOrGetConversation(profile.uid, initialTargetUserId).then((cid) => {
      setActiveConvId(cid);
      setMobileShowThread(true);
    });
  }, [initialTargetUserId, profile.uid]);

  // Subscribe to messages for active conversation
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeMessages(activeConvId, (items) => {
      setMessages(items);
      markMessagesRead(activeConvId, items, profile.uid);
    });
    return unsub;
  }, [activeConvId, profile.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeConversation = conversations.find((c) => c.id === activeConvId) || null;
  const partnerId = activeConversation
    ? activeConversation.participantIds.find((id) => id !== profile.uid) || ''
    : '';
  const partner = partnerId ? userMap.get(partnerId) : undefined;

  async function handleStartChat(targetUid: string) {
    setShowNewChat(false);
    const cid = await startOrGetConversation(profile.uid, targetUid);
    setActiveConvId(cid);
    setMobileShowThread(true);
  }

  async function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConvId || !partnerId || !textDraft.trim()) return;
    const text = textDraft.trim();
    setTextDraft('');
    setError('');
    setSending(true);
    try {
      await sendMessage({
        conversationId: activeConvId,
        sender: profile,
        recipientId: partnerId,
        text,
        mediaType: 'text',
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleSendMediaFile(file: File | undefined, type: 'image' | 'video') {
    if (!file || !activeConvId || !partnerId) return;
    setError('');
    setSending(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = await uploadMediaToStorage(
        file,
        `messages/${activeConvId}/${profile.uid}/${Date.now()}_${safeName}`,
        type,
        setUploadProgress
      );
      await sendMessage({
        conversationId: activeConvId,
        sender: profile,
        recipientId: partnerId,
        mediaUrl: url,
        mediaType: type,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setSending(false);
      setUploadProgress(0);
    }
  }

  async function startVoiceRecording() {
    if (!activeConvId || !partnerId) return;
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      recordSecRef.current = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size === 0) return;
        setSending(true);
        try {
          const url = await uploadMediaToStorage(
            blob,
            `messages/${activeConvId}/${profile.uid}/voice_${Date.now()}.webm`,
            'audio',
            setUploadProgress
          );
          await sendMessage({
            conversationId: activeConvId,
            sender: profile,
            recipientId: partnerId,
            mediaUrl: url,
            mediaType: 'audio',
            audioDurationSec: Math.max(1, recordSecRef.current),
          });
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : 'Voice upload failed.');
        } finally {
          setSending(false);
          setUploadProgress(0);
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        recordSecRef.current += 1;
        setRecordSeconds(recordSecRef.current);
      }, 1000);
    } catch {
      setError('Microphone permission is required to record voice messages.');
    }
  }

  function stopVoiceRecording() {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  }

  const otherUsers = allUsers.filter((u) => u.uid !== profile.uid);

  return (
    <div className="surface-card rounded-2xl overflow-hidden grid md:grid-cols-12 h-[calc(100dvh-13rem)] min-h-[520px] max-h-[780px]">
      {/* Conversation Sidebar */}
      <aside
        className={`${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        } md:col-span-4 border-b md:border-b-0 md:border-r border-white/[0.08] flex-col min-h-0`}
      >
        <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold">Messages</h2>
          <button
            type="button"
            onClick={() => setShowNewChat((v) => !v)}
            className="min-h-[36px] px-3 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-xs font-medium text-blue-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
            New Chat
          </button>
        </div>

        {showNewChat && (
          <div className="p-3 border-b border-white/[0.08] bg-[#0c0e16] space-y-2 max-h-56 overflow-y-auto">
            <p className="text-xs text-slate-400 font-medium">Start a private conversation</p>
            {otherUsers.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">No other active users found yet.</p>
            ) : (
              otherUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => handleStartChat(u.uid)}
                  className="w-full p-2 rounded-xl hover:bg-white/5 flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <MediaAvatar src={u.avatarUrl} alt={u.displayName} size="sm" isOnline={u.isOnline} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{u.displayName}</p>
                    <p className="text-[11px] text-slate-400 truncate">@{u.username}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
          {conversations.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-sm font-medium text-white">No conversations yet</p>
              <p className="text-xs text-slate-500">Click New Chat to message someone privately.</p>
            </div>
          ) : (
            conversations.map((conv) => {
              const otherId = conv.participantIds.find((id) => id !== profile.uid) || '';
              const other = userMap.get(otherId);
              const isSelected = conv.id === activeConvId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setActiveConvId(conv.id);
                    setMobileShowThread(true);
                  }}
                  className={`w-full p-3.5 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-600/15' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <MediaAvatar
                    src={other?.avatarUrl}
                    alt={other?.displayName || 'User'}
                    size="md"
                    isOnline={other?.isOnline}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white truncate">
                        {other?.displayName || 'WORLDLY User'}
                      </p>
                      <span className="text-[11px] text-slate-500 font-mono-tabular shrink-0">
                        {formatRelativeTime(conv.lastMessageAt?.toMillis?.())}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">{conv.lastMessage}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active Chat Area */}
      <div
        className={`${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        } md:col-span-8 flex-col bg-[#05060b] min-h-0`}
      >
        {!activeConvId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <p className="font-display text-base font-semibold text-white">Private Encrypted Channels</p>
            <p className="text-sm text-slate-400 max-w-sm">
              Select a conversation or start a new chat to exchange text, photos, videos, and voice notes.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="p-4 border-b border-white/[0.08] bg-[#080a12] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Back to conversations"
                  className="md:hidden w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <MediaAvatar
                  src={partner?.avatarUrl}
                  alt={partner?.displayName || 'User'}
                  size="md"
                  isOnline={partner?.isOnline}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {partner?.displayName || 'WORLDLY User'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {partner?.isOnline ? 'Online now' : `Last active ${formatRelativeTime(partner?.lastSeen?.toMillis?.())}`}
                  </p>
                </div>
              </div>
            </div>

            {/* Messages Stream */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => {
                const mine = m.senderId === profile.uid;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[78%] rounded-2xl px-4 py-2.5 space-y-2 ${
                        mine
                          ? 'bg-gradient-to-br from-blue-600 to-purple-600 text-white'
                          : 'bg-[#10131e] border border-white/[0.08] text-slate-100'
                      }`}
                    >
                      {m.mediaType === 'image' && m.mediaUrl && (
                        <img
                          src={m.mediaUrl}
                          alt="Message attachment"
                          referrerPolicy="no-referrer"
                          className="rounded-xl max-h-64 object-cover"
                        />
                      )}
                      {m.mediaType === 'video' && m.mediaUrl && (
                        <video src={m.mediaUrl} controls className="rounded-xl max-h-64" />
                      )}
                      {m.mediaType === 'audio' && m.mediaUrl && (
                        <div className="space-y-1">
                          <audio src={m.mediaUrl} controls className="max-w-full h-9" />
                          <p className="text-[11px] opacity-80 font-mono-tabular">
                            Voice message · {m.audioDurationSec || 0}s
                          </p>
                        </div>
                      )}
                      {m.text && <p className="text-sm leading-relaxed break-words">{m.text}</p>}

                      <div className="flex items-center justify-end gap-1 text-[10px] opacity-75 font-mono-tabular">
                        <span>{formatRelativeTime(m.createdAt?.toMillis?.())}</span>
                        {mine &&
                          (m.isRead ? (
                            <CheckCheck className="w-3.5 h-3.5" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {error && <p className="px-4 py-1.5 text-xs text-red-400">{error}</p>}
            {sending && uploadProgress > 0 && (
              <p className="px-4 py-1 text-xs text-blue-400 font-mono-tabular">
                Uploading attachment {uploadProgress}%
              </p>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSendText}
              className="p-3 border-t border-white/[0.08] bg-[#08090e] flex items-center gap-2"
            >
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => handleSendMediaFile(e.target.files?.[0], 'image')}
                className="hidden"
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => handleSendMediaFile(e.target.files?.[0], 'video')}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                aria-label="Send photo"
                className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
              >
                <ImageIcon className="w-4 h-4 text-blue-400" />
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                aria-label="Send video"
                className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
              >
                <VideoIcon className="w-4 h-4 text-purple-400" />
              </button>

              {recording ? (
                <button
                  type="button"
                  onClick={stopVoiceRecording}
                  className="min-h-[40px] px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 font-mono-tabular"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop ({recordSeconds}s)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  aria-label="Record voice message"
                  className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Mic className="w-4 h-4 text-blue-300" />
                </button>
              )}

              <input
                type="text"
                maxLength={SCHEMA_LIMITS.MESSAGE_TEXT_MAX}
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 min-h-[42px] px-3.5 bg-[#040509] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={sending || !textDraft.trim()}
                aria-label="Send message"
                className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
