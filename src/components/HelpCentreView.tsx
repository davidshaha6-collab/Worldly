import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  HelpCircle,
  LifeBuoy,
  MessageSquarePlus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  HelpArticle,
  HelpCategory,
  HelpQuestion,
  SCHEMA_LIMITS,
  UserProfile,
} from '../types/worldly';
import {
  deleteHelpQuestion,
  fetchHelpArticles,
  fetchMyHelpQuestions,
  fetchPublicAnsweredQuestions,
  submitHelpQuestion,
} from '../lib/worldlyService';
import { formatRelativeTime } from './MediaAvatar';

const CATEGORY_LABELS: Record<HelpCategory, string> = {
  account: 'Account & Safety',
  monetization: 'Monetization & Payouts',
  content: 'Feed, Reels & Stories',
  technical: 'App & Technical',
  general: 'General',
};

const STARTER_FAQS: Array<{
  id: string;
  category: HelpCategory;
  question: string;
  answer: string;
}> = [
  {
    id: 'starter-monetization',
    category: 'monetization',
    question: 'How do I qualify for creator monetization on WORLDLY?',
    answer:
      'Grow your audience to at least 10,000 followers and publish original Short Videos in Creator Studio. Once you reach 10,000 followers and your verified watch views meet the platform threshold, click Apply for Monetization inside Creator Studio.',
  },
  {
    id: 'starter-withdrawals',
    category: 'monetization',
    question: 'When are creator withdrawal requests reviewed?',
    answer:
      'Once your monetization status is approved and your available balance meets the minimum withdrawal amount, submit a payout request in Creator Studio. Administrators review requests and log every payout in your transaction history.',
  },
  {
    id: 'starter-safety',
    category: 'account',
    question: 'How do I report harmful content or spam?',
    answer:
      'Tap the flag icon on any post, short video, or profile to send it directly to the WORLDLY moderation queue for administrator review.',
  },
];

export function HelpCentreView({ profile }: { profile: UserProfile }) {
  const [activeTab, setActiveTab] = useState<'faqs' | 'ask' | 'mine'>('faqs');
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [publicAnswers, setPublicAnswers] = useState<HelpQuestion[]>([]);
  const [myQuestions, setMyQuestions] = useState<HelpQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | HelpCategory>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Ask form state
  const [category, setCategory] = useState<HelpCategory>('general');
  const [subject, setSubject] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadHelpData = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedArticles, loadedPublic, loadedMine] = await Promise.all([
        fetchHelpArticles(),
        fetchPublicAnsweredQuestions(),
        fetchMyHelpQuestions(profile.uid),
      ]);
      setArticles(loadedArticles);
      setPublicAnswers(loadedPublic);
      setMyQuestions(loadedMine);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load Help Centre.');
    } finally {
      setLoading(false);
    }
  }, [profile.uid]);

  useEffect(() => {
    loadHelpData();
  }, [loadHelpData]);

  const combinedFaqs = useMemo(() => {
    const adminFaqs = articles.map((a) => ({
      id: `article-${a.id}`,
      category: a.category,
      question: a.question,
      answer: a.answer,
      badge: a.isPinned ? 'Pinned Guide' : 'Official Guide',
    }));

    const communityFaqs = publicAnswers.map((q) => ({
      id: `pub-${q.id}`,
      category: q.category,
      question: q.subject,
      answer: `${q.question}\n\nAdmin Answer (${q.answeredByName || 'WORLDLY Support'}): ${q.answer || ''}`,
      badge: 'Answered Q&A',
    }));

    const base =
      adminFaqs.length > 0 || communityFaqs.length > 0
        ? [...adminFaqs, ...communityFaqs]
        : STARTER_FAQS.map((s) => ({ ...s, badge: 'Quick Guide' }));

    const q = searchText.trim().toLowerCase();
    return base.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        CATEGORY_LABELS[item.category].toLowerCase().includes(q)
      );
    });
  }, [articles, publicAnswers, searchText, categoryFilter]);

  async function handleSubmitQuestion(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const created = await submitHelpQuestion(profile, {
        category,
        subject,
        question: questionText,
      });
      setMyQuestions((prev) => [created, ...prev]);
      setSubject('');
      setQuestionText('');
      setNotice('Your question has been sent to WORLDLY Administrators. You will be notified as soon as they reply.');
      setActiveTab('mine');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not submit your question.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteMyQuestion(id: string) {
    setError('');
    try {
      await deleteHelpQuestion(id);
      setMyQuestions((prev) => prev.filter((q) => q.id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete question.');
    }
  }

  const openCount = myQuestions.filter((q) => q.status === 'open').length;

  return (
    <div className="space-y-5">
      {/* Help Centre Hero Banner */}
      <section className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl brand-gradient-bg flex items-center justify-center shrink-0 shadow-lg">
              <LifeBuoy className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                WORLDLY Help Centre
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Search official guides, browse answered community questions, or ask an administrator directly.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('ask')}
            className="min-h-[40px] px-4 rounded-xl brand-gradient-bg text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
            Ask a Question
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-black/40 border border-white/[0.08] rounded-xl">
          {(
            [
              { id: 'faqs', label: `Guides & Answers (${combinedFaqs.length})` },
              { id: 'ask', label: 'Ask Support' },
              {
                id: 'mine',
                label: openCount > 0 ? `My Questions (${myQuestions.length} · ${openCount} open)` : `My Questions (${myQuestions.length})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                activeTab === t.id
                  ? 'brand-gradient-bg text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* TAB 1: FAQs & Public Answers */}
      {activeTab === 'faqs' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search Help Centre topics (e.g. payout, views, account)..."
                className="w-full min-h-[42px] pl-10 pr-4 surface-card text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/25"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | HelpCategory)}
              className="min-h-[42px] px-3.5 surface-card text-xs text-white focus:outline-none"
            >
              <option value="all">All Topics</option>
              {(Object.keys(CATEGORY_LABELS) as HelpCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="surface-card p-8 text-center text-xs text-slate-400">
              Loading Help Centre guides...
            </div>
          ) : combinedFaqs.length === 0 ? (
            <div className="surface-card p-8 text-center space-y-3">
              <HelpCircle className="w-7 h-7 text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-white">No matching answers found</p>
              <p className="text-xs text-slate-400">
                Try another keyword or submit your question directly to an administrator.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubject(searchText.trim());
                  setActiveTab('ask');
                }}
                className="min-h-[38px] px-4 rounded-xl brand-gradient-bg text-xs font-semibold text-white cursor-pointer"
              >
                Ask an Administrator
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {combinedFaqs.map((item) => {
                const isExpanded = expandedId === item.id;
                return (
                  <div key={item.id} className="surface-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className="w-full p-4 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.02]"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                          <span className="brand-accent-text font-medium">{item.badge}</span>
                          <span>·</span>
                          <span>{CATEGORY_LABELS[item.category]}</span>
                        </div>
                        <p className="text-sm font-semibold text-white">{item.question}</p>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-white/[0.06] text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Ask a Question */}
      {activeTab === 'ask' && (
        <form onSubmit={handleSubmitQuestion} className="surface-card p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold text-white">Ask WORLDLY Support</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Your question goes directly to the Admin Help Centre queue. Answers appear in My Questions and Notifications.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Topic Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HelpCategory)}
                className="w-full min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-white/25"
              >
                {(Object.keys(CATEGORY_LABELS) as HelpCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Subject</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={SCHEMA_LIMITS.HELP_SUBJECT_MAX}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Short summary of your question..."
                className="w-full min-h-[42px] px-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/25"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Your Question</label>
            <textarea
              rows={5}
              required
              minLength={2}
              maxLength={SCHEMA_LIMITS.HELP_QUESTION_MAX}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Explain what you need help with..."
              className="w-full p-3.5 bg-[#05060a] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/25 resize-none"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 font-mono-tabular">
              {questionText.length}/{SCHEMA_LIMITS.HELP_QUESTION_MAX}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] px-5 rounded-xl brand-gradient-bg text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Sending...' : 'Submit Question'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: My Questions & Admin Replies */}
      {activeTab === 'mine' && (
        <div className="space-y-3">
          {myQuestions.length === 0 ? (
            <div className="surface-card p-8 text-center space-y-3">
              <MessageSquarePlus className="w-7 h-7 text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-white">You haven&apos;t asked any questions yet</p>
              <p className="text-xs text-slate-400">
                Submit a question anytime and an administrator will reply here.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('ask')}
                className="min-h-[38px] px-4 rounded-xl brand-gradient-bg text-xs font-semibold text-white cursor-pointer"
              >
                Ask Your First Question
              </button>
            </div>
          ) : (
            myQuestions.map((q) => (
              <article key={q.id} className="surface-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold capitalize ${
                          q.status === 'answered'
                            ? 'text-emerald-400'
                            : q.status === 'open'
                              ? 'text-amber-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {q.status === 'answered' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {q.status}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-400">{CATEGORY_LABELS[q.category]}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-500">{formatRelativeTime(q.createdAt?.toMillis?.())}</span>
                    </div>
                    <h4 className="font-display text-base font-bold text-white">{q.subject}</h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteMyQuestion(q.id)}
                    aria-label="Delete question"
                    className="w-8 h-8 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-300 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">{q.question}</p>

                {q.answer ? (
                  <div className="p-4 rounded-xl brand-gradient-soft border space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <ShieldCheck className="w-4 h-4 brand-accent-text" />
                      <span>Official Reply from {q.answeredByName || 'WORLDLY Support'}</span>
                      {q.answeredAt && (
                        <span className="text-slate-400 font-normal">
                          · {formatRelativeTime(q.answeredAt.toMillis())}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">{q.answer}</p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Waiting for an administrator reply...
                  </p>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
