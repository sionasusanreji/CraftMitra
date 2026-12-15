import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MapPin, PencilLine, Recycle, Sparkles, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Artisan, CraftCategory } from '../types/craftmitra';
import type { ArtisanRegistrationPayload } from '../lib/supabaseAuth';

interface WorkshopSetupFormProps {
  mode?: 'create' | 'edit';
  ownerUserId: string;
  initialMakerName: string;
  existingArtisan?: Artisan;
  onSubmit: (payload: ArtisanRegistrationPayload) => Promise<void>;
  onCancel?: () => void;
}

type GalleryType = 'Rural Workshop' | 'Artisan Collective' | 'Heritage Gallery';

interface WorkshopFormDraft {
  makerName: string;
  workshopName: string;
  craftSpecialty: CraftCategory;
  craftTradition: string;
  city: string;
  stateName: string;
  galleryType: GalleryType;
  yearsExperience: number;
  visitingHours: string;
  bio: string;
  upcyclesWaste: boolean;
}

const CRAFT_CATEGORIES: CraftCategory[] = [
  'Pottery',
  'Paintings & Drawings',
  'Wood & Brass',
  'Textiles',
  'Gifts',
  'Trash into Art',
];

const GALLERY_TYPES: GalleryType[] = [
  'Rural Workshop',
  'Artisan Collective',
  'Heritage Gallery',
];

const DEFAULT_VISITING_HOURS = 'Mon–Sat · 10:00 AM – 6:00 PM';

function getWorkshopDraftStorageKey(
  mode: 'create' | 'edit',
  ownerUserId: string,
  artisanId?: string,
): string {
  if (mode === 'edit' && artisanId) {
    return `craftmitra:workshop-edit-draft:v1:${ownerUserId}:${artisanId}`;
  }
  return `craftmitra:workshop-setup-draft:v1:${ownerUserId}`;
}

function readWorkshopDraft(storageKey: string): Partial<WorkshopFormDraft> | null {
  if (typeof window === 'undefined' || !storageKey) return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const draft: Partial<WorkshopFormDraft> = {};
    if (typeof parsed.makerName === 'string') draft.makerName = parsed.makerName;
    if (typeof parsed.workshopName === 'string') draft.workshopName = parsed.workshopName;
    if (
      typeof parsed.craftSpecialty === 'string' &&
      CRAFT_CATEGORIES.includes(parsed.craftSpecialty as CraftCategory)
    ) {
      draft.craftSpecialty = parsed.craftSpecialty as CraftCategory;
    }
    if (typeof parsed.craftTradition === 'string') draft.craftTradition = parsed.craftTradition;
    if (typeof parsed.city === 'string') draft.city = parsed.city;
    if (typeof parsed.stateName === 'string') draft.stateName = parsed.stateName;
    if (
      typeof parsed.galleryType === 'string' &&
      GALLERY_TYPES.includes(parsed.galleryType as GalleryType)
    ) {
      draft.galleryType = parsed.galleryType as GalleryType;
    }
    if (
      typeof parsed.yearsExperience === 'number' &&
      Number.isFinite(parsed.yearsExperience) &&
      parsed.yearsExperience >= 0 &&
      parsed.yearsExperience <= 100
    ) {
      draft.yearsExperience = parsed.yearsExperience;
    }
    if (typeof parsed.visitingHours === 'string') draft.visitingHours = parsed.visitingHours;
    if (typeof parsed.bio === 'string') draft.bio = parsed.bio;
    if (typeof parsed.upcyclesWaste === 'boolean') draft.upcyclesWaste = parsed.upcyclesWaste;

    return draft;
  } catch {
    return null;
  }
}

function writeWorkshopDraft(storageKey: string, draft: WorkshopFormDraft): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // Ignore storage quota or private browsing failures
  }
}

function clearWorkshopDraft(storageKey: string): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Ignore storage access failures
  }
}

function resolveInitialPrimaryCraft(artisan?: Artisan): CraftCategory {
  const first = artisan?.specialties?.[0];
  if (first && CRAFT_CATEGORIES.includes(first)) {
    return first;
  }
  return 'Pottery';
}

export const WorkshopSetupForm: React.FC<WorkshopSetupFormProps> = ({
  mode = 'create',
  ownerUserId,
  initialMakerName,
  existingArtisan,
  onSubmit,
  onCancel,
}) => {
  const { t } = useTranslation();
  const isEditMode = mode === 'edit' && Boolean(existingArtisan);
  const storageKey = ownerUserId
    ? getWorkshopDraftStorageKey(isEditMode ? 'edit' : 'create', ownerUserId, existingArtisan?.id)
    : '';

  const [initialDraft] = useState<Partial<WorkshopFormDraft> | null>(() =>
    storageKey ? readWorkshopDraft(storageKey) : null,
  );

  const defaultMakerName = existingArtisan?.name ?? initialMakerName;
  const defaultWorkshopName = existingArtisan?.workshopName ?? '';
  const defaultSpecialty = resolveInitialPrimaryCraft(existingArtisan);
  const defaultTradition = existingArtisan?.craftTradition ?? '';
  const defaultCity = existingArtisan?.city ?? '';
  const defaultStateName = existingArtisan?.state ?? '';
  const defaultGalleryType: GalleryType = existingArtisan?.galleryType ?? 'Rural Workshop';
  const defaultYears = existingArtisan?.yearsExperience ?? 5;
  const defaultVisitingHours = existingArtisan?.visitingHours || DEFAULT_VISITING_HOURS;
  const defaultBio = existingArtisan?.bio ?? '';
  const defaultUpcycles = existingArtisan?.upcyclesWaste ?? false;

  const [makerName, setMakerName] = useState(
    () => initialDraft?.makerName ?? defaultMakerName,
  );
  const [workshopName, setWorkshopName] = useState(
    () => initialDraft?.workshopName ?? defaultWorkshopName,
  );
  const [craftSpecialty, setCraftSpecialty] = useState<CraftCategory>(
    () => initialDraft?.craftSpecialty ?? defaultSpecialty,
  );
  const [craftTradition, setCraftTradition] = useState(
    () => initialDraft?.craftTradition ?? defaultTradition,
  );
  const [city, setCity] = useState(() => initialDraft?.city ?? defaultCity);
  const [stateName, setStateName] = useState(() => initialDraft?.stateName ?? defaultStateName);
  const [galleryType, setGalleryType] = useState<GalleryType>(
    () => initialDraft?.galleryType ?? defaultGalleryType,
  );
  const [yearsExperience, setYearsExperience] = useState<number>(
    () => initialDraft?.yearsExperience ?? defaultYears,
  );
  const [visitingHours, setVisitingHours] = useState(
    () => initialDraft?.visitingHours ?? defaultVisitingHours,
  );
  const [bio, setBio] = useState(() => initialDraft?.bio ?? defaultBio);
  const [upcyclesWaste, setUpcyclesWaste] = useState(
    () => initialDraft?.upcyclesWaste ?? defaultUpcycles,
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const makerEditedRef = useRef(
    Boolean(initialDraft?.makerName !== undefined || isEditMode),
  );

  // Fill makerName only if profile name arrives asynchronously before any user edit/draft
  useEffect(() => {
    if (!makerEditedRef.current && initialMakerName) {
      setMakerName(initialMakerName);
    }
  }, [initialMakerName]);

  // Persist user-scoped draft (non-sensitive workshop fields only) to sessionStorage
  useEffect(() => {
    if (!storageKey) return;
    writeWorkshopDraft(storageKey, {
      makerName,
      workshopName,
      craftSpecialty,
      craftTradition,
      city,
      stateName,
      galleryType,
      yearsExperience,
      visitingHours,
      bio,
      upcyclesWaste,
    });
  }, [
    storageKey,
    makerName,
    workshopName,
    craftSpecialty,
    craftTradition,
    city,
    stateName,
    galleryType,
    yearsExperience,
    visitingHours,
    bio,
    upcyclesWaste,
  ]);

  const handleCancelSetup = () => {
    if (submitting) return;
    clearWorkshopDraft(storageKey);
    makerEditedRef.current = isEditMode;
    setMakerName(defaultMakerName);
    setWorkshopName(defaultWorkshopName);
    setCraftSpecialty(defaultSpecialty);
    setCraftTradition(defaultTradition);
    setCity(defaultCity);
    setStateName(defaultStateName);
    setGalleryType(defaultGalleryType);
    setYearsExperience(defaultYears);
    setVisitingHours(defaultVisitingHours);
    setBio(defaultBio);
    setUpcyclesWaste(defaultUpcycles);
    setError(null);
    onCancel?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedMaker = makerName.trim();
    const trimmedWorkshop = workshopName.trim();
    const trimmedTradition = craftTradition.trim();
    const trimmedCity = city.trim();
    const trimmedState = stateName.trim();
    const trimmedBio = bio.trim();

    if (!trimmedMaker) {
      setError(t('dashboard.workshopForm.errors.makerRequired'));
      return;
    }
    if (!trimmedWorkshop) {
      setError(t('dashboard.workshopForm.errors.workshopRequired'));
      return;
    }
    if (!trimmedTradition) {
      setError(t('dashboard.workshopForm.errors.traditionRequired'));
      return;
    }
    if (!trimmedCity || !trimmedState) {
      setError(t('dashboard.workshopForm.errors.cityStateRequired'));
      return;
    }
    if (trimmedBio.length < 15) {
      setError(t('dashboard.workshopForm.errors.storyMinLength'));
      return;
    }
    if (Number.isNaN(yearsExperience) || yearsExperience < 0 || yearsExperience > 100) {
      setError(t('dashboard.workshopForm.errors.experienceRange'));
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedMaker,
        workshopName: trimmedWorkshop,
        craftSpecialty,
        craftTradition: trimmedTradition,
        city: trimmedCity,
        state: trimmedState,
        galleryType,
        yearsExperience: Math.round(yearsExperience),
        visitingHours: visitingHours.trim() || DEFAULT_VISITING_HOURS,
        bio: trimmedBio,
        specialties: [craftSpecialty],
        upcyclesWaste: upcyclesWaste || craftSpecialty === 'Trash into Art',
      });
      clearWorkshopDraft(storageKey);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save your workshop right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="overflow-hidden rounded-2xl border border-[#DFD3BF] bg-white shadow-sm">
        {/* Header */}
        <div className="border-b border-[#E9DDC8] bg-[#FAF6F0] px-6 py-6 sm:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#DFD3BF] bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#5E5C3E]">
            {isEditMode ? (
              <>
                <PencilLine className="h-3.5 w-3.5 text-[#8B5E3C]" />
                <span>{t('dashboard.workshopForm.editBadge')}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 text-[#8B5E3C]" />
                <span>{t('dashboard.workshopForm.createBadge')}</span>
              </>
            )}
          </div>
          <h1 className="mt-3 font-display text-2xl font-semibold text-[#3E342B] sm:text-3xl">
            {isEditMode ? t('dashboard.workshopForm.editHeading') : t('dashboard.workshopForm.createHeading')}
          </h1>
          <p className="mt-1.5 text-sm text-[#6C5E52]">
            {isEditMode
              ? t('dashboard.workshopForm.editSub')
              : t('dashboard.workshopForm.createSub')}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5 p-6 sm:p-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="setup-maker-name"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('dashboard.workshopForm.makerNameRequired')}
              </label>
              <input
                id="setup-maker-name"
                type="text"
                required
                maxLength={120}
                value={makerName}
                onChange={(e) => {
                  makerEditedRef.current = true;
                  setMakerName(e.target.value);
                }}
                placeholder="E.g. Kavita Kumhari"
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="setup-workshop-name"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('dashboard.workshopForm.workshopNameRequired')}
              </label>
              <input
                id="setup-workshop-name"
                type="text"
                required
                maxLength={120}
                value={workshopName}
                onChange={(e) => setWorkshopName(e.target.value)}
                placeholder="E.g. Terracotta Heritage Karkhana"
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="setup-craft-category"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('dashboard.workshopForm.primaryCategoryRequired')}
              </label>
              <select
                id="setup-craft-category"
                value={craftSpecialty}
                onChange={(e) => {
                  const next = e.target.value as CraftCategory;
                  setCraftSpecialty(next);
                  if (next === 'Trash into Art') {
                    setUpcyclesWaste(true);
                  }
                }}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              >
                {CRAFT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {t(`common.categories.${cat}`, { defaultValue: cat })}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="setup-craft-tradition"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('dashboard.workshopForm.craftTraditionRequired')}
              </label>
              <input
                id="setup-craft-tradition"
                type="text"
                required
                maxLength={120}
                value={craftTradition}
                onChange={(e) => setCraftTradition(e.target.value)}
                placeholder="E.g. Molela Terracotta Relief"
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="setup-city"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('dashboard.workshopForm.cityRequired')}
              </label>
              <div className="relative mt-1">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A7B6D]" />
                <input
                  id="setup-city"
                  type="text"
                  required
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="E.g. Jaipur"
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2 pl-9 pr-3 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-state"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('dashboard.workshopForm.stateRequired')}
              </label>
              <input
                id="setup-state"
                type="text"
                required
                maxLength={80}
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="E.g. Rajasthan"
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="setup-gallery-type"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('dashboard.workshopForm.settingRequired')}
              </label>
              <select
                id="setup-gallery-type"
                value={galleryType}
                onChange={(e) => setGalleryType(e.target.value as GalleryType)}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              >
                {GALLERY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`common.galleryTypes.${type}`, { defaultValue: type })}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="setup-experience"
                className="block text-xs font-semibold text-[#3E342B]"
              >
                {t('dashboard.workshopForm.experienceRequired')}
              </label>
              <input
                id="setup-experience"
                type="number"
                required
                min={0}
                max={100}
                value={yearsExperience}
                onChange={(e) => setYearsExperience(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 font-mono text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="setup-visiting-hours"
              className="block text-xs font-semibold text-[#3E342B]"
            >
              {t('dashboard.workshopForm.visitingHoursLabel')}
            </label>
            <input
              id="setup-visiting-hours"
              type="text"
              maxLength={120}
              value={visitingHours}
              onChange={(e) => setVisitingHours(e.target.value)}
              placeholder={DEFAULT_VISITING_HOURS}
              className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setup-bio"
              className="block text-xs font-semibold text-[#3E342B]"
            >
              {t('dashboard.workshopForm.storyRequired')}
            </label>
            <textarea
              id="setup-bio"
              rows={4}
              required
              maxLength={2000}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t('dashboard.workshopForm.storyPlaceholder')}
              className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#6C5E52]">
              {t('dashboard.workshopForm.storyHint')}
            </p>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#DFD3BF] bg-[#FAF6F0] px-4 py-3 text-xs font-medium text-[#3E342B]">
            <input
              type="checkbox"
              checked={upcyclesWaste}
              onChange={(e) => setUpcyclesWaste(e.target.checked)}
              className="h-4 w-4 accent-[#5E5C3E]"
            />
            <Recycle className="h-4 w-4 shrink-0 text-[#5E5C3E]" />
            <span>
              {t('dashboard.workshopForm.upcyclesCheckbox')}
            </span>
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E9DDC8] pt-4">
            <div className="flex items-center gap-2 text-xs text-[#6C5E52]">
              <CheckCircle2 className="h-4 w-4 text-[#5E5C3E]" />
              <span>
                {isEditMode
                  ? t('dashboard.workshopForm.editPreserveNote')
                  : t('dashboard.workshopForm.createLinkNote')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={handleCancelSetup}
                className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-2.5 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8] disabled:opacity-60"
              >
                {isEditMode ? t('common.backToDashboard') : t('common.cancel')}
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8B5E3C] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#744C2F] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {isEditMode
                        ? t('dashboard.workshopForm.savingChanges')
                        : t('dashboard.workshopForm.creatingWorkshop')}
                    </span>
                  </>
                ) : (
                  <>
                    <Store className="h-4 w-4" />
                    <span>
                      {isEditMode
                        ? t('dashboard.workshopForm.saveChangesBtn')
                        : t('dashboard.workshopForm.completeSetupBtn')}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
