import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Handshake,
  Plus,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import {
  INDUSTRIES,
  TIE_UP_TYPES,
  type CompanyRecommendation,
  type CompanyTieUpRecord,
  type PartnerVendorPreview,
} from '../../types.ts';
import { ConfirmDialog, Modal, StatusIndicator } from '../ui/SharedUI.tsx';

type TieUpTab = 'recommendations' | 'requests' | 'active';

export function CompanyTieUps({
  onToast,
  onNavigate,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onNavigate: (tab: string) => void;
}) {
  const [recommendations, setRecommendations] = useState<CompanyRecommendation[]>([]);
  const [tieUps, setTieUps] = useState<CompanyTieUpRecord[]>([]);
  const [myVerifiedVendors, setMyVerifiedVendors] = useState<PartnerVendorPreview[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<TieUpTab>('recommendations');
  const [search, setSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState('ALL');

  const [proposeTarget, setProposeTarget] = useState<CompanyRecommendation | null>(null);
  const [proposalForm, setProposalForm] = useState({
    tieUpType: TIE_UP_TYPES[0] as string,
    title: '',
    notes: '',
    sharedVendorIds: [] as number[],
  });
  const [submitting, setSubmitting] = useState(false);

  const [endTarget, setEndTarget] = useState<CompanyTieUpRecord | null>(null);
  const [adoptingKey, setAdoptingKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        recommendations: CompanyRecommendation[];
        tieUps: CompanyTieUpRecord[];
        myVerifiedVendors: PartnerVendorPreview[];
      }>('/api/company/tie-ups');
      setRecommendations(res.recommendations);
      setTieUps(res.tieUps);
      setMyVerifiedVendors(res.myVerifiedVendors);
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to load company recommendations.',
      );
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeTieUps = useMemo(
    () => tieUps.filter((t) => t.status === 'Active'),
    [tieUps],
  );
  const pendingRequests = useMemo(
    () => tieUps.filter((t) => t.status === 'Pending'),
    [tieUps],
  );
  const incomingPending = useMemo(
    () => pendingRequests.filter((t) => t.direction === 'INCOMING'),
    [pendingRequests],
  );
  const outgoingPending = useMemo(
    () => pendingRequests.filter((t) => t.direction === 'OUTGOING'),
    [pendingRequests],
  );
  const historicalTieUps = useMemo(
    () => tieUps.filter((t) => t.status === 'Declined' || t.status === 'Ended'),
    [tieUps],
  );

  const filteredRecommendations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recommendations.filter((rec) => {
      if (industryFilter !== 'ALL' && rec.company.industry !== industryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.company.companyName.toLowerCase().includes(q) ||
        rec.company.industry.toLowerCase().includes(q) ||
        rec.company.address.toLowerCase().includes(q) ||
        rec.recommendedVendors.some(
          (v) =>
            v.vendorName.toLowerCase().includes(q) ||
            v.serviceCategory.toLowerCase().includes(q),
        )
      );
    });
  }, [recommendations, search, industryFilter]);

  const sharedNetworkVendorCount = useMemo(() => {
    const ids = new Set<number>();
    for (const t of activeTieUps) {
      for (const v of t.partnerTopVendors) ids.add(v.id);
    }
    return ids.size;
  }, [activeTieUps]);

  const openProposalModal = (rec: CompanyRecommendation) => {
    setProposeTarget(rec);
    setProposalForm({
      tieUpType: TIE_UP_TYPES[0],
      title: `${rec.company.industry} & Vendor Exchange Alliance`,
      notes: `Interested in forming a reciprocal vendor sharing and co-delivery tie-up with ${rec.company.companyName}.`,
      sharedVendorIds: myVerifiedVendors.slice(0, 2).map((v) => v.id),
    });
  };

  const toggleSharedVendor = (vendorId: number) => {
    setProposalForm((prev) => ({
      ...prev,
      sharedVendorIds: prev.sharedVendorIds.includes(vendorId)
        ? prev.sharedVendorIds.filter((id) => id !== vendorId)
        : [...prev.sharedVendorIds, vendorId],
    }));
  };

  const handleSendProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposeTarget || submitting) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/company/tie-ups', {
        method: 'POST',
        body: JSON.stringify({
          targetCompanyId: proposeTarget.company.id,
          tieUpType: proposalForm.tieUpType,
          title: proposalForm.title,
          notes: proposalForm.notes,
          sharedVendorIds: proposalForm.sharedVendorIds,
        }),
      });
      onToast(
        'success',
        `Tie-up request sent to ${proposeTarget.company.companyName}.`,
      );
      setProposeTarget(null);
      setTab('requests');
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not send tie-up request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (tieUp: CompanyTieUpRecord, decision: 'ACCEPT' | 'DECLINE') => {
    try {
      await apiFetch(`/api/company/tie-ups/${tieUp.id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      onToast(
        'success',
        decision === 'ACCEPT'
          ? `Tie-up with ${tieUp.partnerCompany.companyName} is now Active.`
          : `Tie-up request from ${tieUp.partnerCompany.companyName} declined.`,
      );
      if (decision === 'ACCEPT') setTab('active');
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update tie-up request.');
    }
  };

  const handleEndTieUp = async () => {
    if (!endTarget) return;
    try {
      await apiFetch(`/api/company/tie-ups/${endTarget.id}/end`, {
        method: 'POST',
      });
      onToast(
        'success',
        endTarget.status === 'Pending'
          ? `Cancelled tie-up request to ${endTarget.partnerCompany.companyName}.`
          : `Ended tie-up with ${endTarget.partnerCompany.companyName}.`,
      );
      setEndTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to close tie-up.');
    }
  };

  const handleAdoptVendor = async (tieUpId: number, vendor: PartnerVendorPreview) => {
    const key = `${tieUpId}-${vendor.id}`;
    setAdoptingKey(key);
    try {
      await apiFetch(`/api/company/tie-ups/${tieUpId}/adopt-vendor`, {
        method: 'POST',
        body: JSON.stringify({ vendorId: vendor.id }),
      });
      onToast(
        'success',
        `${vendor.vendorName} added to your Vendor Management roster.`,
      );
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not add partner vendor.');
    } finally {
      setAdoptingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Summary */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              Partner Recommendations & Company Tie-Ups
            </h2>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl">
              Discover compatible partner companies ranked by industry synergy, verified ratings,
              and low-risk vendor coverage, then form tie-ups to share vetted vendors.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('vendors')}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Open Vendor Roster
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5 pt-4 border-t border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Recommended Partners</div>
            <div className="text-xl font-bold font-mono-num text-slate-950 mt-0.5">
              {recommendations.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Active Tie-Ups</div>
            <div className="text-xl font-bold font-mono-num text-emerald-700 mt-0.5">
              {activeTieUps.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Pending Requests</div>
            <div className="text-xl font-bold font-mono-num text-amber-700 mt-0.5">
              {pendingRequests.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Partner-Shared Vendors</div>
            <div className="text-xl font-bold font-mono-num text-blue-700 mt-0.5">
              {sharedNetworkVendorCount}
            </div>
          </div>
        </div>
      </div>

      {/* Segmented View Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('recommendations')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'recommendations'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Recommended Partners ({recommendations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'requests'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Tie-Up Requests ({pendingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'active'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Active Alliances ({activeTieUps.length})
          </button>
        </div>

        {tab === 'recommendations' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, city, or vendor..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-60"
              />
            </div>
            <select
              value={industryFilter}
              onChange={(e) => setIndustryFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="ALL">All Industries</option>
              {INDUSTRIES.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Main Tab Views */}
      {loading ? (
        <div className="space-y-4">
          <div className="h-40 bg-white border border-slate-200 rounded-lg animate-pulse" />
          <div className="h-40 bg-white border border-slate-200 rounded-lg animate-pulse" />
        </div>
      ) : tab === 'recommendations' ? (
        filteredRecommendations.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900">
              No matching partner companies found.
            </p>
            <p className="text-xs text-slate-500">
              Try clearing your search filter or check back as more companies join the platform.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {filteredRecommendations.map((rec) => (
              <div
                key={rec.company.id}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-950 truncate">
                        {rec.company.companyName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                        <span>{rec.company.industry}</span>
                        <span aria-hidden="true">·</span>
                        <span>Lead: {rec.company.ownerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {rec.company.averageRating > 0
                            ? `${rec.company.averageRating.toFixed(1)}/5 rating`
                            : 'New Partner'}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono-num text-blue-700">
                        {rec.matchScore}% Match
                      </div>
                      <div className="text-[11px] font-medium text-slate-600">
                        {rec.matchTier}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500">{rec.company.address}</p>

                  {/* Why Recommended */}
                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-800">
                      Recommendation Signals
                    </div>
                    <ul className="space-y-1 text-xs text-slate-600">
                      {rec.matchReasons.map((reason, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-emerald-700 font-semibold mt-0.5">•</span>
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Verified Partner Vendors Preview */}
                  {rec.recommendedVendors.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="text-xs font-semibold text-slate-800">
                        Verified Vendors in Partner Network
                      </div>
                      <div className="divide-y divide-slate-100">
                        {rec.recommendedVendors.slice(0, 3).map((v) => (
                          <div
                            key={v.id}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-900 truncate">
                                {v.vendorName}
                              </span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="text-slate-500">{v.serviceCategory}</span>
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-600 shrink-0">
                              Risk {v.riskScore} · {v.alreadyInMyRoster ? 'In Roster' : 'New to You'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 font-mono-num">
                    {rec.verifiedVendorCount} verified vendors · {rec.completedProjectsCount}{' '}
                    completed projects
                  </div>

                  {rec.existingTieUp ? (
                    rec.existingTieUp.status === 'Active' ? (
                      <button
                        type="button"
                        onClick={() => setTab('active')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap shrink-0"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Active Tie-Up</span>
                      </button>
                    ) : rec.existingTieUp.direction === 'INCOMING' ? (
                      <button
                        type="button"
                        onClick={() => setTab('requests')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 whitespace-nowrap shrink-0"
                      >
                        <Handshake className="w-3.5 h-3.5" />
                        <span>Review Incoming Request</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTab('requests')}
                        className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200 whitespace-nowrap shrink-0"
                      >
                        Request Sent (Pending)
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => openProposalModal(rec)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0"
                    >
                      <Handshake className="w-3.5 h-3.5" />
                      <span>Propose Tie-Up</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'requests' ? (
        <div className="space-y-6">
          {/* Incoming Requests */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-950">
                Incoming Tie-Up Proposals ({incomingPending.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Approve a proposal to activate vendor pool sharing with the requesting company.
              </p>
            </div>

            {incomingPending.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                No incoming tie-up requests awaiting your decision.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {incomingPending.map((t) => (
                  <div key={t.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono-num">{t.tieUpCode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{t.tieUpType}</span>
                          <span aria-hidden="true">·</span>
                          <StatusIndicator status={t.status} />
                        </div>
                        <h4 className="text-sm font-semibold text-slate-950">{t.title}</h4>
                        <div className="text-xs text-slate-600">
                          From <span className="font-medium text-slate-900">{t.partnerCompany.companyName}</span>{' '}
                          · {t.partnerCompany.industry} · {t.partnerCompany.ownerName}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRespond(t, 'DECLINE')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespond(t, 'ACCEPT')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept Tie-Up</span>
                        </button>
                      </div>
                    </div>

                    {t.notes && (
                      <p className="text-xs text-slate-600 leading-relaxed">{t.notes}</p>
                    )}

                    {t.sharedVendors.length > 0 && (
                      <div className="text-xs text-slate-600">
                        <span className="font-medium text-slate-800">
                          Proposed Shared Vendors:{' '}
                        </span>
                        {t.sharedVendors
                          .map((v) => `${v.vendorName} (${v.serviceCategory})`)
                          .join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Outgoing Requests */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-950">
                Sent Tie-Up Proposals ({outgoingPending.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Requests awaiting confirmation from partner companies.
              </p>
            </div>

            {outgoingPending.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className="text-xs text-slate-500">
                  You have no pending outgoing proposals right now.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('recommendations')}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md"
                >
                  Browse Recommended Partners
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {outgoingPending.map((t) => (
                  <div
                    key={t.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs text-slate-500 font-mono-num">
                        {t.tieUpCode} · {t.tieUpType}
                      </div>
                      <div className="text-sm font-semibold text-slate-950">{t.title}</div>
                      <div className="text-xs text-slate-600">
                        To {t.partnerCompany.companyName} ({t.partnerCompany.industry})
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEndTarget(t)}
                      className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 whitespace-nowrap shrink-0"
                    >
                      Cancel Request
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {historicalTieUps.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-950">
                Past / Closed Tie-Ups ({historicalTieUps.length})
              </h3>
              <div className="divide-y divide-slate-100">
                {historicalTieUps.map((t) => (
                  <div
                    key={t.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-medium text-slate-900">
                        {t.partnerCompany.companyName}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600">{t.title}</span>
                    </div>
                    <StatusIndicator status={t.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : activeTieUps.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900">No active company tie-ups yet.</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Accept an incoming request or propose a tie-up with a recommended partner company to
            unlock shared low-risk vendors.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {incomingPending.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('requests')}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md"
              >
                Review {incomingPending.length} Incoming Request
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('recommendations')}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md"
            >
              Find Recommended Partners
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {activeTieUps.map((t) => (
            <div key={t.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num">{t.tieUpCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{t.tieUpType}</span>
                    <span aria-hidden="true">·</span>
                    <StatusIndicator status={t.status} />
                  </div>
                  <h3 className="text-base font-semibold text-slate-950">
                    {t.partnerCompany.companyName} — {t.title}
                  </h3>
                  <div className="text-xs text-slate-600">
                    {t.partnerCompany.industry} · Lead: {t.partnerCompany.ownerName} ·{' '}
                    <span className="font-mono-num">{t.partnerCompany.email}</span> ·{' '}
                    <span className="font-mono-num">{t.partnerCompany.phone}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEndTarget(t)}
                  className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 whitespace-nowrap shrink-0"
                >
                  End Tie-Up
                </button>
              </div>

              {t.notes && <p className="text-xs text-slate-600">{t.notes}</p>}

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-900">
                    Recommended Vendors Shared by {t.partnerCompany.companyName}
                  </h4>
                  <span className="text-[11px] text-slate-500 font-mono-num">
                    {t.partnerTopVendors.length} verified vendor
                    {t.partnerTopVendors.length === 1 ? '' : 's'}
                  </span>
                </div>

                {t.partnerTopVendors.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    This partner does not have any Low/Medium risk vendors available to share yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                          <th className="py-2 pr-4">Vendor</th>
                          <th className="py-2 pr-4">Category</th>
                          <th className="py-2 pr-4 text-right">Rating</th>
                          <th className="py-2 pr-4 text-right">Risk Score</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {t.partnerTopVendors.map((v) => {
                          const key = `${t.id}-${v.id}`;
                          return (
                            <tr key={v.id} className="hover:bg-slate-50">
                              <td className="py-2.5 pr-4">
                                <div className="font-medium text-slate-950">{v.vendorName}</div>
                                <div className="text-[11px] font-mono-num text-slate-500">
                                  {v.vendorCode}
                                </div>
                              </td>
                              <td className="py-2.5 pr-4 text-slate-700">{v.serviceCategory}</td>
                              <td className="py-2.5 pr-4 text-right font-mono-num text-slate-800">
                                {v.performanceRating > 0
                                  ? `${v.performanceRating.toFixed(1)}/5`
                                  : 'N/A'}
                              </td>
                              <td className="py-2.5 pr-4 text-right font-mono-num">
                                <span
                                  className={
                                    v.riskLevel === 'Low Risk'
                                      ? 'text-emerald-700 font-medium'
                                      : 'text-amber-700 font-medium'
                                  }
                                >
                                  {v.riskScore} ({v.riskLevel})
                                </span>
                              </td>
                              <td className="py-2.5 text-right">
                                {v.alreadyInMyRoster ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                    <Check className="w-3.5 h-3.5" />
                                    <span>In Your Roster</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={adoptingKey === key}
                                    onClick={() => handleAdoptVendor(t.id, v)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md whitespace-nowrap"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>
                                      {adoptingKey === key ? 'Adding...' : 'Add to My Roster'}
                                    </span>
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Propose Tie-Up Modal */}
      <Modal
        open={Boolean(proposeTarget)}
        onClose={() => setProposeTarget(null)}
        title={
          proposeTarget
            ? `Propose Tie-Up with ${proposeTarget.company.companyName}`
            : 'Propose Tie-Up'
        }
      >
        {proposeTarget && (
          <form onSubmit={handleSendProposal} className="space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700">
              <div className="font-semibold text-slate-900">
                {proposeTarget.company.companyName} ({proposeTarget.matchScore}% Match)
              </div>
              <div className="text-slate-500 mt-0.5">
                {proposeTarget.company.industry} · {proposeTarget.verifiedVendorCount} verified
                vendors
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tie-Up Type
              </label>
              <select
                value={proposalForm.tieUpType}
                onChange={(e) =>
                  setProposalForm((prev) => ({ ...prev, tieUpType: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                {TIE_UP_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alliance Title
              </label>
              <input
                type="text"
                required
                value={proposalForm.title}
                onChange={(e) =>
                  setProposalForm((prev) => ({ ...prev, title: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Proposal Notes
              </label>
              <textarea
                rows={3}
                required
                value={proposalForm.notes}
                onChange={(e) =>
                  setProposalForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Outline shared service coverage, vendor expectations, or joint project goals..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            {myVerifiedVendors.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Recommend Your Verified Vendors (Optional)
                </label>
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
                  {myVerifiedVendors.map((v) => {
                    const checked = proposalForm.sharedVendorIds.includes(v.id);
                    return (
                      <label
                        key={v.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSharedVendor(v.id)}
                          />
                          <span className="font-medium text-slate-900 truncate">
                            {v.vendorName}
                          </span>
                          <span className="text-slate-500 shrink-0">· {v.serviceCategory}</span>
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-500 shrink-0">
                          Risk {v.riskScore}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProposeTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 disabled:opacity-60 rounded-md"
              >
                {submitting ? 'Sending...' : 'Send Tie-Up Request'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(endTarget)}
        onCancel={() => setEndTarget(null)}
        onConfirm={handleEndTieUp}
        danger
        title={
          endTarget?.status === 'Pending'
            ? 'Cancel Tie-Up Request'
            : 'End Active Company Tie-Up'
        }
        message={
          endTarget
            ? endTarget.status === 'Pending'
              ? `Withdraw your pending tie-up proposal to ${endTarget.partnerCompany.companyName}?`
              : `End your active tie-up with ${endTarget.partnerCompany.companyName}? Vendors already added to your roster will remain saved.`
            : ''
        }
        confirmLabel={endTarget?.status === 'Pending' ? 'Cancel Request' : 'End Tie-Up'}
      />
    </div>
  );
}
