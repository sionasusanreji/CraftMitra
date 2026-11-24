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
  const [authTab, setAuthTab] = useState<'login' | 'register'>(initialTab);
  const [role, setRole] = useState<UserRole>(initialRole);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studioName, setStudioName] = useState('');
  const [craftSpecialty, setCraftSpecialty] = useState<CraftCategory>('Pottery');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAuthTab(initialTab);
      setRole(initialRole);
      setError(null);
    }
  }, [isOpen, initialTab, initialRole, gatePrompt]);

  if (!isOpen) return null;

  const handleDemoBuyer = () => {
    setError(null);
    onAuthSuccess({
      id: 'usr-demo-buyer',
      name: 'Ananya Kulkarni',
      emailOrPhone: 'ananya.k@example.in',
      hasBuyerAccess: true,
      hasSellerAccess: false,
      activeMode: 'buyer',
    });
  };

  const handleDemoArtisan = () => {
    setError(null);
    const demoArtisan = artisans[0];
    onAuthSuccess({
      id: 'usr-demo-artisan',
      name: demoArtisan?.name ?? 'Raghavendra Kumawat',
      emailOrPhone: 'atelier@craftmitra.in',
      hasBuyerAccess: true,
      hasSellerAccess: true,
      activeMode: 'artisan',
      artisanId: demoArtisan?.id,
    });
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

    if (!email.trim() || !password.trim()) {
      setError('Please enter your email address and password.');
      return;
    }

    if (authTab === 'register' && !name.trim()) {
      setError('Please enter your full name to register.');
      return;
    }

    if (authTab === 'register' && role === 'artisan' && !studioName.trim()) {
      setError('Please enter your Studio / Workshop name to register as an Artisan.');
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
            onAuthSuccess(session);
            return;
          }
        } else {
          // Register flow
          const { session, error: signUpErr, emailConfirmationRequired } = await supabaseSignUp({
            email: email.trim(),
            password,
            fullName: name.trim(),
            role,
            artisanDetails:
              role === 'artisan'
                ? {
                    workshopName: studioName.trim(),
                    craftSpecialty,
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
                  }
                : undefined,
          });

          if (signUpErr) {
            setError(signUpErr);
            return;
          }

          if (emailConfirmationRequired) {
            setError('Account created! Please check your email inbox to confirm your account.');
            return;
          }

          if (session) {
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
    }

    // 2. Safe Local Prototype Fallback (when Supabase env vars are not yet set)
    if (role === 'buyer') {
      const displayName =
        authTab === 'register'
          ? name.trim()
          : name.trim() || deriveDisplayNameFromEmail(email.trim());

      onAuthSuccess({
        id: `usr-${Date.now().toString(36)}`,
        name: displayName,
        emailOrPhone: email.trim(),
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

      onAuthSuccess({
        id: existingMatch ? `usr-${existingMatch.id}` : `usr-${Date.now().toString(36)}`,
        name: name.trim() || existingMatch?.name || deriveDisplayNameFromEmail(email.trim()),
        emailOrPhone: email.trim(),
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

      onAuthSuccess({
        id: `usr-${created.id}`,
        name: name.trim(),
        emailOrPhone: email.trim(),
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
                CraftMitra Account Access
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
                {isSupabaseConfigured ? 'Supabase Connected' : 'Local Prototype Mode'}
              </span>
            </div>
            <h2
              id="auth-modal-title"
              className="mt-0.5 font-display text-2xl font-semibold text-[#3E342B]"
            >
              {authTab === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Contextual Gate Message Banner */}
          {gatePrompt && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#8B5E3C]/30 bg-white px-4 py-3 text-xs text-[#3E342B]">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
              <div>
                <p className="font-semibold text-[#8B5E3C]">{gatePrompt}</p>
                <p className="mt-0.5 text-[11px] text-[#6C5E52]">
                  Sign in or use a 1-click demo profile below to resume seamlessly.
                </p>
              </div>
            </div>
          )}

          {/* 1-Click Demo Quick-Fill Buttons */}
          <div className="rounded-xl border border-[#DFD3BF] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E5C3E]">
              Instant Testing · 1-Click Demo Access
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleDemoBuyer}
                className="flex items-center justify-center gap-2 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:bg-[#E9DDC8]"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-[#8B5E3C]" />
                <span>1-Click Demo Buyer</span>
              </button>
              <button
                type="button"
                onClick={handleDemoArtisan}
                className="flex items-center justify-center gap-2 rounded-lg border border-[#8B5E3C]/40 bg-[#8B5E3C]/10 px-3 py-2 text-xs font-semibold text-[#8B5E3C] transition-colors hover:bg-[#8B5E3C] hover:text-white"
              >
                <Store className="h-3.5 w-3.5" />
                <span>1-Click Demo Artisan</span>
              </button>
            </div>
          </div>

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
              Login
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
              Register
            </button>
          </div>

          {/* Role Toggle: I am a Buyer vs I am an Artisan */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6C5E52]">
              Select Role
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
                <span>I am a Buyer</span>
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
                <span>I am an Artisan</span>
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
                  Full Name *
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
                      role === 'buyer' ? 'E.g. Ananya Kulkarni' : 'E.g. Kavita Kumhari'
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
                Email Address *
              </label>
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A7B6D]" />
                <input
                  id="modal-auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.in"
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2 pl-9 pr-3 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="modal-auth-password"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                Password *
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A7B6D]" />
                <input
                  id="modal-auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2 pl-9 pr-3 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                />
              </div>
            </div>

            {authTab === 'register' && role === 'artisan' && (
              <div className="grid grid-cols-1 gap-3 border-t border-[#E9DDC8] pt-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="modal-auth-studio"
                    className="block text-xs font-semibold text-[#3E342B]"
                  >
                    Studio Name *
                  </label>
                  <input
                    id="modal-auth-studio"
                    type="text"
                    required
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                    placeholder="E.g. Neelkamal Studio"
                    className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modal-auth-specialty"
                    className="block text-xs font-semibold text-[#3E342B]"
                  >
                    Craft Specialty *
                  </label>
                  <select
                    id="modal-auth-specialty"
                    value={craftSpecialty}
                    onChange={(e) => setCraftSpecialty(e.target.value as CraftCategory)}
                    className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                  >
                    {CRAFT_SPECIALTIES.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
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
                ? 'Setting up Studio...'
                : authTab === 'login'
                  ? role === 'artisan'
                    ? 'Sign In as Artisan →'
                    : 'Sign In as Buyer →'
                  : role === 'artisan'
                    ? 'Register Artisan Studio →'
                    : 'Create Buyer Account →'}
            </button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#6C5E52]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#5E5C3E]" />
              <span>Guests can browse & design freely; sign in only to checkout or commission.</span>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};
