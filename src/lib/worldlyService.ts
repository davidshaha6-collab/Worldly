import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from './firebase';
import {
  AccountStatus,
  AdminRecord,
  Advertisement,
  CommentItem,
  ContentReport,
  ConversationItem,
  HelpArticle,
  HelpCategory,
  HelpQuestion,
  HelpQuestionStatus,
  MediaType,
  MessageItem,
  MonetizationStatus,
  NotificationItem,
  NotificationType,
  PlatformConfig,
  PlatformTheme,
  PostItem,
  SCHEMA_LIMITS,
  ShortVideoItem,
  StoryItem,
  TransactionRecord,
  TrendingTopic,
  UserPrivateInfo,
  UserProfile,
  WithdrawalRequest,
} from '../types/worldly';

export const DEFAULT_AVATAR_URL = '/src/assets/images/default_avatar_worldly_1796911477228.jpg';

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  rpmRateUsd: 0.5,
  creatorSharePercent: 70,
  minEligibleViews: 100,
  minFollowers: 10000,
  minWithdrawalUsd: 10,
  minWatchSeconds: 3,
};

export const DEFAULT_PLATFORM_THEME: PlatformTheme = {
  primaryColor: '#3b82f6',
  secondaryColor: '#8b5cf6',
  accentColor: '#06b6d4',
  backgroundColor: '#030407',
  surfaceColor: '#090b12',
  textColor: '#f8fafc',
  cardRadius: 'rounded',
  surfaceStyle: 'glass',
  brandTagline: 'One World. One Platform.',
  showHeroGlow: true,
};

export const THEME_PRESETS: { name: string; theme: PlatformTheme }[] = [
  { name: 'Worldly Midnight', theme: DEFAULT_PLATFORM_THEME },
  {
    name: 'Sunset Coral',
    theme: {
      primaryColor: '#f43f5e',
      secondaryColor: '#f59e0b',
      accentColor: '#ec4899',
      backgroundColor: '#080407',
      surfaceColor: '#130b11',
      textColor: '#fff7f9',
      cardRadius: 'rounded',
      surfaceStyle: 'glass',
      brandTagline: 'One World. One Platform.',
      showHeroGlow: true,
    },
  },
  {
    name: 'Emerald Pulse',
    theme: {
      primaryColor: '#10b981',
      secondaryColor: '#06b6d4',
      accentColor: '#34d399',
      backgroundColor: '#020706',
      surfaceColor: '#07120f',
      textColor: '#f0fdf9',
      cardRadius: 'rounded',
      surfaceStyle: 'gradient',
      brandTagline: 'One World. One Platform.',
      showHeroGlow: true,
    },
  },
  {
    name: 'Royal Indigo',
    theme: {
      primaryColor: '#6366f1',
      secondaryColor: '#ec4899',
      accentColor: '#38bdf8',
      backgroundColor: '#04040b',
      surfaceColor: '#0d0d1b',
      textColor: '#f8fafc',
      cardRadius: 'pill',
      surfaceStyle: 'glass',
      brandTagline: 'One World. One Platform.',
      showHeroGlow: true,
    },
  },
  {
    name: 'Obsidian Gold',
    theme: {
      primaryColor: '#eab308',
      secondaryColor: '#f97316',
      accentColor: '#fde047',
      backgroundColor: '#060503',
      surfaceColor: '#12100a',
      textColor: '#fefce8',
      cardRadius: 'sharp',
      surfaceStyle: 'solid',
      brandTagline: 'One World. One Platform.',
      showHeroGlow: true,
    },
  },
];

function normalizeHex(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function applyPlatformTheme(theme: PlatformTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const radiusMap = { sharp: '10px', rounded: '16px', pill: '24px' } as const;
  root.style.setProperty('--accent-primary', normalizeHex(theme.primaryColor, DEFAULT_PLATFORM_THEME.primaryColor));
  root.style.setProperty('--accent-secondary', normalizeHex(theme.secondaryColor, DEFAULT_PLATFORM_THEME.secondaryColor));
  root.style.setProperty('--accent-tertiary', normalizeHex(theme.accentColor, DEFAULT_PLATFORM_THEME.accentColor));
  root.style.setProperty('--bg-canvas', normalizeHex(theme.backgroundColor, DEFAULT_PLATFORM_THEME.backgroundColor));
  root.style.setProperty('--bg-surface', normalizeHex(theme.surfaceColor, DEFAULT_PLATFORM_THEME.surfaceColor));
  root.style.setProperty('--text-primary', normalizeHex(theme.textColor, DEFAULT_PLATFORM_THEME.textColor));
  root.style.setProperty('--card-radius', radiusMap[theme.cardRadius] || '16px');
  root.style.setProperty('--ambient-glow-opacity', theme.showHeroGlow ? '1' : '0');
  root.setAttribute('data-surface-style', theme.surfaceStyle || 'glass');
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

function makeUsername(displayName: string, email: string | null, uid: string): string {
  const base = (displayName || email?.split('@')[0] || 'worldly')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 22);
  const suffix = uid.slice(0, 5).toLowerCase().replace(/[^a-z0-9]/g, 'w');
  const candidate = `${base || 'user'}_${suffix}`;
  return candidate.slice(0, SCHEMA_LIMITS.USERNAME_MAX);
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]{1,39}/g) || [];
  const unique = Array.from(new Set(matches.map((tag) => tag.slice(1).toLowerCase())));
  return unique.slice(0, SCHEMA_LIMITS.HASHTAG_MAX_COUNT);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@[a-z0-9_]{2,32}/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 5);
}

export function computeEstimatedEarningsUsd(profile: UserProfile | null, config: PlatformConfig): number {
  if (!profile || profile.monetizationStatus !== 'approved') return 0;
  const minFollowers = config.minFollowers ?? DEFAULT_PLATFORM_CONFIG.minFollowers;
  if ((profile.followersCount || 0) < minFollowers) return 0;
  if (profile.totalLegitimateViews < config.minEligibleViews) return 0;
  const gross = (profile.totalLegitimateViews / 1000) * config.rpmRateUsd;
  const creatorShare = gross * (config.creatorSharePercent / 100);
  return Math.max(0, Number(creatorShare.toFixed(4)));
}

export function computeAvailableBalanceUsd(profile: UserProfile | null, config: PlatformConfig): number {
  if (!profile) return 0;
  const earned = computeEstimatedEarningsUsd(profile, config);
  const remaining = earned - (profile.totalWithdrawnUsd || 0);
  return Math.max(0, Number(remaining.toFixed(2)));
}

// ---------------------------------------------------------------------------
// AUTH, PROFILE & ADMIN CHECK
// ---------------------------------------------------------------------------

const inFlightProfiles = new Map<string, Promise<UserProfile>>();

export async function ensureUserProfile(
  user: User,
  overrides?: { displayName?: string; username?: string; country?: string }
): Promise<UserProfile> {
  const existingFlight = inFlightProfiles.get(user.uid);
  if (existingFlight) {
    return existingFlight;
  }

  const run = (async (): Promise<UserProfile> => {
    const userRef = doc(db, 'users', user.uid);
    const privateRef = doc(db, 'users', user.uid, 'private', 'info');

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        // Refresh online presence quietly
        updateDoc(userRef, {
          isOnline: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        return data;
      }

      const rawDisplay = (
        overrides?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Worldly Creator'
      ).trim();
      const displayName = (rawDisplay || 'Worldly Creator').slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX);

      const rawUsername = overrides?.username?.trim().toLowerCase().replace(/[^a-z0-9_]/g, '') || '';
      const username =
        rawUsername.length >= 2
          ? rawUsername.slice(0, SCHEMA_LIMITS.USERNAME_MAX)
          : makeUsername(displayName, user.email, user.uid);

      const privateSnap = await getDoc(privateRef).catch(() => null);

      const batch = writeBatch(db);
      const newProfilePayload = {
        uid: user.uid,
        displayName,
        username,
        bio: 'Sharing moments across WORLDLY.',
        country: (overrides?.country || 'Global').trim().slice(0, SCHEMA_LIMITS.COUNTRY_MAX) || 'Global',
        avatarUrl: (user.photoURL || DEFAULT_AVATAR_URL).slice(0, 1000),
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        totalLegitimateViews: 0,
        totalFlaggedViews: 0,
        monetizationStatus: 'none' as MonetizationStatus,
        accountStatus: 'active' as AccountStatus,
        availableBalanceUsd: 0,
        totalWithdrawnUsd: 0,
        isOnline: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(userRef, newProfilePayload);
      if (!privateSnap?.exists()) {
        batch.set(privateRef, {
          uid: user.uid,
          email: (user.email || '').slice(0, 200),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      const createdSnap = await getDoc(userRef);
      return createdSnap.data() as UserProfile;
    } catch (error) {
      const retrySnap = await getDoc(userRef).catch(() => null);
      if (retrySnap?.exists()) {
        return retrySnap.data() as UserProfile;
      }
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
  })();

  inFlightProfiles.set(user.uid, run);
  try {
    return await run;
  } finally {
    inFlightProfiles.delete(user.uid);
  }
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function updateUserPresence(uid: string, isOnline: boolean): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence update
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; username: string; bio: string; country: string; avatarUrl: string }
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const cleanUsername = updates.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (cleanUsername.length < 2) {
    throw new Error('Username must be at least 2 lowercase letters, numbers, or underscores.');
  }
  try {
    await updateDoc(userRef, {
      displayName: updates.displayName.trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      username: cleanUsername.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      bio: updates.bio.trim().slice(0, SCHEMA_LIMITS.BIO_MAX),
      country: updates.country.trim().slice(0, SCHEMA_LIMITS.COUNTRY_MAX) || 'Global',
      avatarUrl: updates.avatarUrl.trim().slice(0, 1000) || DEFAULT_AVATAR_URL,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function getUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPayoutDetails(
  uid: string,
  email: string,
  payoutMethod: string,
  payoutDestination: string
): Promise<void> {
  const ref = doc(db, 'users', uid, 'private', 'info');
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        payoutMethod: payoutMethod.trim().slice(0, 40),
        payoutDestination: payoutDestination.trim().slice(0, 200),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        email: email.slice(0, 200),
        payoutMethod: payoutMethod.trim().slice(0, 40),
        payoutDestination: payoutDestination.trim().slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/info`);
  }
}

export async function fetchActiveUsers(maxCount = 50): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), where('accountStatus', '==', 'active'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchUserById(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

// ---------------------------------------------------------------------------
// FOLLOWS
// ---------------------------------------------------------------------------

export async function fetchMyFollowingIds(uid: string): Promise<Set<string>> {
  try {
    const q = query(collection(db, 'follows'), where('followerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().followingId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'follows');
  }
}

export async function toggleFollowUser(
  actor: UserProfile,
  targetUserId: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  if (actor.uid === targetUserId) return currentlyFollowing;
  const followId = `${actor.uid}_${targetUserId}`;
  const followRef = doc(db, 'follows', followId);
  const actorRef = doc(db, 'users', actor.uid);
  const targetRef = doc(db, 'users', targetUserId);

  try {
    const batch = writeBatch(db);
    if (currentlyFollowing) {
      batch.delete(followRef);
      batch.update(actorRef, {
        followingCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      batch.update(targetRef, {
        followersCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return false;
    } else {
      batch.set(followRef, {
        followerId: actor.uid,
        followingId: targetUserId,
        createdAt: serverTimestamp(),
      });
      batch.update(actorRef, {
        followingCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(targetRef, {
        followersCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      const notifRef = doc(collection(db, 'notifications'));
      batch.set(notifRef, {
        recipientId: targetUserId,
        actorId: actor.uid,
        actorName: actor.displayName,
        actorAvatar: actor.avatarUrl || DEFAULT_AVATAR_URL,
        type: 'follow' as NotificationType,
        targetId: actor.uid,
        previewText: `${actor.displayName} started following you`,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

// ---------------------------------------------------------------------------
// NOTIFICATIONS
// ---------------------------------------------------------------------------

async function createNotification(params: {
  recipientId: string;
  actor: UserProfile;
  type: NotificationType;
  targetId?: string;
  previewText: string;
}): Promise<void> {
  if (params.recipientId === params.actor.uid) return;
  try {
    const notifRef = doc(collection(db, 'notifications'));
    await setDoc(notifRef, {
      recipientId: params.recipientId,
      actorId: params.actor.uid,
      actorName: params.actor.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      actorAvatar: (params.actor.avatarUrl || DEFAULT_AVATAR_URL).slice(0, 1000),
      type: params.type,
      ...(params.targetId ? { targetId: sanitizeId(params.targetId) } : {}),
      previewText: params.previewText.slice(0, 240),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not fail primary user action if notification fan-out fails
  }
}

async function dispatchMentionNotifications(text: string, actor: UserProfile, targetId: string): Promise<void> {
  const mentions = extractMentions(text);
  if (mentions.length === 0) return;
  try {
    const users = await fetchActiveUsers(80);
    for (const handle of mentions) {
      const target = users.find((u) => u.username.toLowerCase() === handle);
      if (target && target.uid !== actor.uid) {
        await createNotification({
          recipientId: target.uid,
          actor,
          type: 'mention',
          targetId,
          previewText: `${actor.displayName} mentioned @${handle}: "${text.slice(0, 80)}"`,
        });
      }
    }
  } catch {
    // Non-blocking
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.isRead).slice(0, 50);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((n) => batch.update(doc(db, 'notifications', n.id), { isRead: true }));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

// ---------------------------------------------------------------------------
// HOME FEED POSTS
// ---------------------------------------------------------------------------

export async function fetchPosts(maxCount = 50): Promise<PostItem[]> {
  try {
    const q = query(collection(db, 'posts'), where('status', '==', 'active'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'posts');
  }
}

export async function createPost(
  author: UserProfile,
  input: { content: string; mediaUrl?: string; mediaType: MediaType }
): Promise<PostItem> {
  const cleanContent = input.content.trim().slice(0, SCHEMA_LIMITS.POST_CONTENT_MAX);
  if (!cleanContent && input.mediaType === 'none') {
    throw new Error('Write something or attach a photo/video before publishing.');
  }
  const postRef = doc(collection(db, 'posts'));
  const hashtags = extractHashtags(cleanContent);
  try {
    const batch = writeBatch(db);
    batch.set(postRef, {
      authorId: author.uid,
      authorName: author.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      authorUsername: author.username.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      authorAvatar: (author.avatarUrl || DEFAULT_AVATAR_URL).slice(0, 1000),
      content: cleanContent,
      ...(input.mediaUrl ? { mediaUrl: input.mediaUrl.slice(0, 1200) } : {}),
      mediaType: input.mediaType,
      hashtags,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', author.uid), {
      postsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await dispatchMentionNotifications(cleanContent, author, postRef.id);
    const snap = await getDoc(postRef);
    return { id: snap.id, ...(snap.data() as Omit<PostItem, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'posts');
  }
}

export async function deletePost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function fetchMyLikedPostIds(uid: string): Promise<Set<string>> {
  try {
    const q = query(collection(db, 'postLikes'), where('userId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().targetId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'postLikes');
  }
}

export async function toggleLikePost(
  actor: UserProfile,
  post: PostItem,
  currentlyLiked: boolean
): Promise<boolean> {
  const likeId = `${post.id}_${actor.uid}`;
  const likeRef = doc(db, 'postLikes', likeId);
  const postRef = doc(db, 'posts', post.id);
  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, {
        targetId: post.id,
        userId: actor.uid,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
      await batch.commit();
      await createNotification({
        recipientId: post.authorId,
        actor,
        type: 'like',
        targetId: post.id,
        previewText: `${actor.displayName} liked your post`,
      });
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `postLikes/${likeId}`);
  }
}

export async function fetchPostComments(postId: string): Promise<CommentItem[]> {
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      where('parentId', '==', postId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }))
      .sort((a, b) => (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `posts/${postId}/comments`);
  }
}

export async function addPostComment(
  actor: UserProfile,
  post: PostItem,
  text: string
): Promise<CommentItem> {
  const cleanText = text.trim().slice(0, SCHEMA_LIMITS.COMMENT_MAX);
  if (!cleanText) throw new Error('Comment cannot be empty.');
  const commentRef = doc(collection(db, 'posts', post.id, 'comments'));
  const postRef = doc(db, 'posts', post.id);
  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      parentId: post.id,
      authorId: actor.uid,
      authorName: actor.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      authorUsername: actor.username.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      authorAvatar: (actor.avatarUrl || DEFAULT_AVATAR_URL).slice(0, 1000),
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await createNotification({
      recipientId: post.authorId,
      actor,
      type: 'comment',
      targetId: post.id,
      previewText: `${actor.displayName} commented: "${cleanText.slice(0, 70)}"`,
    });
    const snap = await getDoc(commentRef);
    return { id: snap.id, ...(snap.data() as Omit<CommentItem, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${post.id}/comments`);
  }
}

export async function sharePost(postId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

// ---------------------------------------------------------------------------
// SHORT VIDEOS & ANTI-BOT VIEW COUNTING
// ---------------------------------------------------------------------------

export async function fetchShortVideos(maxCount = 40): Promise<ShortVideoItem[]> {
  try {
    const q = query(collection(db, 'videos'), where('status', '==', 'active'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ShortVideoItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'videos');
  }
}

export async function createShortVideo(
  author: UserProfile,
  input: { title: string; caption: string; videoUrl: string; durationSec: number }
): Promise<ShortVideoItem> {
  const cleanTitle = input.title.trim().slice(0, SCHEMA_LIMITS.VIDEO_TITLE_MAX);
  const cleanCaption = input.caption.trim().slice(0, SCHEMA_LIMITS.VIDEO_CAPTION_MAX);
  if (!cleanTitle) throw new Error('Video title is required.');
  if (!input.videoUrl) throw new Error('Video file is required.');

  const videoRef = doc(collection(db, 'videos'));
  const hashtags = extractHashtags(`${cleanTitle} ${cleanCaption}`);
  try {
    await setDoc(videoRef, {
      authorId: author.uid,
      authorName: author.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      authorUsername: author.username.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      authorAvatar: (author.avatarUrl || DEFAULT_AVATAR_URL).slice(0, 1000),
      title: cleanTitle,
      caption: cleanCaption,
      videoUrl: input.videoUrl.slice(0, 1200),
      durationSec: Math.min(600, Math.max(0, Math.round(input.durationSec || 0))),
      hashtags,
      viewsCount: 0,
      legitimateViewsCount: 0,
      flaggedViewsCount: 0,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      monetizationEligible: author.monetizationStatus === 'approved',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(videoRef);
    return { id: snap.id, ...(snap.data() as Omit<ShortVideoItem, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'videos');
  }
}

export async function deleteShortVideo(videoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'videos', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `videos/${videoId}`);
  }
}

export async function fetchMyLikedVideoIds(uid: string): Promise<Set<string>> {
  try {
    const q = query(collection(db, 'videoLikes'), where('userId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().targetId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'videoLikes');
  }
}

export async function toggleLikeVideo(
  actor: UserProfile,
  video: ShortVideoItem,
  currentlyLiked: boolean
): Promise<boolean> {
  const likeId = `${video.id}_${actor.uid}`;
  const likeRef = doc(db, 'videoLikes', likeId);
  const videoRef = doc(db, 'videos', video.id);
  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(videoRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, {
        targetId: video.id,
        userId: actor.uid,
        createdAt: serverTimestamp(),
      });
      batch.update(videoRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
      await batch.commit();
      await createNotification({
        recipientId: video.authorId,
        actor,
        type: 'like',
        targetId: video.id,
        previewText: `${actor.displayName} liked your video "${video.title.slice(0, 50)}"`,
      });
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videoLikes/${likeId}`);
  }
}

export async function fetchVideoComments(videoId: string): Promise<CommentItem[]> {
  try {
    const q = query(
      collection(db, 'videos', videoId, 'comments'),
      where('parentId', '==', videoId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }))
      .sort((a, b) => (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `videos/${videoId}/comments`);
  }
}

export async function addVideoComment(
  actor: UserProfile,
  video: ShortVideoItem,
  text: string
): Promise<CommentItem> {
  const cleanText = text.trim().slice(0, SCHEMA_LIMITS.COMMENT_MAX);
  if (!cleanText) throw new Error('Comment cannot be empty.');
  const commentRef = doc(collection(db, 'videos', video.id, 'comments'));
  const videoRef = doc(db, 'videos', video.id);
  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      parentId: video.id,
      authorId: actor.uid,
      authorName: actor.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      authorUsername: actor.username.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      authorAvatar: (actor.avatarUrl || DEFAULT_AVATAR_URL).slice(0, 1000),
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(videoRef, {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await createNotification({
      recipientId: video.authorId,
      actor,
      type: 'comment',
      targetId: video.id,
      previewText: `${actor.displayName} commented on "${video.title.slice(0, 40)}"`,
    });
    const snap = await getDoc(commentRef);
    return { id: snap.id, ...(snap.data() as Omit<CommentItem, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `videos/${video.id}/comments`);
  }
}

export async function shareVideo(videoId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `videos/${videoId}`);
  }
}

/**
 * Records a deduplicated video view (1 per viewerId per videoId).
 * Calls /api/views/evaluate for anti-bot heuristics, then writes atomically to
 * videoViews/{videoId}_{viewerId}, videos/{videoId}, and users/{authorId}.
 */
export async function recordVideoView(
  viewerUid: string,
  video: ShortVideoItem,
  watchDurationSec: number,
  minWatchSeconds: number
): Promise<{ recorded: boolean; isLegitimate: boolean }> {
  const viewId = `${video.id}_${viewerUid}`;
  const viewRef = doc(db, 'videoViews', viewId);
  try {
    const existing = await getDoc(viewRef);
    if (existing.exists()) {
      return { recorded: false, isLegitimate: Boolean(existing.data()?.isLegitimate) };
    }

    let isLegitimate = watchDurationSec >= minWatchSeconds;
    let flagReason = isLegitimate ? '' : `Watch duration below ${minWatchSeconds}s threshold`;

    try {
      const evalRes = await fetch('/api/views/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewerId: viewerUid,
          videoId: video.id,
          watchDurationSec,
          minWatchSeconds,
        }),
      });
      if (evalRes.ok) {
        const evaluated = await evalRes.json();
        isLegitimate = Boolean(evaluated.isLegitimate);
        flagReason = String(evaluated.flagReason || '');
      }
    } catch {
      // Fallback to duration gate if network hiccups
    }

    const batch = writeBatch(db);
    batch.set(viewRef, {
      videoId: video.id,
      viewerId: viewerUid,
      authorId: video.authorId,
      watchDurationSec: Math.round(watchDurationSec),
      isLegitimate,
      ...(flagReason ? { flagReason: flagReason.slice(0, 120) } : {}),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'videos', video.id), {
      viewsCount: increment(1),
      ...(isLegitimate ? { legitimateViewsCount: increment(1) } : { flaggedViewsCount: increment(1) }),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', video.authorId), {
      ...(isLegitimate ? { totalLegitimateViews: increment(1) } : { totalFlaggedViews: increment(1) }),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { recorded: true, isLegitimate };
  } catch (error) {
    // View deduplication conflicts are safe to ignore quietly
    if (error instanceof Error && error.message.includes('already-exists')) {
      return { recorded: false, isLegitimate: false };
    }
    return { recorded: false, isLegitimate: false };
  }
}

// ---------------------------------------------------------------------------
// 24-HOUR STORIES
// ---------------------------------------------------------------------------

export async function fetchActiveStories(maxCount = 40): Promise<StoryItem[]> {
  try {
    const q = query(collection(db, 'stories'), where('status', '==', 'active'), limit(maxCount));
    const snap = await getDocs(q);
    const nowMs = Date.now();
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StoryItem, 'id'>) }))
      .filter((story) => {
        const expiresMs =
          story.expiresAt?.toMillis?.() ??
          (story.createdAt?.toMillis?.() ?? nowMs) + 24 * 60 * 60 * 1000;
        return expiresMs > nowMs;
      })
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stories');
  }
}

export async function createStory(
  author: UserProfile,
  input: { mediaUrl: string; mediaType: 'image' | 'video'; caption?: string }
): Promise<StoryItem> {
  if (!input.mediaUrl) throw new Error('Story photo or video is required.');
  const storyRef = doc(collection(db, 'stories'));
  const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
  try {
    await setDoc(storyRef, {
      authorId: author.uid,
      authorName: author.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      authorUsername: author.username.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      authorAvatar: (author.avatarUrl || DEFAULT_AVATAR_URL).slice(0, 1000),
      mediaUrl: input.mediaUrl.slice(0, 1200),
      mediaType: input.mediaType,
      ...(input.caption?.trim() ? { caption: input.caption.trim().slice(0, SCHEMA_LIMITS.STORY_CAPTION_MAX) } : {}),
      viewsCount: 0,
      status: 'active',
      createdAt: serverTimestamp(),
      expiresAt,
    });
    const snap = await getDoc(storyRef);
    return { id: snap.id, ...(snap.data() as Omit<StoryItem, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'stories');
  }
}

export async function incrementStoryView(storyId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'stories', storyId), {
      viewsCount: increment(1),
    });
  } catch {
    // Non-blocking
  }
}

export async function deleteStory(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
  }
}

// ---------------------------------------------------------------------------
// PRIVATE MESSAGING
// ---------------------------------------------------------------------------

export function makeConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function subscribeConversations(
  uid: string,
  onData: (items: ConversationItem[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationItem, 'id'>) }))
        .sort((a, b) => (b.lastMessageAt?.toMillis() || 0) - (a.lastMessageAt?.toMillis() || 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'conversations');
    }
  );
}

export async function startOrGetConversation(uidA: string, uidB: string): Promise<string> {
  const convId = makeConversationId(uidA, uidB);
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      const sorted = [uidA, uidB].sort();
      await setDoc(convRef, {
        participantIds: sorted,
        participantA: sorted[0],
        participantB: sorted[1],
        lastMessage: 'Conversation started',
        lastMessageType: 'text',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export function subscribeMessages(
  conversationId: string,
  onData: (items: MessageItem[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    where('conversationId', '==', conversationId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MessageItem, 'id'>) }))
        .sort((a, b) => (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `conversations/${conversationId}/messages`);
    }
  );
}

export async function sendMessage(params: {
  conversationId: string;
  sender: UserProfile;
  recipientId: string;
  text?: string;
  mediaUrl?: string;
  mediaType: 'text' | 'image' | 'video' | 'audio';
  audioDurationSec?: number;
}): Promise<void> {
  const { conversationId, sender, recipientId, text, mediaUrl, mediaType, audioDurationSec } = params;
  const msgRef = doc(collection(db, 'conversations', conversationId, 'messages'));
  const convRef = doc(db, 'conversations', conversationId);
  const cleanText = (text || '').trim().slice(0, SCHEMA_LIMITS.MESSAGE_TEXT_MAX);

  const previewSummary =
    mediaType === 'text'
      ? cleanText.slice(0, 120)
      : mediaType === 'image'
        ? 'Sent a photo'
        : mediaType === 'video'
          ? 'Sent a video'
          : `Voice message (${Math.round(audioDurationSec || 0)}s)`;

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      conversationId,
      senderId: sender.uid,
      recipientId,
      ...(cleanText ? { text: cleanText } : {}),
      ...(mediaUrl ? { mediaUrl: mediaUrl.slice(0, 1200) } : {}),
      mediaType,
      ...(typeof audioDurationSec === 'number' ? { audioDurationSec: Math.round(audioDurationSec) } : {}),
      isRead: false,
      createdAt: serverTimestamp(),
    });
    batch.update(convRef, {
      lastMessage: previewSummary.slice(0, 500),
      lastMessageType: mediaType,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await createNotification({
      recipientId,
      actor: sender,
      type: 'message',
      targetId: conversationId,
      previewText: `${sender.displayName}: ${previewSummary}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/messages`);
  }
}

export async function markMessagesRead(conversationId: string, messages: MessageItem[], myUid: string): Promise<void> {
  const unread = messages.filter((m) => !m.isRead && m.recipientId === myUid).slice(0, 40);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((m) =>
      batch.update(doc(db, 'conversations', conversationId, 'messages', m.id), { isRead: true })
    );
    await batch.commit();
  } catch {
    // Non-blocking read receipt
  }
}

// ---------------------------------------------------------------------------
// CREATOR STUDIO, MONETIZATION & WITHDRAWALS
// ---------------------------------------------------------------------------

export async function fetchPlatformConfig(): Promise<PlatformConfig> {
  try {
    const snap = await getDoc(doc(db, 'platformConfig', 'monetization'));
    if (!snap.exists()) return DEFAULT_PLATFORM_CONFIG;
    return { ...DEFAULT_PLATFORM_CONFIG, ...(snap.data() as Partial<PlatformConfig>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'platformConfig/monetization');
  }
}

export async function fetchPlatformTheme(): Promise<PlatformTheme> {
  try {
    const snap = await getDoc(doc(db, 'platformConfig', 'theme'));
    if (!snap.exists()) return DEFAULT_PLATFORM_THEME;
    return { ...DEFAULT_PLATFORM_THEME, ...(snap.data() as Partial<PlatformTheme>) };
  } catch {
    return DEFAULT_PLATFORM_THEME;
  }
}

export function subscribePlatformTheme(onData: (theme: PlatformTheme) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'platformConfig', 'theme'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_PLATFORM_THEME);
        return;
      }
      onData({ ...DEFAULT_PLATFORM_THEME, ...(snap.data() as Partial<PlatformTheme>) });
    },
    () => {
      onData(DEFAULT_PLATFORM_THEME);
    }
  );
}

export async function applyForMonetization(
  profile: UserProfile,
  config: PlatformConfig = DEFAULT_PLATFORM_CONFIG
): Promise<void> {
  const minFollowers = config.minFollowers ?? DEFAULT_PLATFORM_CONFIG.minFollowers;
  if ((profile.followersCount || 0) < minFollowers) {
    throw new Error(
      `You need at least ${minFollowers.toLocaleString()} followers to apply for monetization (current: ${(profile.followersCount || 0).toLocaleString()}).`
    );
  }
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      monetizationStatus: 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
  }
}

export async function fetchCreatorWithdrawals(creatorId: string): Promise<WithdrawalRequest[]> {
  try {
    const q = query(collection(db, 'withdrawals'), where('creatorId', '==', creatorId), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'withdrawals');
  }
}

export async function fetchCreatorTransactions(creatorId: string): Promise<TransactionRecord[]> {
  try {
    const q = query(collection(db, 'transactions'), where('creatorId', '==', creatorId), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'transactions');
  }
}

export async function submitWithdrawalRequest(params: {
  creator: UserProfile;
  amountUsd: number;
  payoutMethod: string;
  payoutDestination: string;
}): Promise<WithdrawalRequest> {
  const { creator, amountUsd, payoutMethod, payoutDestination } = params;
  if (creator.monetizationStatus !== 'approved') {
    throw new Error('Monetization must be approved by an administrator before requesting withdrawals.');
  }
  if (!payoutMethod.trim() || !payoutDestination.trim()) {
    throw new Error('Please enter a payout method and destination.');
  }
  const reqRef = doc(collection(db, 'withdrawals'));
  try {
    await setDoc(reqRef, {
      creatorId: creator.uid,
      creatorName: creator.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      creatorUsername: creator.username.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      amountUsd: Number(amountUsd.toFixed(2)),
      payoutMethod: payoutMethod.trim().slice(0, 40),
      payoutDestination: payoutDestination.trim().slice(0, 200),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(reqRef);
    return { id: snap.id, ...(snap.data() as Omit<WithdrawalRequest, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'withdrawals');
  }
}

// ---------------------------------------------------------------------------
// DISCOVER, TRENDING & ADS
// ---------------------------------------------------------------------------

export async function fetchTrendingTopics(): Promise<TrendingTopic[]> {
  try {
    const q = query(collection(db, 'trending'), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TrendingTopic, 'id'>) }))
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.boostScore - a.boostScore);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'trending');
  }
}

export async function fetchActiveAds(): Promise<Advertisement[]> {
  try {
    const q = query(collection(db, 'ads'), where('status', '==', 'active'), limit(15));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Advertisement, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ads');
  }
}

export async function recordAdImpression(adId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'ads', adId), {
      impressions: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking ad telemetry
  }
}

export async function submitReport(params: {
  reporterId: string;
  targetType: 'post' | 'video' | 'user';
  targetId: string;
  targetAuthorId?: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const reportRef = doc(collection(db, 'reports'));
  try {
    await setDoc(reportRef, {
      reporterId: params.reporterId,
      targetType: params.targetType,
      targetId: params.targetId,
      ...(params.targetAuthorId ? { targetAuthorId: params.targetAuthorId } : {}),
      reason: params.reason.trim().slice(0, SCHEMA_LIMITS.REPORT_REASON_MAX),
      ...(params.details?.trim() ? { details: params.details.trim().slice(0, SCHEMA_LIMITS.REPORT_DETAILS_MAX) } : {}),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'reports');
  }
}

// ---------------------------------------------------------------------------
// ADMIN DASHBOARD OPERATIONS
// ---------------------------------------------------------------------------

export async function adminFetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(150)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminFetchAllPosts(): Promise<PostItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'posts'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'posts');
  }
}

export async function adminFetchAllVideos(): Promise<ShortVideoItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'videos'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ShortVideoItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'videos');
  }
}

export async function adminFetchAllStories(): Promise<StoryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'stories'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StoryItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stories');
  }
}

export async function adminFetchAdmins(): Promise<AdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.data() as AdminRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function adminGrantAdminRole(adminUid: string, targetUser: UserProfile): Promise<void> {
  try {
    const privateInfo = await getUserPrivateInfo(targetUser.uid).catch(() => null);
    const email = (privateInfo?.email || `${targetUser.username}@worldly.user`).slice(0, 200);
    await setDoc(doc(db, 'admins', targetUser.uid), {
      uid: targetUser.uid,
      email,
      grantedBy: adminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${targetUser.uid}`);
  }
}

export async function adminRevokeAdminRole(targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${targetUid}`);
  }
}

export async function adminFetchReports(): Promise<ContentReport[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reports'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ContentReport, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function adminFetchWithdrawals(): Promise<WithdrawalRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, 'withdrawals'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'withdrawals');
  }
}

export async function adminFetchTransactions(): Promise<TransactionRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'transactions'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'transactions');
  }
}

export async function adminFetchAllAds(): Promise<Advertisement[]> {
  try {
    const snap = await getDocs(query(collection(db, 'ads'), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Advertisement, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ads');
  }
}

export async function adminSetAccountStatus(uid: string, accountStatus: AccountStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      accountStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminSetMonetizationStatus(
  admin: UserProfile,
  targetUser: UserProfile,
  monetizationStatus: MonetizationStatus,
  minFollowers: number = DEFAULT_PLATFORM_CONFIG.minFollowers
): Promise<void> {
  if (monetizationStatus === 'approved' && (targetUser.followersCount || 0) < minFollowers) {
    throw new Error(
      `@${targetUser.username} has ${(targetUser.followersCount || 0).toLocaleString()} followers. At least ${minFollowers.toLocaleString()} followers are required for monetization.`
    );
  }
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      monetizationStatus,
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      recipientId: targetUser.uid,
      actor: admin,
      type: 'monetization',
      targetId: targetUser.uid,
      previewText:
        monetizationStatus === 'approved'
          ? 'Your creator monetization application was approved.'
          : monetizationStatus === 'rejected'
            ? 'Your creator monetization status was updated to rejected.'
            : `Creator monetization status set to ${monetizationStatus}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function adminReviewWithdrawal(params: {
  admin: UserProfile;
  withdrawal: WithdrawalRequest;
  decision: 'approved' | 'rejected';
  adminNote: string;
}): Promise<void> {
  const { admin, withdrawal, decision, adminNote } = params;
  const wRef = doc(db, 'withdrawals', withdrawal.id);
  const txRef = doc(collection(db, 'transactions'));
  const creatorRef = doc(db, 'users', withdrawal.creatorId);
  try {
    const batch = writeBatch(db);
    batch.update(wRef, {
      status: decision,
      adminNote: adminNote.trim().slice(0, 300),
      reviewedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(txRef, {
      creatorId: withdrawal.creatorId,
      creatorName: withdrawal.creatorName,
      type: 'withdrawal_payout',
      amountUsd: withdrawal.amountUsd,
      status: decision === 'approved' ? 'completed' : 'rejected',
      referenceId: withdrawal.id,
      description:
        decision === 'approved'
          ? `Approved ${withdrawal.payoutMethod} payout ($${withdrawal.amountUsd.toFixed(2)})`
          : `Rejected withdrawal request: ${adminNote.trim().slice(0, 120) || 'Policy review'}`,
      createdBy: admin.uid,
      createdAt: serverTimestamp(),
    });
    if (decision === 'approved') {
      batch.update(creatorRef, {
        totalWithdrawnUsd: increment(withdrawal.amountUsd),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await createNotification({
      recipientId: withdrawal.creatorId,
      actor: admin,
      type: 'withdrawal',
      targetId: withdrawal.id,
      previewText: `Your $${withdrawal.amountUsd.toFixed(2)} withdrawal was ${decision}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawals/${withdrawal.id}`);
  }
}

export async function adminSavePlatformConfig(adminUid: string, config: PlatformConfig): Promise<void> {
  try {
    await setDoc(doc(db, 'platformConfig', 'monetization'), {
      rpmRateUsd: Number(config.rpmRateUsd),
      creatorSharePercent: Number(config.creatorSharePercent),
      minEligibleViews: Math.round(Number(config.minEligibleViews)),
      minFollowers: Math.max(0, Math.round(Number(config.minFollowers ?? DEFAULT_PLATFORM_CONFIG.minFollowers))),
      minWithdrawalUsd: Number(config.minWithdrawalUsd),
      minWatchSeconds: Number(config.minWatchSeconds),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformConfig/monetization');
  }
}

export async function adminSavePlatformTheme(adminUid: string, theme: PlatformTheme): Promise<void> {
  try {
    const cleanTagline = (theme.brandTagline || DEFAULT_PLATFORM_THEME.brandTagline).trim().slice(0, 80) || DEFAULT_PLATFORM_THEME.brandTagline;
    await setDoc(doc(db, 'platformConfig', 'theme'), {
      primaryColor: normalizeHex(theme.primaryColor, DEFAULT_PLATFORM_THEME.primaryColor),
      secondaryColor: normalizeHex(theme.secondaryColor, DEFAULT_PLATFORM_THEME.secondaryColor),
      accentColor: normalizeHex(theme.accentColor, DEFAULT_PLATFORM_THEME.accentColor),
      backgroundColor: normalizeHex(theme.backgroundColor, DEFAULT_PLATFORM_THEME.backgroundColor),
      surfaceColor: normalizeHex(theme.surfaceColor, DEFAULT_PLATFORM_THEME.surfaceColor),
      textColor: normalizeHex(theme.textColor, DEFAULT_PLATFORM_THEME.textColor),
      cardRadius: theme.cardRadius,
      surfaceStyle: theme.surfaceStyle,
      brandTagline: cleanTagline,
      showHeroGlow: Boolean(theme.showHeroGlow),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformConfig/theme');
  }
}

export async function adminResolveReport(
  adminUid: string,
  report: ContentReport,
  status: 'resolved' | 'dismissed',
  resolutionNote: string,
  deleteTarget: boolean
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'reports', report.id), {
      status,
      reviewedBy: adminUid,
      resolutionNote: resolutionNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    if (deleteTarget) {
      if (report.targetType === 'post') {
        batch.delete(doc(db, 'posts', report.targetId));
      } else if (report.targetType === 'video') {
        batch.delete(doc(db, 'videos', report.targetId));
      } else if (report.targetType === 'user') {
        batch.update(doc(db, 'users', report.targetId), {
          accountStatus: 'suspended',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reports/${report.id}`);
  }
}

export async function adminSaveTrendingTopic(
  adminUid: string,
  input: { tag: string; title: string; category: string; boostScore: number; isPinned: boolean }
): Promise<void> {
  const ref = doc(collection(db, 'trending'));
  try {
    await setDoc(ref, {
      tag: input.tag.replace(/^#/, '').trim().toLowerCase().slice(0, 64),
      title: input.title.trim().slice(0, 120),
      category: input.category.trim().slice(0, 64),
      boostScore: Math.max(0, Math.min(10000, Number(input.boostScore) || 0)),
      isPinned: Boolean(input.isPinned),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'trending');
  }
}

export async function adminDeleteTrendingTopic(topicId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'trending', topicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `trending/${topicId}`);
  }
}

export async function adminCreateAd(
  adminUid: string,
  input: {
    title: string;
    body: string;
    sponsorName: string;
    ctaLabel: string;
    targetUrl: string;
    mediaUrl?: string;
    placement: 'feed' | 'discover';
  }
): Promise<void> {
  const ref = doc(collection(db, 'ads'));
  try {
    await setDoc(ref, {
      title: input.title.trim().slice(0, 120),
      body: input.body.trim().slice(0, 400),
      sponsorName: input.sponsorName.trim().slice(0, 80),
      ctaLabel: input.ctaLabel.trim().slice(0, 40),
      targetUrl: input.targetUrl.trim().slice(0, 500),
      ...(input.mediaUrl?.trim() ? { mediaUrl: input.mediaUrl.trim().slice(0, 1200) } : {}),
      placement: input.placement,
      status: 'active',
      impressions: 0,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'ads');
  }
}

export async function adminToggleAdStatus(ad: Advertisement): Promise<void> {
  try {
    await updateDoc(doc(db, 'ads', ad.id), {
      status: ad.status === 'active' ? 'paused' : 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ads/${ad.id}`);
  }
}

export async function adminDeleteAd(adId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ads', adId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `ads/${adId}`);
  }
}

// ---------------------------------------------------------------------------
// HELP CENTRE Q&A & ARTICLES
// ---------------------------------------------------------------------------

export async function fetchHelpArticles(): Promise<HelpArticle[]> {
  try {
    const snap = await getDocs(query(collection(db, 'helpArticles'), limit(60)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HelpArticle, 'id'>) }))
      .sort(
        (a, b) =>
          Number(b.isPinned) - Number(a.isPinned) ||
          (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'helpArticles');
  }
}

export async function fetchMyHelpQuestions(uid: string): Promise<HelpQuestion[]> {
  try {
    const q = query(collection(db, 'helpQuestions'), where('askerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HelpQuestion, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'helpQuestions');
  }
}

export async function fetchPublicAnsweredQuestions(): Promise<HelpQuestion[]> {
  try {
    const q = query(
      collection(db, 'helpQuestions'),
      where('isPublic', '==', true),
      where('status', '==', 'answered'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HelpQuestion, 'id'>) }))
      .sort((a, b) => (b.answeredAt?.toMillis() || 0) - (a.answeredAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'helpQuestions');
  }
}

export async function submitHelpQuestion(
  asker: UserProfile,
  input: {
    category: HelpCategory;
    subject: string;
    question: string;
  }
): Promise<HelpQuestion> {
  const cleanSubject = input.subject.trim().slice(0, SCHEMA_LIMITS.HELP_SUBJECT_MAX);
  const cleanQuestion = input.question.trim().slice(0, SCHEMA_LIMITS.HELP_QUESTION_MAX);
  if (cleanSubject.length < 2 || cleanQuestion.length < 2) {
    throw new Error('Please enter both a clear subject and question.');
  }
  const ref = doc(collection(db, 'helpQuestions'));
  try {
    await setDoc(ref, {
      askerId: asker.uid,
      askerName: asker.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      askerUsername: asker.username.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      askerAvatar: (asker.avatarUrl || DEFAULT_AVATAR_URL).slice(0, 1000),
      category: input.category,
      subject: cleanSubject,
      question: cleanQuestion,
      isPublic: false,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(ref);
    return { id: snap.id, ...(snap.data() as Omit<HelpQuestion, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'helpQuestions');
  }
}

export async function deleteHelpQuestion(questionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'helpQuestions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `helpQuestions/${questionId}`);
  }
}

export async function adminFetchAllHelpQuestions(): Promise<HelpQuestion[]> {
  try {
    const snap = await getDocs(query(collection(db, 'helpQuestions'), limit(150)));
    const priority = { open: 0, answered: 1, closed: 2 } as const;
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HelpQuestion, 'id'>) }))
      .sort(
        (a, b) =>
          priority[a.status] - priority[b.status] ||
          (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'helpQuestions');
  }
}

export async function adminAnswerHelpQuestion(params: {
  admin: UserProfile;
  question: HelpQuestion;
  answer: string;
  isPublic: boolean;
  status: HelpQuestionStatus;
}): Promise<void> {
  const { admin, question, answer, isPublic, status } = params;
  const cleanAnswer = answer.trim().slice(0, SCHEMA_LIMITS.HELP_ANSWER_MAX);
  if (status === 'answered' && cleanAnswer.length < 2) {
    throw new Error('Please write an answer before marking this question answered.');
  }
  try {
    await updateDoc(doc(db, 'helpQuestions', question.id), {
      ...(cleanAnswer ? { answer: cleanAnswer } : {}),
      answeredBy: admin.uid,
      answeredByName: admin.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      answeredAt: serverTimestamp(),
      isPublic: status === 'answered' ? Boolean(isPublic) : false,
      status,
      updatedAt: serverTimestamp(),
    });

    if (cleanAnswer) {
      await createNotification({
        recipientId: question.askerId,
        actor: admin,
        type: 'support',
        targetId: question.id,
        previewText: `Help Centre reply on "${question.subject.slice(0, 60)}": ${cleanAnswer.slice(0, 90)}`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `helpQuestions/${question.id}`);
  }
}

export async function adminSaveHelpArticle(
  adminUid: string,
  input: {
    category: HelpCategory;
    question: string;
    answer: string;
    isPinned: boolean;
  }
): Promise<HelpArticle> {
  const cleanQ = input.question.trim().slice(0, SCHEMA_LIMITS.HELP_ARTICLE_Q_MAX);
  const cleanA = input.answer.trim().slice(0, SCHEMA_LIMITS.HELP_ARTICLE_A_MAX);
  if (cleanQ.length < 2 || cleanA.length < 2) {
    throw new Error('Please provide both an FAQ question and answer.');
  }
  const ref = doc(collection(db, 'helpArticles'));
  try {
    await setDoc(ref, {
      category: input.category,
      question: cleanQ,
      answer: cleanA,
      isPinned: Boolean(input.isPinned),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(ref);
    return { id: snap.id, ...(snap.data() as Omit<HelpArticle, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'helpArticles');
  }
}

export async function adminDeleteHelpArticle(articleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'helpArticles', articleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `helpArticles/${articleId}`);
  }
}
