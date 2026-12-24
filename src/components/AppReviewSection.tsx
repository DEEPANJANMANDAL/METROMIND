import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Send, Star } from 'lucide-react';

interface AppReview {
  id: string;
  name: string;
  role: string;
  rating: number;
  comment: string;
  dateLabel: string;
  isUser?: boolean;
}

const STORAGE_KEY = 'metromind_app_reviews_v1';

const SEED_REVIEWS: AppReview[] = [
  {
    id: 'rev-1',
    name: 'Riya Sen',
    role: 'Transit Planner',
    rating: 5,
    comment: 'Clean digital twin and instant route detours when a track closes.',
    dateLabel: 'Sample',
  },
  {
    id: 'rev-2',
    name: 'Kabir Das',
    role: 'Data Analyst',
    rating: 5,
    comment: 'Live moving charts make peak surges easy to spot at a glance.',
    dateLabel: 'Sample',
  },
  {
    id: 'rev-3',
    name: 'Elena Park',
    role: 'Systems Engineer',
    rating: 4,
    comment: 'Fast, responsive, and clear simulation controls.',
    dateLabel: 'Sample',
  },
];

export const AppReviewSection: React.FC = () => {
  const prefersReduced = useReducedMotion();
  const [reviews, setReviews] = useState<AppReview[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as AppReview[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage read error
    }
    return SEED_REVIEWS;
  });

  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
    } catch {
      // ignore quota error
    }
  }, [reviews]);

  const avgRating =
    reviews.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, reviews.length);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanComment = comment.trim();
    if (!cleanName || !cleanComment) {
      setError('Enter your name and a short review.');
      return;
    }
    setError('');
    const next: AppReview = {
      id: `rev-${Date.now()}`,
      name: cleanName.slice(0, 40),
      role: role.trim().slice(0, 32) || 'Visitor',
      rating,
      comment: cleanComment.slice(0, 220),
      dateLabel: 'Just now',
      isUser: true,
    };
    setReviews((prev) => [next, ...prev.slice(0, 8)]);
    setName('');
    setRole('');
    setComment('');
    setRating(5);
    setSubmitted(true);
    window.setTimeout(() => setSubmitted(false), 3500);
  };

  const activeStars = hoverRating || rating;

  return (
    <section
      id="reviews"
      className="relative z-10 scroll-mt-20 max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-16 lg:py-24 border-t border-violet-500/20"
    >
      <motion.div
        initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-amber-300">App Reviews</div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight">
              Share Your <span className="text-aurora-amber-rose">Experience</span>
            </h2>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center gap-0.5 text-amber-300" aria-label={`${avgRating.toFixed(1)} out of 5 stars`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`w-4 h-4 ${n <= Math.round(avgRating) ? 'fill-amber-300 text-amber-300' : 'text-violet-700'}`}
                />
              ))}
            </div>
            <span className="font-mono font-semibold text-amber-200">{avgRating.toFixed(1)}</span>
            <span className="text-xs text-violet-300/80">· {reviews.length} reviews</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Review Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {reviews.slice(0, 4).map((rev, idx) => {
              const borderTints = [
                'border-teal-400/25 hover:border-teal-300/50',
                'border-violet-400/25 hover:border-violet-300/50',
                'border-amber-400/25 hover:border-amber-300/50',
                'border-rose-400/25 hover:border-rose-300/50',
              ];
              const nameTints = [
                'text-teal-200',
                'text-violet-200',
                'text-amber-200',
                'text-rose-200',
              ];
              return (
                <motion.div
                  key={rev.id}
                  initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.06 }}
                  className={`bg-[#12102B]/90 border ${borderTints[idx % borderTints.length]} rounded-2xl p-5 flex flex-col justify-between gap-4 backdrop-blur-md transition-colors`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`w-3.5 h-3.5 ${n <= rev.rating ? 'fill-amber-300 text-amber-300' : 'text-slate-700'}`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-mono text-violet-300/70">
                        {rev.dateLabel}
                      </span>
                    </div>
                    <p className="text-sm text-violet-50/90 leading-relaxed">
                      “{rev.comment}”
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-violet-500/15">
                    <span className={`font-semibold ${nameTints[idx % nameTints.length]}`}>
                      {rev.name}
                    </span>
                    <span className="text-violet-300/75">{rev.role}</span>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Submit Review Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 bg-[#141133]/90 border border-amber-400/25 rounded-2xl p-5 sm:p-6 space-y-4 backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-amber-200">
                Leave a Review
              </h3>
              <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} stars`}
                    onClick={() => setRating(n)}
                    onMouseEnter={() => setHoverRating(n)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="p-0.5 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`w-5 h-5 ${n <= activeStars ? 'fill-amber-300 text-amber-300' : 'text-violet-700'}`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="review-name" className="sr-only">
                  Your name
                </label>
                <input
                  id="review-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  maxLength={40}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0A1D] border border-violet-500/30 text-sm text-violet-50 placeholder:text-violet-400/60 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label htmlFor="review-role" className="sr-only">
                  Role (optional)
                </label>
                <input
                  id="review-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Role (optional)"
                  maxLength={32}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0A1D] border border-violet-500/30 text-sm text-violet-50 placeholder:text-violet-400/60 focus:outline-none focus:border-teal-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="review-comment" className="sr-only">
                Short review
              </label>
              <textarea
                id="review-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                maxLength={220}
                placeholder="What did you like most?"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0B0A1D] border border-violet-500/30 text-sm text-violet-50 placeholder:text-violet-400/60 focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            {error && <p className="text-xs text-rose-300">{error}</p>}
            {submitted && (
              <p className="text-xs text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Review added. Thank you!</span>
              </p>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 hover:from-amber-300 hover:to-rose-300 text-[#090717] text-sm font-semibold transition-all"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Post Review</span>
            </button>
          </form>
        </div>
      </motion.div>
    </section>
  );
};
