import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  ClipboardList,
  CreditCard,
  ShieldAlert,
  Star,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';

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
      {/* Simple Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#home"
            className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap"
          >
            VendorPulse
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#about" className="hover:text-slate-950 transition-colors">
              About
            </a>
            <a href="#features" className="hover:text-slate-950 transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-slate-950 transition-colors">
              How It Works
            </a>
            <a href="#benefits" className="hover:text-slate-950 transition-colors">
              Benefits
            </a>
            <a href="#contact" className="hover:text-slate-950 transition-colors">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('company-login')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              Company Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('vendor-login')}
              className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
            >
              Vendor Login
            </button>
          </div>
        </div>
      </header>

      {/* Clean Hero Section with Direct Portal Cards */}
      <section id="home" className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <div className="max-w-3xl mx-auto text-center">
            <span className="inline-block px-3 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md">
              Vendor Management & Risk Platform
            </span>
            <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 leading-tight">
              Connect companies and vendors in one simple workspace.
            </h1>
            <p className="mt-4 text-base text-slate-600 leading-relaxed">
              Post jobs, accept vendor bids, track task progress, monitor 7-day contract expiry
              alerts, manage payments, and check vendor risk scores automatically.
            </p>
          </div>

          {/* Two Clear Portal Entry Cards */}
          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            <div className="p-6 bg-slate-950 text-white rounded-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold">
                  <Building2 className="w-4 h-4" />
                  <span>FOR HIRING COMPANIES</span>
                </div>
                <h2 className="mt-2 text-xl font-bold">Company Portal</h2>
                <p className="mt-2 text-sm text-slate-300">
                  Publish work orders, hire vendors, approve completed tasks, record payments, and
                  monitor vendor risk scores.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('company-login')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors"
                >
                  <span>Company Login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('company-register')}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-200 border border-slate-700 hover:bg-slate-900 rounded-md transition-colors"
                >
                  Register Company
                </button>
              </div>
            </div>

            <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold">
                  <Wrench className="w-4 h-4" />
                  <span>FOR SERVICE VENDORS</span>
                </div>
                <h2 className="mt-2 text-xl font-bold text-slate-950">Vendor Portal</h2>
                <p className="mt-2 text-sm text-slate-600">
                  Browse open work matching your skills, apply with quotes, update project
                  progress, and view contracts & payments.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('vendor-login')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md transition-colors"
                >
                  <span>Vendor Login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('vendor-register')}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
                >
                  Register Vendor
                </button>
              </div>
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            Built with local SQLite &amp; Email OTP verification. One-click demo accounts are ready
            inside the login screen.
          </p>
        </div>
      </section>

      {/* Simple About + Features */}
      <section id="about" className="py-12 bg-slate-50 border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold text-slate-950">About VendorPulse</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Companies often manage external contractors using scattered emails and spreadsheets,
              making it hard to track deadlines, payments, and expiring contracts. VendorPulse puts
              everything in one shared system with automatic risk alerts.
            </p>
          </div>

          <div id="features" className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-5 bg-white border border-slate-200 rounded-lg">
              <ClipboardList className="w-5 h-5 text-blue-700" />
              <h3 className="mt-3 text-sm font-bold text-slate-950">Work &amp; Bidding</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Companies post jobs and pick the best vendor proposal to start a project.
              </p>
            </div>
            <div className="p-5 bg-white border border-slate-200 rounded-lg">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              <h3 className="mt-3 text-sm font-bold text-slate-950">Risk &amp; 7-Day Alerts</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Flags contracts expiring within 7 days and scores vendor risk (0–100) from delays
                and incidents.
              </p>
            </div>
            <div className="p-5 bg-white border border-slate-200 rounded-lg">
              <CreditCard className="w-5 h-5 text-emerald-700" />
              <h3 className="mt-3 text-sm font-bold text-slate-950">Payment Tracking</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Records partial or full payouts and automatically updates remaining balance due.
              </p>
            </div>
            <div className="p-5 bg-white border border-slate-200 rounded-lg">
              <Star className="w-5 h-5 text-blue-700" />
              <h3 className="mt-3 text-sm font-bold text-slate-950">Two-Way Reviews</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Both companies and vendors rate each other after project completion.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Simple How It Works & Benefits */}
      <section id="workflow" className="py-12 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 space-y-12">
          <div>
            <h2 className="text-2xl font-bold text-slate-950">How It Works</h2>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  num: '1',
                  title: 'Post Work',
                  desc: 'Company creates a work order with budget, category, and deadline.',
                },
                {
                  num: '2',
                  title: 'Apply & Assign',
                  desc: 'Matching vendors apply; company accepts to auto-create project & contract.',
                },
                {
                  num: '3',
                  title: 'Track Progress',
                  desc: 'Vendor updates completion % and submits final proof for approval.',
                },
                {
                  num: '4',
                  title: 'Pay & Rate',
                  desc: 'Company logs payment, exchanges reviews, and risk score updates.',
                },
              ].map((step) => (
                <div key={step.num} className="p-5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="w-7 h-7 rounded-md bg-slate-950 text-white text-xs font-bold flex items-center justify-center">
                    {step.num}
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-950">{step.title}</h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div id="benefits" className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg">
              <h3 className="text-base font-bold text-slate-950">Benefits for Companies</h3>
              <ul className="mt-4 space-y-2.5 text-xs text-slate-700">
                {[
                  'Manage all vendors, projects, and contracts from one dashboard',
                  'Catch high-risk vendors early using transparent risk score reasons',
                  'Approve finished vendor work before releasing final payments',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg">
              <h3 className="text-base font-bold text-slate-950">Benefits for Vendors</h3>
              <ul className="mt-4 space-y-2.5 text-xs text-slate-700">
                {[
                  'Find available projects matching your service category',
                  'Get 7-day contract expiry reminders right on your dashboard',
                  'Track earnings, pending payments, and build a verified rating',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Simple Contact Section */}
      <section id="contact" className="py-12 bg-slate-50">
        <div className="max-w-3xl mx-auto px-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
            <h2 className="text-xl font-bold text-slate-950">Contact Us</h2>
            <p className="mt-1 text-xs text-slate-600">
              Have questions about the VendorPulse platform? Send a quick message below.
            </p>

            <form onSubmit={handleContactSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  value={contactForm.name}
                  onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                  placeholder="Your Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <input
                  type="email"
                  required
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  placeholder="Your Email"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <input
                type="text"
                value={contactForm.organization}
                onChange={(e) => setContactForm({ ...contactForm, organization: e.target.value })}
                placeholder="Company / Team Name (optional)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <textarea
                rows={3}
                required
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                placeholder="Your message..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {contactResponse && (
                <div
                  className={`p-3 rounded-md text-xs font-medium ${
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
                className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md transition-colors disabled:opacity-60"
              >
                {contactSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Simple Footer */}
      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span className="font-semibold text-slate-900">VendorPulse</span>
          <span>Vendor Management &amp; Risk Assessment Platform</span>
        </div>
      </footer>
    </div>
  );
}
