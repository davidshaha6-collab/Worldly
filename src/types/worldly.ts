import { Timestamp } from 'firebase/firestore';

// Synchronized validation bounds from firebase-blueprint.json
export const SCHEMA_LIMITS = {
  DISPLAY_NAME_MAX: 80,
  USERNAME_MAX: 32,
  USERNAME_PATTERN: /^[a-z0-9_]+$/,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  BIO_MAX: 300,
  COUNTRY_MAX: 64,
  POST_CONTENT_MAX: 2000,
  COMMENT_MAX: 600,
  VIDEO_TITLE_MAX: 140,
  VIDEO_CAPTION_MAX: 600,
  STORY_CAPTION_MAX: 240,
  MESSAGE_TEXT_MAX: 2000,
  HASHTAG_MAX_COUNT: 10,
  HASHTAG_MAX_LEN: 40,
  REPORT_REASON_MAX: 100,
  REPORT_DETAILS_MAX: 500,
  HELP_SUBJECT_MAX: 140,
  HELP_QUESTION_MAX: 1500,
  HELP_ANSWER_MAX: 2000,
  HELP_ARTICLE_Q_MAX: 200,
  HELP_ARTICLE_A_MAX: 2500,
} as const;

export type MonetizationStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type AccountStatus = 'active' | 'suspended' | 'banned';
export type MediaType = 'none' | 'image' | 'video';

export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  bio?: string;
  country?: string;
  avatarUrl?: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  totalLegitimateViews: number;
  totalFlaggedViews: number;
  monetizationStatus: MonetizationStatus;
  accountStatus: AccountStatus;
  availableBalanceUsd: number;
  totalWithdrawnUsd: number;
  isOnline: boolean;
  lastSeen?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  payoutMethod?: string;
  payoutDestination?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdminRecord {
  uid: string;
  email: string;
  grantedBy?: string;
  createdAt?: Timestamp | null;
}

export interface PostItem {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar?: string;
  content: string;
  mediaUrl?: string;
  mediaType: MediaType;
  hashtags: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  status: 'active' | 'removed';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CommentItem {
  id: string;
  parentId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar?: string;
  text: string;
  createdAt?: Timestamp | null;
}

export interface ShortVideoItem {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar?: string;
  title: string;
  caption?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  durationSec: number;
  hashtags: string[];
  viewsCount: number;
  legitimateViewsCount: number;
  flaggedViewsCount: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  monetizationEligible: boolean;
  status: 'active' | 'removed';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar?: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption?: string;
  viewsCount: number;
  status: 'active' | 'expired';
  createdAt?: Timestamp | null;
  expiresAt?: Timestamp | null;
}

export interface ConversationItem {
  id: string;
  participantIds: string[];
  participantA: string;
  participantB: string;
  lastMessage: string;
  lastMessageType: 'text' | 'image' | 'video' | 'audio';
  lastMessageAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  text?: string;
  mediaUrl?: string;
  mediaType: 'text' | 'image' | 'video' | 'audio';
  audioDurationSec?: number;
  isRead: boolean;
  createdAt?: Timestamp | null;
}

export type NotificationType = 'like' | 'comment' | 'follow' | 'message' | 'mention' | 'monetization' | 'withdrawal' | 'support';

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorAvatar?: string;
  type: NotificationType;
  targetId?: string;
  previewText: string;
  isRead: boolean;
  createdAt?: Timestamp | null;
}

export interface PlatformConfig {
  rpmRateUsd: number;
  creatorSharePercent: number;
  minEligibleViews: number;
  minFollowers: number;
  minWithdrawalUsd: number;
  minWatchSeconds: number;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export type ThemeCardRadius = 'sharp' | 'rounded' | 'pill';
export type ThemeSurfaceStyle = 'glass' | 'solid' | 'gradient';

export interface PlatformTheme {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  cardRadius: ThemeCardRadius;
  surfaceStyle: ThemeSurfaceStyle;
  brandTagline: string;
  showHeroGlow: boolean;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export interface WithdrawalRequest {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorUsername: string;
  amountUsd: number;
  payoutMethod: string;
  payoutDestination: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  reviewedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TransactionRecord {
  id: string;
  creatorId: string;
  creatorName: string;
  type: 'withdrawal_payout' | 'monetization_adjustment';
  amountUsd: number;
  status: 'completed' | 'rejected';
  referenceId?: string;
  description: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface ContentReport {
  id: string;
  reporterId: string;
  targetType: 'post' | 'video' | 'user';
  targetId: string;
  targetAuthorId?: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  reviewedBy?: string;
  resolutionNote?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TrendingTopic {
  id: string;
  tag: string;
  title: string;
  category: string;
  boostScore: number;
  isPinned: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Advertisement {
  id: string;
  title: string;
  body: string;
  sponsorName: string;
  ctaLabel: string;
  targetUrl: string;
  mediaUrl?: string;
  placement: 'feed' | 'discover';
  status: 'active' | 'paused';
  impressions: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type HelpCategory = 'account' | 'monetization' | 'content' | 'technical' | 'general';
export type HelpQuestionStatus = 'open' | 'answered' | 'closed';

export interface HelpQuestion {
  id: string;
  askerId: string;
  askerName: string;
  askerUsername: string;
  askerAvatar?: string;
  category: HelpCategory;
  subject: string;
  question: string;
  answer?: string;
  answeredBy?: string;
  answeredByName?: string;
  answeredAt?: Timestamp | null;
  isPublic: boolean;
  status: HelpQuestionStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface HelpArticle {
  id: string;
  category: HelpCategory;
  question: string;
  answer: string;
  isPinned: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AppSection =
  | 'feed'
  | 'videos'
  | 'discover'
  | 'messages'
  | 'studio'
  | 'notifications'
  | 'profile'
  | 'help'
  | 'admin';
