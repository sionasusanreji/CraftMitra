import React, { useState } from 'react';
import { Check, Loader2, Store, X } from 'lucide-react';
import type { ArtisanRegistrationPayload } from '../lib/supabaseAuth';
import type { Artisan, CraftCategory } from '../types/craftmitra';

interface WorkshopSetupFormProps {
  mode?: 'create' | 'edit';
  ownerUserId: string;
  initialMakerName: string;
  existingArtisan?: Artisan;
  onSubmit: (payload: ArtisanRegistrationPayload) => Promise<void>;
  onCancel?: () => void;
}

const CRAFT_CATEGORIES: CraftCategory[] = [
  'Pottery',
  'Paintings & Drawings',
  'Wood & Brass',
  'Textiles',
  'Gifts',
  'Trash into Art',
];

const GALLERY_TYPES: Array<'Rural Workshop' | 'Artisan Collective' | 'Heritage Gallery'> = [
  'Rural Workshop',
  'Artisan Collective',
  'Heritage Gallery',
];

export const WorkshopSetupForm: React.FC<WorkshopSetupFormProps> = ({
  mode = 'create',
  initialMakerName,
  existingArtisan,
  onSubmit,
  onCancel,
}) => {
  const isEdit = mode === 'edit' && Boolean(existingArtisan);

  const [makerName, setMakerName] = useState(
    existingArtisan?.name || initialMakerName || '',
  );
  const [workshopName, setWorkshopName] = useState(
    existingArtisan?.workshopName || '',
  );
  const [craftSpecialty, setCraftSpecialty] = useState<CraftCategory>(
    existingArtisan?.specialties?.[0] || 'Pottery',
  );
  const [craftTradition, setCraftTradition] = useState(
    existingArtisan?.craftTradition || '',
  );
  const [city, setCity] = useState(existingArtisan?.city || '');
  const [stateName, setStateName] = useState(existingArtisan?.state || '');
  const [yearsExperience, setYearsExperience] = useState(
    String(existingArtisan?.yearsExperience ?? 10),
  );
  const [galleryType, setGalleryType] = useState<
    'Rural Workshop' | 'Artisan Collective' | 'Heritage Gallery'
  >(existingArtisan?.galleryType || 'Rural Workshop');
  const [visitingHours, setVisitingHours] = useState(
    existingArtisan?.visitingHours || 'Mon–Sat · 10:00 AM – 6:00 PM',
  );
  const [bio, setBio] = useState(existingArtisan?.bio || '');
  const [upcyclesWaste, setUpcyclesWaste] = useState(
    Boolean(existingArtisan?.upcyclesWaste),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!makerName.trim()) {
      setError('Please enter the primary maker / artisan name.');
      return;
    }
    if (!workshopName.trim()) {
      setError('Please enter your workshop or studio name.');
      return;
    }
    if (!city.trim() || !stateName.trim()) {
      setError('Please enter both City and State for your workshop.');
      return;
    }
    if (isEdit && !craftTradition.trim()) {
      setError('Please enter your regional craft tradition.');
      return;
    }
    if (!bio.trim()) {
      setError('Please enter a short workshop story / bio.');
      return;
    }

    setSubmitting(true);
    try {
      const specialtiesSet = new Set<CraftCategory>([craftSpecialty]);
      if (upcyclesWaste) specialtiesSet.add('Trash into Art');

      await onSubmit({
        name: makerName.trim(),
        workshopName: workshopName.trim(),
        craftSpecialty,
        craftTradition: craftTradition.trim() || `${craftSpecialty} Heritage Studio`,
        city: city.trim(),
        state: stateName.trim(),
        yearsExperience: Math.max(1, Number(yearsExperience) || 5),
        bio: bio.trim(),
        galleryType,
        visitingHours: visitingHours.trim() || 'Mon–Sat · 10:00 AM – 6:00 PM',
        specialties: Array.from(specialtiesSet),
        upcyclesWaste,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save workshop details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#E9DDC8] pb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#8B5E3C]">
              <Store className="h-3.5 w-3.5" />
              {isEdit ? 'Edit Workshop Profile' : 'Workshop Setup Required'}
            </span>
            <h1 className="mt-1 font-display text-2xl font-semibold text-[#3E342B]">
              {isEdit ? 'Update Your Artisan Storefront' : 'Register Your Artisan Workshop'}
            </h1>
            <p className="mt-1 text-sm text-[#6C5E52]">
              {isEdit
                ? 'Keep your maker heritage, visiting hours, and location accurate for buyers.'
                : 'Complete your workshop profile to list crafts, accept 3D custom briefs, and manage orders.'}
            </p>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel workshop setup"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                Maker / Artisan Name *
              </label>
              <input
                type="text"
                value={makerName}
                onChange={(e) => setMakerName(e.target.value)}
                placeholder="e.g., Meera Kumari"
                className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                Workshop / Studio Name *
              </label>
              <input
                type="text"
                value={workshopName}
                onChange={(e) => setWorkshopName(e.target.value)}
                placeholder="e.g., Sanganer Heritage Pottery"
                className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                Primary Craft Specialty *
              </label>
              <select
                value={craftSpecialty}
                onChange={(e) => setCraftSpecialty(e.target.value as CraftCategory)}
                className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
              >
                {CRAFT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                Regional Craft Tradition {isEdit ? '*' : ''}
              </label>
              <input
                type="text"
                value={craftTradition}
                onChange={(e) => setCraftTradition(e.target.value)}
                placeholder="e.g., Jaipur Quartz Blue Pottery"
                className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                City *
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Jaipur"
                className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                State *
              </label>
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="e.g., Rajasthan"
                className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                Studio Type
              </label>
              <select
                value={galleryType}
                onChange={(e) =>
                  setGalleryType(
                    e.target.value as
                      | 'Rural Workshop'
                      | 'Artisan Collective'
                      | 'Heritage Gallery',
                  )
                }
                className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
              >
                {GALLERY_TYPES.map((gt) => (
                  <option key={gt} value={gt}>
                    {gt}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                  Years Experience
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={yearsExperience}
                  onChange={(e) => setYearsExperience(e.target.value)}
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
                  Visiting Hours
                </label>
                <input
                  type="text"
                  value={visitingHours}
                  onChange={(e) => setVisitingHours(e.target.value)}
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3E342B]">
              Workshop Story & Traditional Techniques *
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share your family heritage, raw materials, and hand-finishing process..."
              className="w-full rounded-lg border border-[#DFD3BF] bg-[#FAF6EE] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#DFD3BF] bg-[#FAF6EE] px-4 py-3 text-xs font-medium text-[#3E342B]">
            <input
              type="checkbox"
              checked={upcyclesWaste}
              onChange={(e) => setUpcyclesWaste(e.target.checked)}
              className="h-4 w-4 accent-[#5E5C3E]"
            />
            <span>
              This studio specializes in Trash into Art / reclaimed circular materials
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E9DDC8] pt-4">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={submitting}
                className="rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-sm font-medium text-[#3E342B] hover:bg-[#F7F2E8] disabled:opacity-50"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#8B5E3C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#734C2F] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving Workshop...</span>
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  <span>{isEdit ? 'Save Workshop Profile' : 'Create Workshop & Continue'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
