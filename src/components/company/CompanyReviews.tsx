import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api.ts';
import type { ProjectRecord, ReviewRecord } from '../../types.ts';
import { StarRatingDisplay, StarRatingInput } from '../ui/SharedUI.tsx';

export function CompanyReviews({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [eligible, setEligible] = useState<
    Array<ProjectRecord & { vendorName: string; alreadyReviewed: boolean }>
  >([]);
  const [loading, setLoading] = useState(true);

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
      }>('/api/company/reviews');
      setReviews(res.reviews);
      setEligible(res.eligibleProjects);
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
    if (!selectedProjectId) return;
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
    }
  };

  const pendingToReview = eligible.filter((p) => !p.alreadyReviewed);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 h-fit">
        <h2 className="text-sm font-semibold text-slate-950">Review Completed Vendor Project</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Only completed projects are eligible; one review per project is enforced.
        </p>

        {pendingToReview.length === 0 ? (
          <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
            All completed projects have already been reviewed. Complete another project to submit a
            new vendor evaluation.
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
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md"
            >
              Submit Vendor Review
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
