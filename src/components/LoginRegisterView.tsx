import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck, ShoppingBag, Sparkles, Store, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Artisan, CraftCategory, UserRole, UserSession } from '../types/craftmitra';
import { isSupabaseConfigured } from '../lib/supabase';
import { supabaseSignIn, supabaseSignUp, supabaseUpgradeToArtisan } from '../lib/supabaseAuth';

interface LoginRegisterViewProps {
  artisans: Artisan[];
  upgradeAccount?: UserSession | null;
  onLoginSuccess: (session: UserSession) => void;
  onRegisterArtisan: (payload: Omit<Artisan, 'id' | 'verifiedDirect'>) => Promise<Artisan>;
  onBackToMarket: () => void;
}

const CRAFT_SPECIALTIES: CraftCategory[] = [
  'Pottery',
  'Paintings & Drawings',
  'Wood & Brass',
  'Textiles',
  'Gifts',
  'Trash into Art',
];

export const LoginRegisterView: React.FC<LoginRegisterViewProps> = ({
  artisans,
  upgradeAccount = null,
  onLoginSuccess,
  onRegisterArtisan,
  onBackToMarket,
}) => {
  const { t } = useTranslation();
  const isUpgradingBuyer = Boolean(upgradeAccount && !upgradeAccount.hasSellerAccess);
  const [role, setRole] = useState<UserRole>(isUpgradingBuyer ? 'artisan' : 'buyer');
  const [artisanAuthMode, setArtisanAuthMode] = useState<'register' | 'existing'>('register');

  // Shared credentials
  const [name, setName] = useState(upgradeAccount?.name ?? '');
  const [emailOrPhone, setEmailOrPhone] = useState(upgradeAccount?.emailOrPhone ?? '');
  const [password, setPassword] = useState('');

  // Artisan-specific fields
  const [workshopName, setWorkshopName] = useState('');
  const [craftSpecialty, setCraftSpecialty] = useState<CraftCategory>('Pottery');
  const [craftTradition, setCraftTradition] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [bio, setBio] = useState('');
  const [upcyclesWaste, setUpcyclesWaste] = useState(false);

  // Existing artisan sign-in selection
  const [selectedExistingArtisanId, setSelectedExistingArtisanId] = useState(
    artisans[0]?.id ?? '',
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (upgradeAccount && !upgradeAccount.hasSellerAccess) {
      setRole('artisan');
      setArtisanAuthMode('register');
      setName(upgradeAccount.name);
      setEmailOrPhone(upgradeAccount.emailOrPhone);
      setPassword('');
    } else {
      setName('');
      setEmailOrPhone('');
      setPassword('');
    }
  }, [upgradeAccount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // 1. Account Upgrade Flow (Logged-in buyer becoming an artisan)
    if (isUpgradingBuyer && upgradeAccount) {
      if (!city.trim() || !stateName.trim() || !bio.trim()) {
        setError(t('auth.errors.completeCityStateBio'));
        return;
      }

      if (isSupabaseConfigured) {
        setSubmitting(true);
        try {
          const { session, error: upErr } = await supabaseUpgradeToArtisan(upgradeAccount, {
            workshopName: workshopName.trim() || `${upgradeAccount.name} Craft Studio`,
            craftSpecialty,
            craftTradition: craftTradition.trim() || `${craftSpecialty} Heritage Studio`,
            city: city.trim(),
            state: stateName.trim(),
            bio: bio.trim(),
            upcyclesWaste,
            specialties: [craftSpecialty],
          });

          if (upErr) {
            setError(upErr);
            return;
          }

          if (session) {
            onLoginSuccess(session);
            return;
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to upgrade account.');
          return;
        } finally {
          setSubmitting(false);
        }
      }
    }

    // 2. Production Supabase Auth Flow (when credentials are configured)
    if (isSupabaseConfigured) {
      if (role === 'buyer') {
        if (!name.trim() || !emailOrPhone.trim()) {
          setError(t('auth.errors.enterNameEmail'));
          return;
        }

        if (!password.trim()) {
          setError(t('auth.errors.enterPassword'));
          return;
        }

        setSubmitting(true);
        try {
          // Attempt sign in first; if user not found, proceed to sign up
          const signInRes = await supabaseSignIn({
            email: emailOrPhone.trim(),
            password,
          });

          if (signInRes.session) {
            onLoginSuccess(signInRes.session);
            return;
          }

          // If sign in indicated no such user or credentials fail, attempt registration
          const signUpRes = await supabaseSignUp({
            email: emailOrPhone.trim(),
            password,
            fullName: name.trim(),
            role: 'buyer',
          });

          if (signUpRes.error) {
            setError(signUpRes.error);
            return;
          }

          if (signUpRes.emailConfirmationRequired) {
            setError(t('auth.errors.confirmEmailBuyer'));
            return;
          }

          if (signUpRes.session) {
            onLoginSuccess(signUpRes.session);
            return;
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Buyer authentication failed.');
          return;
        } finally {
          setSubmitting(false);
        }
      } else {
        // Artisan Supabase flow
        if (artisanAuthMode === 'existing') {
          if (!emailOrPhone.trim() || !password.trim()) {
            setError(t('auth.errors.enterStudioCredentials'));
            return;
          }

          setSubmitting(true);
          try {
            const { session, error: signInErr } = await supabaseSignIn({
              email: emailOrPhone.trim(),
              password,
            });

            if (signInErr) {
              setError(signInErr);
              return;
            }

            if (session) {
              onLoginSuccess(session);
              return;
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Studio login failed.');
            return;
          } finally {
            setSubmitting(false);
          }
        } else {
          // Register new workshop via Supabase
          if (!name.trim() || !emailOrPhone.trim() || !city.trim() || !stateName.trim() || !bio.trim()) {
            setError(t('auth.errors.completeRegistrationFields'));
            return;
          }

          if (!password.trim()) {
            setError(t('auth.errors.enterPassword'));
            return;
          }

          setSubmitting(true);
          try {
            const { session, error: signUpErr, emailConfirmationRequired } = await supabaseSignUp({
              email: emailOrPhone.trim(),
              password,
              fullName: name.trim(),
              role: 'artisan',
              artisanDetails: {
                workshopName: workshopName.trim() || `${name.trim()} Craft Studio`,
                craftSpecialty,
                craftTradition: craftTradition.trim() || `${craftSpecialty} Heritage Studio`,
                city: city.trim(),
                state: stateName.trim(),
                bio: bio.trim(),
                specialties: [craftSpecialty],
                upcyclesWaste: upcyclesWaste || craftSpecialty === 'Trash into Art',
              },
            });

            if (signUpErr) {
              setError(signUpErr);
              return;
            }

            if (emailConfirmationRequired) {
              setError(t('auth.errors.confirmEmailArtisan'));
              return;
            }

            if (session) {
              onLoginSuccess(session);
              return;
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Artisan registration failed.');
            return;
          } finally {
            setSubmitting(false);
          }
        }
      }
    }

    // 3. Local Prototype Fallback (when Supabase is unconfigured)
    if (role === 'buyer') {
      if (!name.trim() || !emailOrPhone.trim()) {
        setError(t('auth.errors.enterNameEmail'));
        return;
      }
      onLoginSuccess({
        id: `usr-${Date.now().toString(36)}`,
        name: name.trim(),
        emailOrPhone: emailOrPhone.trim(),
        hasBuyerAccess: true,
        hasSellerAccess: false,
        activeMode: 'buyer',
      });
      return;
    }

    // Artisan flow (always keeps hasBuyerAccess: true and unlocks hasSellerAccess: true)
    if (artisanAuthMode === 'existing') {
      const matched = artisans.find((a) => a.id === selectedExistingArtisanId) ?? artisans[0];
      if (!matched) {
        setError('Please select a workshop or register a new one.');
        return;
      }
      onLoginSuccess({
        id: upgradeAccount?.id ?? `usr-${matched.id}`,
        name: name.trim() || matched.name,
        emailOrPhone: emailOrPhone.trim() || `${matched.city.toLowerCase()}@craftmitra.in`,
        hasBuyerAccess: true,
        hasSellerAccess: true,
        activeMode: 'artisan',
        artisanId: matched.id,
      });
      return;
    }

    if (!name.trim() || !emailOrPhone.trim() || !city.trim() || !stateName.trim() || !bio.trim()) {
      setError(t('auth.errors.completeRegistrationFields'));
      return;
    }

    setSubmitting(true);
    try {
      const created = await onRegisterArtisan({
        name: name.trim(),
        workshopName: workshopName.trim() || `${name.trim()} Craft Studio`,
        craftTradition: craftTradition.trim() || `${craftSpecialty} Heritage Studio`,
        city: city.trim(),
        state: stateName.trim(),
        lat: 23.5 + (Math.random() - 0.5) * 6,
        lng: 77.5 + (Math.random() - 0.5) * 6,
        yearsExperience: 8,
        bio: bio.trim(),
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
        upcyclesWaste: upcyclesWaste || craftSpecialty === 'Trash into Art',
      });
      onLoginSuccess({
        id: upgradeAccount?.id ?? `usr-${created.id}`,
        name: name.trim(),
        emailOrPhone: emailOrPhone.trim(),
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
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToMarket}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t('common.backToMarketplace')}</span>
        </button>
        <span className="text-xs font-medium text-[#5E5C3E]">
          {t('auth.unifiedAccount')}
        </span>
      </div>

      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#DFD3BF] bg-white lg:grid-cols-12">
        {/* Left Editorial Column */}
        <div className="flex flex-col justify-between bg-[#E9DDC8] p-8 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold text-[#5E5C3E]">
              {isUpgradingBuyer ? t('auth.unlockSellerHeading') : t('auth.unifiedAccessHeading')}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-[#3E342B]">
              {isUpgradingBuyer
                ? t('auth.becomeArtisanTitle')
                : role === 'buyer'
                  ? t('auth.shopDirectTitle')
                  : t('auth.sellBuyTitle')}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#6C5E52]">
              {isUpgradingBuyer
                ? t('auth.becomeArtisanDesc')
                : role === 'buyer'
                  ? t('auth.shopDirectDesc')
                  : t('auth.sellBuyDesc')}
            </p>
          </div>

          <div className="mt-8 space-y-3 border-t border-[#DFD3BF] pt-6 text-xs text-[#3E342B]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
              <span>{t('auth.benefitBuyer')}</span>
            </div>
            <div className="flex items-start gap-2.5">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
              <span>{t('auth.benefitArtisan')}</span>
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="p-8 lg:col-span-7">
          {isUpgradingBuyer ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#A3A17A]/40 bg-[#F7F2E8] px-4 py-3 text-xs text-[#3E342B]">
              <Sparkles className="h-4 w-4 shrink-0 text-[#5E5C3E]" />
              <span>
                {t('auth.upgradingBanner', {
                  name: upgradeAccount?.name ?? '',
                  contact: upgradeAccount?.emailOrPhone ?? '',
                })}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-1.5">
              <button
                type="button"
                onClick={() => {
                  setRole('buyer');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors ${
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
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors ${
                  role === 'artisan'
                    ? 'bg-[#8B5E3C] text-white shadow-sm'
                    : 'text-[#6C5E52] hover:text-[#3E342B]'
                }`}
              >
                <Store className="h-3.5 w-3.5" />
                <span>{t('auth.iAmArtisanSeller')}</span>
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {role === 'artisan' && (
              <div className="flex items-center gap-2 border-b border-[#E9DDC8] pb-3 text-xs">
                <button
                  type="button"
                  onClick={() => setArtisanAuthMode('register')}
                  className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                    artisanAuthMode === 'register'
                      ? 'bg-[#3E342B] text-white'
                      : 'bg-[#F7F2E8] text-[#6C5E52] hover:text-[#3E342B]'
                  }`}
                >
                  {t('auth.registerNewWorkshop')}
                </button>
                <button
                  type="button"
                  onClick={() => setArtisanAuthMode('existing')}
                  className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                    artisanAuthMode === 'existing'
                      ? 'bg-[#3E342B] text-white'
                      : 'bg-[#F7F2E8] text-[#6C5E52] hover:text-[#3E342B]'
                  }`}
                >
                  {isUpgradingBuyer ? t('auth.linkExistingStudio') : t('auth.signInExistingStudio')}
                </button>
              </div>
            )}

            {role === 'artisan' && artisanAuthMode === 'existing' ? (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="existing-artisan-select"
                    className="block text-xs font-semibold text-[#3E342B]"
                  >
                    {t('auth.selectRegisteredWorkshop')}
                  </label>
                  <select
                    id="existing-artisan-select"
                    value={selectedExistingArtisanId}
                    onChange={(e) => setSelectedExistingArtisanId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                  >
                    {artisans.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.workshopName} — {a.name} ({a.city}, {a.state})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="login-artisan-contact"
                      className="block text-xs font-semibold text-[#3E342B]"
                    >
                      {t('auth.studioEmailRequired')}
                    </label>
                    <input
                      id="login-artisan-contact"
                      type="text"
                      value={emailOrPhone}
                      onChange={(e) => setEmailOrPhone(e.target.value)}
                      placeholder="atelier@craftmitra.in"
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-artisan-password"
                      className="block text-xs font-semibold text-[#3E342B]"
                    >
                      {t('auth.passwordRequired').replace(' *', '')} {isSupabaseConfigured ? '*' : t('auth.optionalDemo')}
                    </label>
                    <input
                      id="login-artisan-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('auth.studioPasswordPlaceholder')}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-semibold text-[#3E342B]"
                    >
                      {t('auth.fullNameRequired')}
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={role === 'buyer' ? t('auth.buyerNamePlaceholder') : t('auth.artisanNamePlaceholder')}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-contact"
                      className="block text-xs font-semibold text-[#3E342B]"
                    >
                      {t('auth.emailRequired')}
                    </label>
                    <input
                      id="auth-contact"
                      type="email"
                      required
                      value={emailOrPhone}
                      onChange={(e) => setEmailOrPhone(e.target.value)}
                      placeholder={t('auth.emailPlaceholder')}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-[#3E342B]"
                  >
                    {t('auth.passwordRequired').replace(' *', '')} {isSupabaseConfigured ? '*' : t('auth.optionalSandbox')}
                  </label>
                  <div className="relative mt-1">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-[#8C7A6B]" />
                    <input
                      id="auth-password"
                      type="password"
                      required={isSupabaseConfigured}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('auth.passwordMinPlaceholder')}
                      className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2.5 pl-9 pr-3 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                    />
                  </div>
                </div>

                {role === 'artisan' && (
                  <div className="space-y-4 border-t border-[#E9DDC8] pt-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="auth-specialty"
                          className="block text-xs font-semibold text-[#3E342B]"
                        >
                          {t('auth.craftSpecialtyRequired')}
                        </label>
                        <select
                          id="auth-specialty"
                          value={craftSpecialty}
                          onChange={(e) => setCraftSpecialty(e.target.value as CraftCategory)}
                          className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                        >
                          {CRAFT_SPECIALTIES.map((spec) => (
                            <option key={spec} value={spec}>
                              {t(`common.categories.${spec}`, { defaultValue: spec })}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="auth-workshop-name"
                          className="block text-xs font-semibold text-[#3E342B]"
                        >
                          {t('auth.workshopStudioName')}
                        </label>
                        <input
                          id="auth-workshop-name"
                          type="text"
                          value={workshopName}
                          onChange={(e) => setWorkshopName(e.target.value)}
                          placeholder={t('auth.studioNamePlaceholder')}
                          className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="auth-city"
                          className="block text-xs font-semibold text-[#3E342B]"
                        >
                          {t('auth.workshopCityRequired')}
                        </label>
                        <input
                          id="auth-city"
                          type="text"
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Jaipur"
                          className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="auth-state"
                          className="block text-xs font-semibold text-[#3E342B]"
                        >
                          {t('auth.stateRequired')}
                        </label>
                        <input
                          id="auth-state"
                          type="text"
                          required
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          placeholder="Rajasthan"
                          className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="auth-tradition"
                          className="block text-xs font-semibold text-[#3E342B]"
                        >
                          {t('auth.traditionTitle')}
                        </label>
                        <input
                          id="auth-tradition"
                          type="text"
                          value={craftTradition}
                          onChange={(e) => setCraftTradition(e.target.value)}
                          placeholder="Molela Terracotta"
                          className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2.5 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-bio"
                        className="block text-xs font-semibold text-[#3E342B]"
                      >
                        {t('auth.artisanBioRequired')}
                      </label>
                      <textarea
                        id="auth-bio"
                        rows={3}
                        required
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder={t('auth.artisanBioPlaceholder')}
                        className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                      />
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#3E342B]">
                      <input
                        type="checkbox"
                        checked={upcyclesWaste}
                        onChange={(e) => setUpcyclesWaste(e.target.checked)}
                        className="accent-[#8B5E3C]"
                      />
                      <span>{t('auth.upcyclingCheckbox')}</span>
                    </label>
                  </div>
                )}
              </>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#8B5E3C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#744C2F] disabled:opacity-60"
            >
              {submitting
                ? t('auth.unlockingStudio')
                : role === 'buyer'
                  ? t('auth.continueBuyerMarket')
                  : isUpgradingBuyer
                    ? t('auth.unlockSellerPermissionsBtn')
                    : artisanAuthMode === 'existing'
                      ? t('auth.enterSellerStudio')
                      : t('auth.registerAndOpenDashboard')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
