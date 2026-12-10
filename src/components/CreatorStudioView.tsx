import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  PlatformConfig,
  PostItem,
  ShortVideoItem,
  TransactionRecord,
  UserProfile,
  WithdrawalRequest,
} from '../types/worldly';
import {
  applyForMonetization,
  computeAvailableBalanceUsd,
  computeEstimatedEarningsUsd,
  fetchCreatorTransactions,
  fetchCreatorWithdrawals,
  getUserPrivateInfo,
  saveUserPayoutDetails,
  submitWithdrawalRequest,
} from '../lib/worldlyService';
import { formatRelativeTime } from './MediaAvatar';

export function CreatorStudioView({
  profile,
  email,
  platformConfig,
  posts,
  videos,
  onProfileUpdated,
}: {
  profile: UserProfile;
  email: string;
  platformConfig: PlatformConfig;
  posts: PostItem[];
  videos: ShortVideoItem[];
  onProfileUpdated: () => Promise<void>;
}) {
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [payoutMethod, setPayoutMethod] = useState('PayPal');
  const [payoutDestination, setPayoutDestination] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingPayout, setSavingPayout] = useState(false);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const myVideos = useMemo(
    () => videos.filter((v) => v.authorId === profile.uid),
    [videos, profile.uid]
  );
  const myPosts = useMemo(
    () => posts.filter((p) => p.authorId === profile.uid),
    [posts, profile.uid]
  );

  const totalLegitViews = profile.totalLegitimateViews || 0;
  const totalFlaggedViews = profile.totalFlaggedViews || 0;
  const totalViews = totalLegitViews + totalFlaggedViews;
  const trustScore = totalViews > 0 ? Math.round((totalLegitViews / totalViews) * 100) : 100;

  const totalEngagement = useMemo(() => {
    const vEng = myVideos.reduce((acc, v) => acc + v.likesCount + v.commentsCount + v.sharesCount, 0);
    const pEng = myPosts.reduce((acc, p) => acc + p.likesCount + p.commentsCount + p.sharesCount, 0);
    return vEng + pEng;
  }, [myVideos, myPosts]);

  const engagementRate =
    totalLegitViews > 0 ? ((totalEngagement / totalLegitViews) * 100).toFixed(1) : '0.0';

  const minFollowers = platformConfig.minFollowers ?? 10000;
  const followerCount = profile.followersCount || 0;
  const meetsFollowerReq = followerCount >= minFollowers;
  const followersRemaining = Math.max(0, minFollowers - followerCount);
  const followerProgressPct =
    minFollowers > 0 ? Math.min(100, Math.round((followerCount / minFollowers) * 100)) : 100;

  const estimatedEarnings = computeEstimatedEarningsUsd(profile, platformConfig);
  const availableBalance = computeAvailableBalanceUsd(profile, platformConfig);
  const pendingWithdrawalTotal = withdrawals
    .filter((w) => w.status === 'pending')
    .reduce((acc, w) => acc + w.amountUsd, 0);
  const withdrawableNow = Math.max(0, Number((availableBalance - pendingWithdrawalTotal).toFixed(2)));

  useEffect(() => {
    let active = true;
    setLoadingData(true);
    Promise.all([
      fetchCreatorWithdrawals(profile.uid),
      fetchCreatorTransactions(profile.uid),
      getUserPrivateInfo(profile.uid),
    ])
      .then(([wList, tList, priv]) => {
        if (!active) return;
        setWithdrawals(wList);
        setTransactions(tList);
        if (priv?.payoutMethod) setPayoutMethod(priv.payoutMethod);
        if (priv?.payoutDestination) setPayoutDestination(priv.payoutDestination);
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [profile.uid]);

  async function handleApplyMonetization() {
    setError('');
    setNotice('');
    if (!meetsFollowerReq) {
      setError(
        `You need at least ${minFollowers.toLocaleString()} followers to apply for monetization (${followersRemaining.toLocaleString()} more needed).`
      );
      return;
    }
    setApplying(true);
    try {
      await applyForMonetization(profile, platformConfig);
      await onProfileUpdated();
      setNotice('Monetization application submitted for administrator approval.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to apply for monetization.');
    } finally {
      setApplying(false);
    }
  }

  function validatePayoutInput(): string | null {
    const dest = payoutDestination.trim();
    if (!dest) {
      return payoutMethod === 'M-Pesa'
        ? 'Enter your M-Pesa registered phone number.'
        : 'Enter your payout account or wallet address.';
    }
    if (payoutMethod === 'M-Pesa') {
      const digits = dest.replace(/[\s\-()]/g, '');
      if (!/^\+?\d{9,15}$/.test(digits)) {
        return 'Enter a valid M-Pesa phone number (e.g. +254712345678 or 0712345678).';
      }
    }
    return null;
  }

  async function handleSavePayout(e: React.FormEvent) {
    e.preventDefault();
    const validationErr = validatePayoutInput();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError('');
    setNotice('');
    setSavingPayout(true);
    try {
      await saveUserPayoutDetails(profile.uid, email, payoutMethod, payoutDestination);
      setNotice(`Private ${payoutMethod} payout destination saved securely.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save payout details.');
    } finally {
      setSavingPayout(false);
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    const amt = Number(withdrawAmount);
    if (profile.monetizationStatus !== 'approved') {
      setError('Administrator approval is required before requesting withdrawals.');
      return;
    }
    if (!Number.isFinite(amt) || amt < platformConfig.minWithdrawalUsd) {
      setError(`Minimum withdrawal amount is $${platformConfig.minWithdrawalUsd.toFixed(2)}.`);
      return;
    }
    if (amt > withdrawableNow) {
      setError(`Requested amount exceeds withdrawable balance ($${withdrawableNow.toFixed(2)}).`);
      return;
    }
    const validationErr = validatePayoutInput();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setSubmitting(true);
    try {
      const created = await submitWithdrawalRequest({
        creator: profile,
        amountUsd: amt,
        payoutMethod,
        payoutDestination,
      });
      setWithdrawals((prev) => [created, ...prev]);
      setWithdrawAmount('');
      setNotice('Withdrawal request submitted. An administrator will review and process it.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Withdrawal request failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Studio Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-white/10 min-h-[175px] flex items-end">
        <img
          src="/src/assets/images/creator_studio_banner_1796911477164.jpg"
          alt="WORLDLY Creator Studio"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/30" />
        <div className="relative z-10 p-6 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-blue-300 font-medium">Creator Studio</p>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Analytics, Anti-Bot Verification & Monetization
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              Transparent revenue sharing based strictly on verified legitimate video views
            </p>
          </div>
          <div className="shrink-0 flex flex-col items-start sm:items-end gap-1.5">
            {profile.monetizationStatus === 'approved' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 bg-blue-500/15 border border-blue-500/30 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-4 h-4" /> Monetization Approved
              </span>
            ) : profile.monetizationStatus === 'pending' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-3 py-1.5 rounded-lg">
                <Clock className="w-4 h-4" /> Pending Admin Review
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleApplyMonetization}
                  disabled={applying || !meetsFollowerReq}
                  title={
                    meetsFollowerReq
                      ? 'Submit monetization application'
                      : `Requires ${minFollowers.toLocaleString()} followers`
                  }
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {applying
                    ? 'Submitting...'
                    : meetsFollowerReq
                      ? 'Apply for Monetization'
                      : `Need ${minFollowers.toLocaleString()} Followers`}
                </button>
                <span className="text-[11px] text-slate-300 font-mono-tabular">
                  {followerCount.toLocaleString()} / {minFollowers.toLocaleString()} followers
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Legitimate Views</span>
            <Eye className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold font-mono-tabular">{totalLegitViews.toLocaleString()}</p>
          <p className="text-[11px] text-slate-500 font-mono-tabular">
            {totalFlaggedViews} bot/short views filtered
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Engagement</span>
            <BarChart3 className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-2xl font-bold font-mono-tabular">{totalEngagement.toLocaleString()}</p>
          <p className="text-[11px] text-slate-500 font-mono-tabular">{engagementRate}% interaction rate</p>
        </div>

        <div className="surface-card rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Estimated Earnings</span>
            <DollarSign className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold font-mono-tabular">${estimatedEarnings.toFixed(2)}</p>
          <p className="text-[11px] text-slate-500 font-mono-tabular">
            Available: ${withdrawableNow.toFixed(2)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Traffic Trust Score</span>
            <ShieldCheck className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-2xl font-bold font-mono-tabular">{trustScore}%</p>
          <p className="text-[11px] text-slate-500">Min {platformConfig.minWatchSeconds}s watch rule</p>
        </div>
      </div>

      {/* Transparent Formula Breakdown */}
      <section className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold">Transparent Revenue-Sharing Model</h3>
          <span className="text-xs text-slate-400 font-mono-tabular">
            Withdrawn: ${(profile.totalWithdrawnUsd || 0).toFixed(2)}
          </span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#0c0e16] border border-white/[0.06]">
            <p className="text-slate-400">Follower Requirement</p>
            <p className="text-sm font-bold font-mono-tabular mt-0.5">
              {minFollowers.toLocaleString()} followers
            </p>
            <div className="mt-2 space-y-1">
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all"
                  style={{ width: `${followerProgressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400 font-mono-tabular">
                {followerCount.toLocaleString()} / {minFollowers.toLocaleString()} ({followerProgressPct}%)
              </p>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#0c0e16] border border-white/[0.06]">
            <p className="text-slate-400">Platform RPM</p>
            <p className="text-sm font-bold font-mono-tabular mt-0.5">
              ${platformConfig.rpmRateUsd.toFixed(2)} / 1k views
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0c0e16] border border-white/[0.06]">
            <p className="text-slate-400">Creator Share</p>
            <p className="text-sm font-bold font-mono-tabular mt-0.5">
              {platformConfig.creatorSharePercent}%
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0c0e16] border border-white/[0.06]">
            <p className="text-slate-400">Views Threshold</p>
            <p className="text-sm font-bold font-mono-tabular mt-0.5">
              {platformConfig.minEligibleViews.toLocaleString()} verified views
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0c0e16] border border-white/[0.06]">
            <p className="text-slate-400">Min Withdrawal</p>
            <p className="text-sm font-bold font-mono-tabular mt-0.5">
              ${platformConfig.minWithdrawalUsd.toFixed(2)}
            </p>
          </div>
        </div>
        {(profile.monetizationStatus !== 'approved' || !meetsFollowerReq) && (
          <div className="flex items-start gap-2 text-xs text-slate-400 pt-1">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {!meetsFollowerReq
                ? `Creators must reach ${minFollowers.toLocaleString()} followers (${followersRemaining.toLocaleString()} more needed) and ${platformConfig.minEligibleViews.toLocaleString()} verified views with admin approval before earning revenue.`
                : `Earnings remain $0.00 until an administrator approves your creator monetization eligibility and you meet the ${minFollowers.toLocaleString()} followers and ${platformConfig.minEligibleViews.toLocaleString()} verified views thresholds.`}
            </span>
          </div>
        )}
      </section>

      {/* Payout & Withdrawal Grid */}
      <div className="grid lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleSavePayout}
          className="surface-card rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-blue-400" />
            <h3 className="font-display text-sm font-semibold">Private Payout Destination</h3>
          </div>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-400">Payout Method</label>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
                className="w-full min-h-[42px] px-3 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white"
              >
                <option value="M-Pesa">M-Pesa (Mobile Money)</option>
                <option value="PayPal">PayPal</option>
                <option value="Wise">Wise Transfer</option>
                <option value="Bank Wire">Bank Wire (IBAN/ACH)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-400">
                {payoutMethod === 'M-Pesa'
                  ? 'M-Pesa Phone Number'
                  : payoutMethod === 'Bank Wire'
                    ? 'Bank IBAN / Account Number'
                    : 'Account Email / Handle'}
              </label>
              <input
                type={payoutMethod === 'M-Pesa' ? 'tel' : 'text'}
                maxLength={200}
                value={payoutDestination}
                onChange={(e) => setPayoutDestination(e.target.value)}
                placeholder={
                  payoutMethod === 'M-Pesa'
                    ? '+254 712 345 678'
                    : payoutMethod === 'Bank Wire'
                      ? 'IBAN / SWIFT & Account Number'
                      : 'payouts@example.com'
                }
                className="w-full min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
              {payoutMethod === 'M-Pesa' && (
                <p className="text-[11px] text-slate-400">
                  Include country code (e.g. +254...) or local Safaricom number for M-Pesa payouts.
                </p>
              )}
            </div>
          </div>
          <button
            type="submit"
            disabled={savingPayout}
            className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {savingPayout ? 'Saving...' : 'Save Payout Details'}
          </button>
        </form>

        <form
          onSubmit={handleWithdraw}
          className="surface-card rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-purple-400" />
              <h3 className="font-display text-sm font-semibold">Request Withdrawal</h3>
            </div>
            <span className="text-xs text-slate-400 font-mono-tabular">
              Withdrawable: ${withdrawableNow.toFixed(2)}
            </span>
          </div>
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[#0c0e16] border border-white/[0.06] flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400">Selected Method</span>
              <span className="font-medium text-white truncate">
                {payoutMethod}
                {payoutDestination.trim() ? ` · ${payoutDestination.trim()}` : ' (Not set)'}
              </span>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-400">Amount (USD)</label>
              <input
                type="number"
                step="0.01"
                min={platformConfig.minWithdrawalUsd}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder={`${platformConfig.minWithdrawalUsd.toFixed(2)}`}
                className="w-full min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white font-mono-tabular placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>
            <p className="text-xs text-slate-500">
              All withdrawals (M-Pesa, PayPal, Wise, Bank Wire) are verified against anti-bot view logs and approved by platform administrators.
            </p>
          </div>
          <button
            type="submit"
            disabled={submitting || profile.monetizationStatus !== 'approved'}
            className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
          >
            {submitting ? 'Submitting...' : 'Submit Withdrawal Request'}
          </button>
        </form>
      </div>

      {/* Per-Video Performance Table */}
      <section className="surface-card rounded-2xl p-5 space-y-3">
        <h3 className="font-display text-sm font-semibold">Video Performance & Anti-Bot Audit</h3>
        {myVideos.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">Upload short videos to track verified views and earnings.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Video Title</th>
                  <th className="py-2.5 px-3 font-medium text-right">Verified Views</th>
                  <th className="py-2.5 px-3 font-medium text-right">Flagged</th>
                  <th className="py-2.5 px-3 font-medium text-right">Likes</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Comments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {myVideos.map((v) => (
                  <tr key={v.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-medium text-white max-w-[240px] truncate">{v.title}</td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-blue-300">
                      {v.legitimateViewsCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-slate-400">
                      {v.flaggedViewsCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular">{v.likesCount}</td>
                    <td className="py-3 pl-3 text-right font-mono-tabular">{v.commentsCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Withdrawal Requests & Payment History */}
      <div className="grid lg:grid-cols-2 gap-5">
        <section className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold">Withdrawal Requests</h3>
          {loadingData ? (
            <p className="text-xs text-slate-500">Loading requests...</p>
          ) : withdrawals.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">No withdrawal requests submitted yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {withdrawals.map((w) => (
                <div key={w.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold font-mono-tabular text-white">
                      ${w.amountUsd.toFixed(2)} · {w.payoutMethod}
                    </p>
                    <p className="text-xs text-slate-400">
                      {formatRelativeTime(w.createdAt?.toMillis?.())}
                      {w.adminNote ? ` · ${w.adminNote}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium capitalize ${
                      w.status === 'approved'
                        ? 'text-blue-400'
                        : w.status === 'rejected'
                          ? 'text-red-400'
                          : 'text-amber-400'
                    }`}
                  >
                    {w.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-purple-400" />
            <h3 className="font-display text-sm font-semibold">Payment & Transaction History</h3>
          </div>
          {loadingData ? (
            <p className="text-xs text-slate-500">Loading transactions...</p>
          ) : transactions.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">No processed payouts recorded yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {transactions.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{t.description}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatRelativeTime(t.createdAt?.toMillis?.())}
                    </p>
                  </div>
                  <span className="text-sm font-bold font-mono-tabular text-white shrink-0">
                    ${t.amountUsd.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
