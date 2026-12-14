import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  CreditCard,
  FileSignature,
  Handshake,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { SafeImage } from './ui/SharedUI.tsx';
import heroNetworkImg from '../assets/images/hero_vendor_network_1797250316890.jpg';

export type PortalEntryMode =
  | 'company-login'
  | 'company-register'
  | 'vendor-login'
  | 'vendor-register';

export function LandingPage({
  onOpenAuth,
}: {
  onOpenAuth: (mode: PortalEntryMode) => void;
}) {
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    organization: '',
    message: '',
  });
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactResponse, setContactResponse] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSubmitting(true);
    setContactResponse(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify(contactForm),
      });
      setContactResponse({ type: 'success', text: res.message });
      setContactForm({ name: '', email: '', organization: '', message: '' });
    } catch (err) {
      setContactResponse({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not send message.',
      });
    } finally {
      setContactSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation Bar: 3 clean zones */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#home"
            className="font-display text-xl font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
          >
            VendorPulse
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#capabilities"
              className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#tie-ups"
              className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              Partner Tie-Ups
            </a>
            <a
              href="#contact"
              className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('company-login')}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              Launch Portal
            </button>
          </div>
        </div>
      </header>

      {/* Luminous Split Hero */}
      <section id="home" className="bg-hero-atmosphere border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700">
                <span>Vendor Risk Governance</span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-emerald-700">7-Day Contract Radar</span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-slate-600">Company Tie-Ups</span>
              </div>

              <h1
                className="mt-4 font-display font-bold text-slate-950 leading-[1.06] text-balance max-w-2xl"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
              >
                Smarter vendor tracking, contract radar, and company tie-ups.
              </h1>

              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                Publish scoped work, compare vendor bids, verify milestone proof, catch 7-day
                contract expirations, score supplier risk transparently, and team up with partner
                firms to adopt vetted vendors.
              </p>
            </div>

            {/* Dual-Portal Entry Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-950">
                    <span className="p-2 rounded-lg bg-blue-50 text-blue-600">
                      <Building2 className="w-4 h-4" />
                    </span>
                    <span>Company Portal</span>
                  </div>
                  <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
                    Post scopes, approve completed tasks, manage partner tie-ups, and track vendor
                    risk.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('company-login')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Company Login</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('company-register')}
                    className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Register
                  </button>
                </div>
              </div>

              <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-950">
                    <span className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                      <Wrench className="w-4 h-4" />
                    </span>
                    <span>Vendor Portal</span>
                  </div>
                  <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
                    Bid on open work, submit milestone proof, download PDF contracts, and check
                    payouts.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('vendor-login')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Vendor Login</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('vendor-register')}
                    className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Register
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Framed 4:3 Bespoke Supply Network Artwork + 3-Stat Bar */}
          <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <div className="relative overflow-hidden rounded-xl border border-slate-100 bg-slate-50 aspect-[4/3] lg:flex-1">
              <SafeImage
                src={heroNetworkImg}
                alt="Isometric 3D vendor supply network showing connected enterprise companies and verified service partners"
                className="w-full h-full object-cover"
                fallbackTitle="VendorPulse Operations Network"
              />
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-3 gap-4 px-1">
              <div>
                <div className="font-mono-num text-lg font-bold text-blue-600">0–100</div>
                <div className="text-xs text-slate-500 mt-0.5">Live Risk Engine</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-emerald-600">7-Day</div>
                <div className="text-xs text-slate-500 mt-0.5">Expiry Radar &amp; Alerts</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-slate-900">Email OTP</div>
                <div className="text-xs text-slate-500 mt-0.5">Verified Onboarding</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="capabilities" className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold text-blue-600">Core Capabilities</div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-950 text-balance">
                Everything companies and vendors need from tender to final sign-off.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('company-login')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              <span>Try Live Demo Sandbox</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                num: '01',
                title: 'Partner Tie-Ups & Recommendations',
                desc: 'Get matched with complementary companies ranked by industry synergy, ratings, and low-risk vendor pools. Form tie-ups and adopt vetted suppliers in one click.',
                icon: Handshake,
                tint: 'bg-blue-50 text-blue-600',
              },
              {
                num: '02',
                title: 'Rule-Based 0–100 Risk Scoring',
                desc: 'Calculates vendor risk from delayed milestones, missed deadlines, low ratings, expired compliance records, and open service incidents with adjustable weights.',
                icon: ShieldAlert,
                tint: 'bg-amber-50 text-amber-600',
              },
              {
                num: '03',
                title: '7-Day Contract Expiry Radar',
                desc: 'Auto-generates binding contracts on bid approval, flags agreements expiring within 7 days across both portals, and exports print-ready PDF agreements.',
                icon: CalendarClock,
                tint: 'bg-rose-50 text-rose-600',
              },
              {
                num: '04',
                title: 'Milestone Proof & Approval Gate',
                desc: 'Vendors submit live progress logs and completion evidence; companies verify deliverables before marking projects Completed or requesting revisions.',
                icon: Activity,
                tint: 'bg-emerald-50 text-emerald-600',
              },
              {
                num: '05',
                title: 'Work Bids & Auto-Provisioning',
                desc: 'Publish scoped tenders, review vendor proposals side-by-side, and auto-create active projects, payment ledgers, and contracts upon acceptance.',
                icon: FileSignature,
                tint: 'bg-indigo-50 text-indigo-600',
              },
              {
                num: '06',
                title: 'Payment Ledger & Two-Way Reviews',
                desc: 'Track partial or full disbursements with transaction IDs and unlock mutual post-completion ratings once a project passes final inspection.',
                icon: CreditCard,
                tint: 'bg-sky-50 text-sky-600',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.num}
                  className="p-6 bg-slate-50/70 hover:bg-white border border-slate-200 rounded-2xl transition-colors flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className={`p-2.5 rounded-xl ${item.tint}`}>
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="font-mono-num text-xs font-semibold text-slate-400">
                        {item.num}
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-bold text-slate-950">{item.title}</h3>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workflow & Dual Portal Breakdown */}
      <section id="workflow" className="py-16 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 space-y-14">
          <div>
            <div className="text-xs font-semibold text-blue-600">End-to-End Workflow</div>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-950">
              How work moves from posting to verified completion.
            </h2>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  num: '01',
                  title: 'Post & Bid',
                  desc: 'Company posts a scoped work order; verified vendors apply with budget and timeline.',
                },
                {
                  num: '02',
                  title: 'Assign & Contract',
                  desc: 'Accepting a bid generates the project, milestone plan, payment ledger, and PDF agreement.',
                },
                {
                  num: '03',
                  title: 'Track & Approve',
                  desc: 'Vendor submits progress logs and final proof; company inspects and marks Completed.',
                },
                {
                  num: '04',
                  title: 'Pay, Rate & Tie-Up',
                  desc: 'Company records payment, exchanges mutual reviews, updates risk scores, and shares trusted vendors.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="font-mono-num text-xs font-bold text-blue-600">
                      Step {step.num}
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-950">{step.title}</h3>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div id="tie-ups" className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-7 bg-white border border-slate-200 rounded-2xl shadow-xs">
              <div className="text-xs font-semibold text-blue-600">For Hiring Companies</div>
              <h3 className="mt-1.5 text-lg font-bold text-slate-950">
                Full visibility over delivery, risk, and partner alliances
              </h3>
              <ul className="mt-5 space-y-3 text-sm text-slate-700">
                {[
                  'Manage vendor rosters, open work bids, and contracts in one dashboard',
                  'Catch high-risk vendors early with itemized delay & compliance reasons',
                  'Form tie-ups with partner companies to adopt pre-vetted low-risk vendors',
                  'Verify Email OTP during registration for authentic company onboarding',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-blue-600 shrink-0 mt-1" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-7 bg-white border border-slate-200 rounded-2xl shadow-xs">
              <div className="text-xs font-semibold text-emerald-600">For Service Vendors</div>
              <h3 className="mt-1.5 text-lg font-bold text-slate-950">
                Clear work pipelines, timely payouts, and reputation proof
              </h3>
              <ul className="mt-5 space-y-3 text-sm text-slate-700">
                {[
                  'Browse open work matching your trade category and submit proposals',
                  'Receive automatic 7-day contract expiry reminders before agreements lapse',
                  'Download or print executed contract agreements directly from your portal',
                  'Build verified ratings across reliability, clarity, and communication',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="py-16 bg-white">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-semibold text-blue-600">Get in Touch</div>
            <h2 className="text-2xl font-bold text-slate-950">
              Questions or feedback for the VendorPulse team?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Send a message below or launch either portal directly to test the live SQLite
              database, Email OTP verification, PDF contracts, and company tie-up recommendations.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('company-login')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Demo Sandbox</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-7">
            <form onSubmit={handleContactSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  value={contactForm.name}
                  onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                  placeholder="Your Name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <input
                  type="email"
                  required
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  placeholder="Your Email"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <input
                type="text"
                value={contactForm.organization}
                onChange={(e) => setContactForm({ ...contactForm, organization: e.target.value })}
                placeholder="Company / Organization (optional)"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <textarea
                rows={3}
                required
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                placeholder="Write your message..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {contactResponse && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium ${
                    contactResponse.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {contactResponse.text}
                </div>
              )}
              <button
                type="submit"
                disabled={contactSubmitting}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {contactSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-slate-50 border-t border-slate-200 py-7">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span className="font-display font-bold text-slate-950 text-sm">VendorPulse</span>
          <span>Vendor Risk Governance, Contract Lifecycle &amp; Partner Tie-Up Platform</span>
        </div>
      </footer>
    </div>
  );
}
