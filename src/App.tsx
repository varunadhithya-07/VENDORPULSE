import React, { useCallback, useState } from 'react';
import { AuthPortal } from './components/AuthPortal.tsx';
import { CompanyPortal } from './components/company/CompanyPortal.tsx';
import { LandingPage, type PortalEntryMode } from './components/LandingPage.tsx';
import { ToastBanner } from './components/ui/SharedUI.tsx';
import { VendorPortal } from './components/vendor/VendorPortal.tsx';
import { setAuthToken } from './lib/api.ts';
import type { AuthUser, CompanyProfile, VendorProfile } from './types.ts';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authMode, setAuthMode] = useState<PortalEntryMode | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5000);
  }, []);

  const handleLogout = () => {
    setAuthToken(null, null);
    setUser(null);
    setAuthMode(null);
    showToast('success', 'You have been signed out.');
  };

  return (
    <>
      {user ? (
        user.role === 'COMPANY' ? (
          <CompanyPortal
            user={user}
            onUserProfileUpdate={(company: CompanyProfile) =>
              setUser((prev) =>
                prev
                  ? { ...prev, displayName: company.companyName, profile: company }
                  : prev,
              )
            }
            onLogout={handleLogout}
            onToast={showToast}
          />
        ) : (
          <VendorPortal
            user={user}
            onUserProfileUpdate={(vendor: VendorProfile) =>
              setUser((prev) =>
                prev ? { ...prev, displayName: vendor.vendorName, profile: vendor } : prev,
              )
            }
            onLogout={handleLogout}
            onToast={showToast}
          />
        )
      ) : authMode ? (
        <AuthPortal
          initialMode={authMode}
          onBack={() => setAuthMode(null)}
          onAuthenticated={(loggedInUser) => {
            setUser(loggedInUser);
            setAuthMode(null);
            showToast('success', `Welcome back, ${loggedInUser.displayName}.`);
          }}
        />
      ) : (
        <LandingPage onOpenAuth={(mode) => setAuthMode(mode)} />
      )}

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
