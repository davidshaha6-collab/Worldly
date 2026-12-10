import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';

initializeApp();
const db = getFirestore();

/**
 * Scheduled hourly cleanup of stories past their 24-hour expiration timestamp.
 */
export const cleanupExpiredStories = onSchedule('every 60 minutes', async () => {
  const now = Timestamp.now();
  const expiredSnap = await db
    .collection('stories')
    .where('status', '==', 'active')
    .where('expiresAt', '<=', now)
    .limit(200)
    .get();

  if (expiredSnap.empty) return;
  const batch = db.batch();
  expiredSnap.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
});

/**
 * Server-side anti-bot view audit trigger on newly logged videoViews.
 */
export const auditVideoView = onDocumentCreated('videoViews/{viewId}', async (event) => {
  const data = event.data?.data();
  if (!data) return;

  const configSnap = await db.doc('platformConfig/monetization').get();
  const minWatchSeconds = configSnap.exists ? Number(configSnap.data()?.minWatchSeconds ?? 3) : 3;

  if (Number(data.watchDurationSec || 0) < minWatchSeconds && data.isLegitimate === true) {
    await event.data?.ref.update({
      isLegitimate: false,
      flagReason: `Server audit: watch duration below ${minWatchSeconds}s`,
    });
  }
});

/**
 * Server-side ledger confirmation when an admin approves a withdrawal request.
 */
export const onWithdrawalDecision = onDocumentUpdated('withdrawals/{withdrawalId}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  if (before.status === 'pending' && after.status === 'approved') {
    await db.collection('notifications').add({
      recipientId: after.creatorId,
      actorId: after.reviewedBy || 'admin',
      actorName: 'WORLDLY Payouts',
      type: 'withdrawal',
      targetId: event.params.withdrawalId,
      previewText: `Payout of $${Number(after.amountUsd).toFixed(2)} approved via ${after.payoutMethod}.`,
      isRead: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  }
});
