import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  KeyRound,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import { INDUSTRIES, SERVICE_CATEGORIES, type AuthUser } from '../types.ts';
import type { PortalEntryMode } from './LandingPage.tsx';

interface DemoAccountsResponse {
  companies: Array<{ email: string; label: string; industry: string }>;
  vendors: Array<{ email: string; label: string; category: string }>;
  demoPasswordHint: string;
}

interface OtpChallengeState {
  email: string;
  portalRole: 'COMPANY' | 'VENDOR';
  deliveredVia: 'smtp' | 'sandbox';
  sandboxOtp?: string;
  message: string;
}

export function AuthPortal({
  initialMode,
  onBack,
  onAuthenticated,
}: {
  initialMode: PortalEntryMode;
  onBack: () => void;
  onAuthenticated: (user: AuthUser) => void;
}) {
  const [portal, setPortal] = useState<'COMPANY' | 'VENDOR'>(
    initialMode.startsWith('vendor') ? 'VENDOR' : 'COMPANY',
  );
  const [authAction, setAuthAction] = useState<'LOGIN' | 'REGISTER'>(
    initialMode.endsWith('register') ? 'REGISTER' : 'LOGIN',
  );

  const [demoAccounts, setDemoAccounts] = useState<DemoAccountsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Email OTP state for new registrations
  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeState | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Company registration fields
  const [companyForm, setCompanyForm] = useState({
    companyName: '',
    ownerName: '',
    email: '',
    phone: '',
    address: '',
    industry: INDUSTRIES[0] as string,
    password: '',
    confirmPassword: '',
  });

  // Vendor registration fields
  const [vendorForm, setVendorForm] = useState({
    vendorName: '',
    contactPerson: '',
    email: '',
    phone: '',
    address: '',
    serviceCategory: SERVICE_CATEGORIES[0] as string,
    businessDescription: '',
    password: '',
    confirmPassword: '',
  });

  useEffect(() => {
    apiFetch<DemoAccountsResponse>('/api/auth/demo-accounts')
      .then(setDemoAccounts)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const switchPortal = (nextPortal: 'COMPANY' | 'VENDOR') => {
    setPortal(nextPortal);
    setError(null);
    setOtpChallenge(null);
    setOtpCode('');
    setLoginEmail('');
    setLoginPassword('');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        portal === 'COMPANY' ? '/api/auth/company/login' : '/api/auth/vendor/login';
      const data = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setAuthToken(data.token, 'session');
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoQuickSignIn = async (email: string, role: 'COMPANY' | 'VENDOR') => {
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        role === 'COMPANY' ? '/api/auth/company/login' : '/api/auth/vendor/login';
      const data = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email, password: demoAccounts?.demoPasswordHint || 'Demo@1234' }),
      });
      setAuthToken(data.token, 'session');
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  const requestRegistrationOtp = async (params: {
    email: string;
    portalRole: 'COMPANY' | 'VENDOR';
    entityName: string;
  }) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        sent: boolean;
        email: string;
        deliveredVia: 'smtp' | 'sandbox';
        sandboxOtp?: string;
        message: string;
      }>('/api/auth/register/send-otp', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      setOtpChallenge({
        email: res.email,
        portalRole: params.portalRole,
        deliveredVia: res.deliveredVia,
        sandboxOtp: res.sandboxOtp,
        message: res.message,
      });
      setOtpCode('');
      setResendCooldown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send verification OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompanyRegisterStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (companyForm.password !== companyForm.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    await requestRegistrationOtp({
      email: companyForm.email,
      portalRole: 'COMPANY',
      entityName: companyForm.companyName,
    });
  };

  const handleVendorRegisterStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (vendorForm.password !== vendorForm.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    await requestRegistrationOtp({
      email: vendorForm.email,
      portalRole: 'VENDOR',
      entityName: vendorForm.vendorName,
    });
  };

  const handleCompleteOtpRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        otpChallenge.portalRole === 'COMPANY'
          ? '/api/auth/company/register'
          : '/api/auth/vendor/register';
      const payload =
        otpChallenge.portalRole === 'COMPANY'
          ? { ...companyForm, otp: otpCode.trim() }
          : { ...vendorForm, otp: otpCode.trim() };

      const res = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token, 'session');
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-hero-atmosphere flex flex-col">
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 px-6 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to VendorPulse Home</span>
        </button>
        <div className="font-display font-bold text-slate-950">VendorPulse Portal Access</div>
      </header>

      <main
        className={`flex-1 w-full mx-auto px-6 py-10 ${
          authAction === 'LOGIN'
            ? 'max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start'
            : 'max-w-2xl'
        }`}
      >
        {/* Left Auth Card */}
        <div
          className={`${
            authAction === 'LOGIN' ? 'lg:col-span-7' : 'w-full'
          } bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm`}
        >
          {/* Independent Portal Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => switchPortal('COMPANY')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors ${
                portal === 'COMPANY'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Company Portal</span>
            </button>
            <button
              type="button"
              onClick={() => switchPortal('VENDOR')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors ${
                portal === 'VENDOR'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wrench className="w-4 h-4" />
              <span>Vendor Portal</span>
            </button>
          </div>

          <div className="mt-6 flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-xl font-bold text-slate-950">
                {otpChallenge
                  ? 'Verify Email with 6-Digit OTP'
                  : authAction === 'LOGIN'
                    ? `${portal === 'COMPANY' ? 'Company' : 'Vendor'} Sign In`
                    : `${portal === 'COMPANY' ? 'Company' : 'Vendor'} Registration`}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {otpChallenge
                  ? `Enter the 6-digit verification code sent to ${otpChallenge.email}.`
                  : portal === 'COMPANY'
                    ? 'Manage vendors, publish work scopes, approve submissions, and govern risk.'
                    : 'Discover open scopes, submit bids, track milestones, and monitor contract expiry.'}
              </p>
            </div>

            {!otpChallenge && (
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setAuthAction('LOGIN');
                    setError(null);
                  }}
                  className={`px-3 py-1.5 rounded ${
                    authAction === 'LOGIN'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthAction('REGISTER');
                    setError(null);
                  }}
                  className={`px-3 py-1.5 rounded ${
                    authAction === 'REGISTER'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Register
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-4 p-3 rounded-md bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          {authAction === 'LOGIN' && (
            <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {portal === 'COMPANY' ? 'Company Email' : 'Vendor Email'}
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder={portal === 'COMPANY' ? 'apex@company.demo' : 'volt@vendor.demo'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className={`w-full py-2.5 px-4 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-60 ${
                  portal === 'COMPANY'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {loading
                  ? 'Signing in...'
                  : `Sign In to ${portal === 'COMPANY' ? 'Company' : 'Vendor'} Portal`}
              </button>
            </form>
          )}

          {authAction === 'REGISTER' && otpChallenge && (
            <form onSubmit={handleCompleteOtpRegistration} className="mt-6 space-y-5">
              <div className="p-4 rounded-md border border-blue-200 bg-blue-50 flex items-start gap-3">
                <MailCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div className="text-xs text-blue-950 space-y-1">
                  <div className="font-semibold">{otpChallenge.message}</div>
                  {otpChallenge.deliveredVia === 'sandbox' && otpChallenge.sandboxOtp && (
                    <div className="mt-2 p-2.5 bg-white border border-blue-200 rounded flex items-center justify-between gap-3">
                      <span className="text-slate-600">Simulated Inbox OTP:</span>
                      <code className="text-base font-bold font-mono-num tracking-widest text-blue-800">
                        {otpChallenge.sandboxOtp}
                      </code>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  6-Digit Email Verification Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoFocus
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-4 py-3 text-center text-xl font-bold font-mono-num tracking-[0.4em] border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Expires in 10 minutes. Up to 5 verification attempts allowed.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className={`flex-1 py-2.5 px-4 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-60 ${
                    portal === 'COMPANY'
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {loading ? 'Verifying & Creating Account...' : 'Verify OTP & Create Account'}
                </button>
                <button
                  type="button"
                  disabled={loading || resendCooldown > 0}
                  onClick={() =>
                    requestRegistrationOtp({
                      email: otpChallenge.email,
                      portalRole: otpChallenge.portalRole,
                      entityName:
                        otpChallenge.portalRole === 'COMPANY'
                          ? companyForm.companyName
                          : vendorForm.vendorName,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend OTP'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setOtpChallenge(null);
                  setOtpCode('');
                  setError(null);
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
              >
                Edit registration details or email address
              </button>
            </form>
          )}

          {authAction === 'REGISTER' && !otpChallenge && portal === 'COMPANY' && (
            <form onSubmit={handleCompanyRegisterStep1} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    required
                    value={companyForm.companyName}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, companyName: e.target.value })
                    }
                    placeholder="Northstar Manufacturing Inc."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    required
                    value={companyForm.ownerName}
                    onChange={(e) => setCompanyForm({ ...companyForm, ownerName: e.target.value })}
                    placeholder="Jordan Blake"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={companyForm.email}
                    onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                    placeholder="ops@northstar.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={companyForm.phone}
                    onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                    placeholder="+1 (555) 234-5678"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Industry</label>
                  <select
                    value={companyForm.industry}
                    onChange={(e) => setCompanyForm({ ...companyForm, industry: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {INDUSTRIES.map((ind) => (
                      <option key={ind} value={ind}>
                        {ind}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Company Address
                  </label>
                  <input
                    type="text"
                    required
                    value={companyForm.address}
                    onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
                    placeholder="100 Enterprise Pkwy, Austin, TX"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={companyForm.password}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, password: e.target.value })
                    }
                    placeholder="Min. 6 characters"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={companyForm.confirmPassword}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, confirmPassword: e.target.value })
                    }
                    placeholder="Re-enter password"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {loading ? 'Sending Email OTP...' : 'Send Verification OTP to Email'}
              </button>
            </form>
          )}

          {authAction === 'REGISTER' && !otpChallenge && portal === 'VENDOR' && (
            <form onSubmit={handleVendorRegisterStep1} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Vendor / Business Name
                  </label>
                  <input
                    type="text"
                    required
                    value={vendorForm.vendorName}
                    onChange={(e) => setVendorForm({ ...vendorForm, vendorName: e.target.value })}
                    placeholder="Summit Industrial Services"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    required
                    value={vendorForm.contactPerson}
                    onChange={(e) =>
                      setVendorForm({ ...vendorForm, contactPerson: e.target.value })
                    }
                    placeholder="Samira Patel"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={vendorForm.email}
                    onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })}
                    placeholder="bids@summitindustrial.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={vendorForm.phone}
                    onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })}
                    placeholder="+1 (555) 891-2200"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Service Category
                  </label>
                  <select
                    value={vendorForm.serviceCategory}
                    onChange={(e) =>
                      setVendorForm({ ...vendorForm, serviceCategory: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                  <input
                    type="text"
                    required
                    value={vendorForm.address}
                    onChange={(e) => setVendorForm({ ...vendorForm, address: e.target.value })}
                    placeholder="420 Commerce St, Denver, CO"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Business Description
                </label>
                <textarea
                  rows={2}
                  required
                  value={vendorForm.businessDescription}
                  onChange={(e) =>
                    setVendorForm({ ...vendorForm, businessDescription: e.target.value })
                  }
                  placeholder="Describe your certifications, trade specialties, and equipment capabilities..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={vendorForm.password}
                    onChange={(e) =>
                      setVendorForm({ ...vendorForm, password: e.target.value })
                    }
                    placeholder="Min. 6 characters"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={vendorForm.confirmPassword}
                    onChange={(e) =>
                      setVendorForm({ ...vendorForm, confirmPassword: e.target.value })
                    }
                    placeholder="Re-enter password"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {loading ? 'Sending Email OTP...' : 'Send Verification OTP to Email'}
              </button>
            </form>
          )}
        </div>

        {/* Right Demo Credentials Sidebar (Sign In only) */}
        {authAction === 'LOGIN' && (
          <aside className="lg:col-span-5 bg-white text-slate-900 border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-950">
                  Instant Demo Accounts
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shared password:{' '}
                  <code className="font-mono-num font-semibold text-blue-700">
                    {demoAccounts?.demoPasswordHint || 'Demo@1234'}
                  </code>
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600">Hiring Companies</div>
              {(demoAccounts?.companies || []).map((c) => (
                <div
                  key={c.email}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-950 truncate">{c.label}</div>
                    <div className="text-[11px] font-mono-num text-slate-500 truncate">
                      {c.email} · {c.industry}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoQuickSignIn(c.email, 'COMPANY')}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                  >
                    Enter
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-600">Service Vendors</div>
              {(demoAccounts?.vendors || []).map((v) => (
                <div
                  key={v.email}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-950 truncate">{v.label}</div>
                    <div className="text-[11px] font-mono-num text-slate-500 truncate">
                      {v.email} · {v.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoQuickSignIn(v.email, 'VENDOR')}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                  >
                    Enter
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-start gap-2.5 text-[11px] text-slate-600 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Try <strong className="text-slate-900">Apex Industrial</strong> to approve Stratos&apos;s
                submitted project, review Partner Tie-Ups, or sign in as{' '}
                <strong className="text-slate-900">Ironclad HVAC</strong> for 7-day contract alerts.
              </span>
            </div>
          </aside>
        )}
      </main>
    </div>
  );
}
