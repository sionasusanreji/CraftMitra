import React, { useEffect, useState } from 'react';
import {
  Lock,
  Mail,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Artisan, CraftCategory, UserRole, UserSession } from '../types/craftmitra';
import { isSupabaseConfigured } from '../lib/supabase';
import { supabaseSignIn, supabaseSignUp } from '../lib/supabaseAuth';

interface AuthModalProps {
  isOpen: boolean;
  artisans: Artisan[];
  initialTab?: 'login' | 'register';
  initialRole?: UserRole;
  gatePrompt?: string | null;
  onClose: () => void;
  onAuthSuccess: (session: UserSession) => void;
  onRegisterArtisan: (payload: Omit<Artisan, 'id' | 'verifiedDirect'>) => Promise<Artisan>;
}

const CRAFT_SPECIALTIES: CraftCategory[] = [
  'Pottery',
  'Paintings & Drawings',
  'Wood & Brass',
  'Textiles',
  'Gifts',
  'Trash into Art',
];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  artisans,
  initialTab = 'login',
  initialRole = 'buyer',
  gatePrompt = null,
  onClose,
  onAuthSuccess,
  onRegisterArtisan,
}) => {
  const { t } = useTranslation();
  const [authTab, setAuthTab] = useState<'login' | 'register'>(initialTab);
  const [role, setRole] = useState<UserRole>(initialRole);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studioName, setStudioName] = useState('');
  const [craftSpecialty, setCraftSpecialty] = useState<CraftCategory>('Pottery');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const resetFormState = () => {
    setName('');
    setEmail('');
    setPassword('');
    setStudioName('');
    setCraftSpecialty('Pottery');
    setSubmitting(false);
    setError(null);
    setInfoMessage(null);
  };

  useEffect(() => {
    resetFormState();
    if (isOpen) {
      setAuthTab(initialTab);
      setRole(initialRole);
    }
  }, [isOpen, initialTab, initialRole, gatePrompt]);

  if (!isOpen) return null;

  const handleCloseModal = () => {
    resetFormState();
    onClose();
  };

  const deriveDisplayNameFromEmail = (rawEmail: string) => {
    const local = rawEmail.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'Craft Patron';
    return local
      .split(/\s+/)
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
      .join(' ');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim() || !password.trim()) {
      setError(t('auth.errors.enterEmailPassword'));
      return;
    }

    if (authTab === 'register' && !name.trim()) {
      setError(t('auth.errors.enterFullName'));
      return;
    }

    if (!isSupabaseConfigured && authTab === 'register' && role === 'artisan' && !studioName.trim()) {
      setError(t('auth.errors.enterStudioName'));
      return;
    }

    // 1. Production Supabase Auth Flow (when credentials are provided)
    if (isSupabaseConfigured) {
      setSubmitting(true);
      try {
        if (authTab === 'login') {
          const { session, error: signInErr } = await supabaseSignIn({
            email: email.trim(),
            password,
          });

          if (signInErr) {
            setError(signInErr);
            return;
          }

          if (session) {
            resetFormState();
            onAuthSuccess(session);
            return;
          }
        } else {
          // Step 1: Register auth account + profile (Artisans complete workshop setup in Step 2)
          const { session, error: signUpErr, emailConfirmationRequired } = await supabaseSignUp({
            email: email.trim(),
            password,
            fullName: name.trim(),
            role,
          });

          if (signUpErr) {
            setError(signUpErr);
            return;
          }

          if (emailConfirmationRequired) {
            setInfoMessage(
              role === 'artisan'
                ? t('auth.errors.confirmEmailArtisan')
                : t('auth.errors.confirmEmailBuyer'),
            );
            setAuthTab('login');
            setPassword('');
            return;
          }

          if (session) {
            resetFormState();
            onAuthSuccess(session);
            return;
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
        return;
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // 2. Safe Local Prototype Fallback (when Supabase env vars are not yet set)
    if (role === 'buyer') {
      const displayName =
        authTab === 'register'
          ? name.trim()
          : name.trim() || deriveDisplayNameFromEmail(email.trim());

      const nextEmail = email.trim();
      resetFormState();
      onAuthSuccess({
        id: `usr-${Date.now().toString(36)}`,
        name: displayName,
        emailOrPhone: nextEmail,
        hasBuyerAccess: true,
        hasSellerAccess: false,
        activeMode: 'buyer',
      });
      return;
    }

    // Artisan login vs registration
    if (authTab === 'login') {
      const existingMatch =
        artisans.find(
          (a) =>
            a.name.toLowerCase().includes(name.trim().toLowerCase()) && name.trim().length > 0,
        ) ?? artisans[0];

      const nextName = name.trim() || existingMatch?.name || deriveDisplayNameFromEmail(email.trim());
      const nextEmail = email.trim();
      resetFormState();
      onAuthSuccess({
        id: existingMatch ? `usr-${existingMatch.id}` : `usr-${Date.now().toString(36)}`,
        name: nextName,
        emailOrPhone: nextEmail,
        hasBuyerAccess: true,
        hasSellerAccess: true,
        activeMode: 'artisan',
        artisanId: existingMatch?.id,
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await onRegisterArtisan({
        name: name.trim(),
        workshopName: studioName.trim(),
        craftTradition: `${craftSpecialty} Heritage Studio`,
        city: 'Jaipur',
        state: 'Rajasthan',
        lat: 26.9124,
        lng: 75.7873,
        yearsExperience: 8,
        bio: `Direct-from-maker ${craftSpecialty.toLowerCase()} studio founded by ${name.trim()} at ${studioName.trim()}.`,
        galleryType: 'Rural Workshop',
        visitingHours: 'Mon–Sat · 10:00 AM – 6:00 PM',
        specialties: [craftSpecialty],
        portraitKey:
          craftSpecialty === 'Wood & Brass'
            ? 'artisan-metalsmith'
            : craftSpecialty === 'Textiles'
              ? 'artisan-weaver'
              : craftSpecialty === 'Paintings & Drawings'
                ? 'artisan-madhubani'
                : craftSpecialty === 'Trash into Art'
                  ? 'artisan-upcycler'
                  : 'artisan-potter',
        upcyclesWaste: craftSpecialty === 'Trash into Art',
      });

      const nextName = name.trim();
      const nextEmail = email.trim();
      resetFormState();
      onAuthSuccess({
        id: `usr-${created.id}`,
        name: nextName,
        emailOrPhone: nextEmail,
        hasBuyerAccess: true,
        hasSellerAccess: true,
        activeMode: 'artisan',
        artisanId: created.id,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register artisan studio.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#DFD3BF] bg-[#F7F2E8] shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-start justify-between border-b border-[#DFD3BF] bg-white px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5E5C3E]">
                {t('auth.accountAccess')}
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  isSupabaseConfigured
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border border-[#DFD3BF] bg-[#F7F2E8] text-[#6C5E52]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isSupabaseConfigured ? 'bg-emerald-500 animate-pulse' : 'bg-[#A3A17A]'
                  }`}
                />
                {isSupabaseConfigured ? t('auth.supabaseConnected') : t('auth.localPrototypeMode')}
              </span>
            </div>
            <h2
              id="auth-modal-title"
              className="mt-0.5 font-display text-2xl font-semibold text-[#3E342B]"
            >
              {authTab === 'login' ? t('auth.welcomeBack') : t('auth.createYourAccount')}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label={t('auth.closeModalAria')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 sm:space-y-5 sm:p-6">
          {/* Contextual Gate Message Banner */}
          {gatePrompt && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#8B5E3C]/30 bg-white px-4 py-3 text-xs text-[#3E342B]">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
              <div>
                <p className="font-semibold text-[#8B5E3C]">{gatePrompt}</p>
                <p className="mt-0.5 text-[11px] text-[#6C5E52]">
                  {t('auth.gateDefaultSub')}
                </p>
              </div>
            </div>
          )}

          {/* Login vs Register Tabs */}
          <div className="flex rounded-xl border border-[#DFD3BF] bg-[#E9DDC8] p-1">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                authTab === 'login'
                  ? 'bg-white text-[#3E342B] shadow-sm'
                  : 'text-[#6C5E52] hover:text-[#3E342B]'
              }`}
            >
              {t('auth.loginTab')}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('register');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                authTab === 'register'
                  ? 'bg-white text-[#3E342B] shadow-sm'
                  : 'text-[#6C5E52] hover:text-[#3E342B]'
              }`}
            >
              {t('auth.registerTab')}
            </button>
          </div>

          {/* Role Toggle: I am a Buyer vs I am an Artisan */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6C5E52]">
              {t('auth.selectRole')}
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#DFD3BF] bg-white p-1.5">
              <button
                type="button"
                onClick={() => {
                  setRole('buyer');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  role === 'buyer'
                    ? 'bg-[#8B5E3C] text-white shadow-sm'
                    : 'text-[#6C5E52] hover:text-[#3E342B]'
                }`}
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{t('auth.iAmBuyer')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRole('artisan');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  role === 'artisan'
                    ? 'bg-[#8B5E3C] text-white shadow-sm'
                    : 'text-[#6C5E52] hover:text-[#3E342B]'
                }`}
              >
                <Store className="h-3.5 w-3.5" />
                <span>{t('auth.iAmArtisan')}</span>
              </button>
            </div>
          </div>

          {/* Credentials Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5 rounded-xl border border-[#DFD3BF] bg-white p-5">
            {authTab === 'register' && (
              <div>
                <label
                  htmlFor="modal-auth-name"
                  className="block text-xs font-semibold text-[#3E342B]"
                >
                  {t('auth.fullNameRequired')}
                </label>
                <div className="relative mt-1">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A7B6D]" />
                  <input
                    id="modal-auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      role === 'buyer' ? t('auth.buyerNamePlaceholder') : t('auth.artisanNamePlaceholder')
                    }
                    className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2 pl-9 pr-3 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="modal-auth-email"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('auth.emailRequired')}
              </label>
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A7B6D]" />
                <input
                  id="modal-auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2 pl-9 pr-3 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="modal-auth-password"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('auth.passwordRequired')}
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A7B6D]" />
                <input
                  id="modal-auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth.passwordPlaceholder')}
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2 pl-9 pr-3 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                />
              </div>
            </div>

            {authTab === 'register' && role === 'artisan' && (
              isSupabaseConfigured ? (
                <div className="rounded-lg border border-[#E9DDC8] bg-[#FAF6F0] px-3.5 py-2.5 text-xs text-[#6C5E52]">
                  <span className="font-semibold text-[#3E342B]">{t('auth.nextStepTitle')}</span>{' '}
                  {t('auth.nextStepArtisanBody')}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 border-t border-[#E9DDC8] pt-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="modal-auth-studio"
                      className="block text-xs font-semibold text-[#3E342B]"
                    >
                      {t('auth.studioNameRequired')}
                    </label>
                    <input
                      id="modal-auth-studio"
                      type="text"
                      required
                      value={studioName}
                      onChange={(e) => setStudioName(e.target.value)}
                      placeholder={t('auth.studioNamePlaceholder')}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-auth-specialty"
                      className="block text-xs font-semibold text-[#3E342B]"
                    >
                      {t('auth.craftSpecialtyRequired')}
                    </label>
                    <select
                      id="modal-auth-specialty"
                      value={craftSpecialty}
                      onChange={(e) => setCraftSpecialty(e.target.value as CraftCategory)}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                    >
                      {CRAFT_SPECIALTIES.map((spec) => (
                        <option key={spec} value={spec}>
                          {t(`common.categories.${spec}`, { defaultValue: spec })}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )
            )}

            {infoMessage && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                {infoMessage}
              </p>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#8B5E3C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#744C2F] disabled:opacity-60"
            >
              {submitting
                ? authTab === 'register'
                  ? t('auth.creatingAccount')
                  : t('auth.signingIn')
                : authTab === 'login'
                  ? role === 'artisan'
                    ? t('auth.signInAsArtisanArrow')
                    : t('auth.signInAsBuyerArrow')
                  : role === 'artisan'
                    ? isSupabaseConfigured
                      ? t('auth.createArtisanAccountArrow')
                      : t('auth.registerArtisanStudioArrow')
                    : t('auth.createBuyerAccountArrow')}
            </button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#6C5E52]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#5E5C3E]" />
              <span>{t('auth.guestNotice')}</span>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};
