import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api.ts';
import type { ProjectRecord, ReviewRecord } from '../../types.ts';
import { StarRatingDisplay, StarRatingInput } from '../ui/SharedUI.tsx';

interface UpcomingProject {
  id: number;
  projectCode: string;
  projectName: string;
  status: string;
  completionPercentage: number;
  vendorName: string;
}

export function CompanyReviews({
  onToast,
  onNavigate,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onNavigate?: (tab: string) => void;
}) {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [eligible, setEligible] = useState<
    Array<ProjectRecord & { vendorName: string; alreadyReviewed: boolean }>
  >([]);
  const [upcoming, setUpcoming] = useState<UpcomingProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [workQuality, setWorkQuality] = useState(5);
  const [timeliness, setTimeliness] = useState(5);
  const [communication, setCommunication] = useState(5);
  const [professionalism, setProfessionalism] = useState(5);
  const [feedback, setFeedback] = useState('');

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        reviews: ReviewRecord[];
        eligibleProjects: Array<
          ProjectRecord & { vendorName: string; alreadyReviewed: boolean }
        >;
        upcomingProjects?: UpcomingProject[];
      }>('/api/company/reviews');
      setReviews(res.reviews);
      setEligible(res.eligibleProjects);
      setUpcoming(res.upcomingProjects ?? []);
      const firstUnreviewed = res.eligibleProjects.find((p) => !p.alreadyReviewed);
      setSelectedProjectId(firstUnreviewed ? String(firstUnreviewed.id) : '');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load reviews.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || submitting) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/company/reviews', {
        method: 'POST',
        body: JSON.stringify({
          projectId: Number(selectedProjectId),
          workQuality,
          timeliness,
          communication,
          professionalism,
          feedback,
        }),
      });
      onToast('success', 'Vendor review submitted and ratings/risk scores updated.');
      setFeedback('');
      loadReviews();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingToReview = eligible.filter((p) => !p.alreadyReviewed);
  const alreadyReviewedProjects = eligible.filter((p) => p.alreadyReviewed);
  const underReviewProjects = upcoming.filter((p) => p.status === 'Under Review');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 h-fit">
        <h2 className="text-sm font-semibold text-slate-950">Review Completed Vendor Project</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Reviews unlock once a project is marked Completed (one review per project).
        </p>

        {loading ? (
          <div className="mt-5 h-44 bg-slate-50 rounded animate-pulse" />
        ) : pendingToReview.length === 0 ? (
          <div className="mt-5 space-y-3">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 space-y-2">
              <p className="font-semibold text-slate-900">
                No completed projects are awaiting your review yet.
              </p>
              <p className="text-slate-600 leading-relaxed">
                {alreadyReviewedProjects.length > 0
                  ? 'All currently completed projects have already been reviewed.'
                  : 'You do not have any completed projects yet.'}{' '}
                Approve a vendor&apos;s submitted work in{' '}
                <span className="font-medium text-slate-900">Task Tracking</span> to mark a
                project <span className="font-medium text-emerald-700">Completed</span> and unlock
                its review form.
              </p>
            </div>

            {alreadyReviewedProjects.length > 0 && (
              <div className="border border-slate-200 rounded-md p-3 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Already Reviewed
                </div>
                {alreadyReviewedProjects.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-700"
                  >
                    <span className="truncate">
                      <span className="font-mono-num text-slate-500">{p.projectCode}</span> ·{' '}
                      {p.projectName}
                    </span>
                    <span className="shrink-0 px-2 py-0.5 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                      Reviewed
                    </span>
                  </div>
                ))}
              </div>
            )}

            {upcoming.length > 0 && (
              <div className="border border-slate-200 rounded-md p-3 space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {underReviewProjects.length > 0
                    ? 'Ready for Completion Approval'
                    : 'Active Projects In Progress'}
                </div>
                <div className="space-y-2">
                  {upcoming.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">
                          <span className="font-mono-num text-slate-500">{p.projectCode}</span> ·{' '}
                          {p.projectName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {p.vendorName} · {p.completionPercentage}% complete
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 text-[11px] font-medium rounded border ${
                          p.status === 'Under Review'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(underReviewProjects.length > 0 ? 'tracking' : 'projects')
                    }
                    className="w-full py-2 px-3 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md"
                  >
                    {underReviewProjects.length > 0
                      ? 'Go to Task Tracking to Approve'
                      : 'View Assigned Projects'}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Completed Project
              </label>
              <select
                required
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                {pendingToReview.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode} — {p.projectName} ({p.vendorName})
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-b border-slate-100 py-2">
              <StarRatingInput label="Work Quality" value={workQuality} onChange={setWorkQuality} />
              <StarRatingInput label="Timeliness" value={timeliness} onChange={setTimeliness} />
              <StarRatingInput
                label="Communication"
                value={communication}
                onChange={setCommunication}
              />
              <StarRatingInput
                label="Professionalism"
                value={professionalism}
                onChange={setProfessionalism}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Written Feedback
              </label>
              <textarea
                rows={3}
                required
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Evaluate safety compliance, workmanship, and delivery reliability..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 disabled:opacity-60 rounded-md"
            >
              {submitting ? 'Submitting Review...' : 'Submit Vendor Review'}
            </button>
          </form>
        )}
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-950">Two-Way Review History</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Evaluations submitted by your company and feedback received from vendors.
        </p>

        <div className="mt-4 space-y-3">
          {loading ? (
            <div className="h-32 bg-slate-50 rounded animate-pulse" />
          ) : reviews.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">No reviews recorded yet.</p>
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="p-4 border border-slate-200 rounded-md space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-semibold text-slate-950">{r.projectName}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-600">
                      {r.reviewerRole === 'COMPANY'
                        ? `Company → ${r.vendorName}`
                        : `${r.vendorName} → Company`}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <StarRatingDisplay rating={r.overallRating} />
                    <span className="text-[11px] font-mono-num text-slate-500">
                      {r.reviewDate}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{r.feedback}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 font-mono-num">
                  <span>
                    {r.metricOneLabel}: {r.metricOneRating}/5
                  </span>
                  <span>
                    {r.metricTwoLabel}: {r.metricTwoRating}/5
                  </span>
                  <span>Communication: {r.metricThreeRating}/5</span>
                  <span>Professionalism: {r.metricFourRating}/5</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
