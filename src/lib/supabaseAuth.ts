import { supabase, isSupabaseConfigured } from './supabase';
import { INDIAN_CITY_COORDS } from '../data/seedData';
import type { Artisan, CraftCategory, SupportedLanguage, UserSession } from '../types/craftmitra';

const VALID_LANGUAGES = new Set<SupportedLanguage>(['en', 'hi', 'kn', 'ml', 'ta', 'te', 'bn']);

function normalizePreferredLanguage(raw: unknown): SupportedLanguage | undefined {
  if (typeof raw !== 'string') return undefined;
  const code = raw.trim().toLowerCase() as SupportedLanguage;
  return VALID_LANGUAGES.has(code) ? code : undefined;
}
import type { ArtisanRow, ProfileRow } from '../types/database';

interface SupabaseQueryErrorInfo {
  code?: string;
  message: string;
  details?: string | null;
  hint?: string | null;
}

function formatSupabaseErr(err: SupabaseQueryErrorInfo): string {
  const codePart = err.code ? `[${err.code}] ` : '';
  const detailPart = err.details ? ` (${err.details})` : '';
  return `${codePart}${err.message}${detailPart}`;
}

/**
 * Maps a snake_case PostgreSQL row from the artisans table into the
 * camelCase Artisan domain object used by the CraftMitra UI.
 */
export function mapArtisanRowToArtisan(row: ArtisanRow): Artisan {
  return {
    id: row.id,
    name: row.name,
    workshopName: row.workshop_name,
    craftTradition: row.craft_tradition,
    city: row.city,
    state: row.state,
    lat: Number(row.lat) || 26.9124,
    lng: Number(row.lng) || 75.7873,
    yearsExperience: row.years_experience ?? 8,
    bio: row.bio,
    galleryType: row.gallery_type || 'Rural Workshop',
    visitingHours: row.visiting_hours || 'Mon–Sat · 10:00 AM – 6:00 PM',
    specialties:
      Array.isArray(row.specialties) && row.specialties.length > 0
        ? (row.specialties as CraftCategory[])
        : ['Pottery'],
    portraitKey: row.portrait_key || 'artisan-potter',
    portraitUrl: row.portrait_url ?? undefined,
    upcyclesWaste: Boolean(row.upcycles_waste),
    verifiedDirect: Boolean(row.verified_direct),
  };
}

async function fetchOwnedArtisanRow(
  userId: string,
  expectedArtisanId?: string,
): Promise<{ artisan: Artisan | null; error: SupabaseQueryErrorInfo | null }> {
  if (!supabase) {
    return { artisan: null, error: null };
  }

  const { data: rows, error: ownerErr } = await supabase
    .from('artisans')
    .select('*')
    .eq('owner_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1);

  if (ownerErr) {
    console.error('[CraftMitra Auth] SELECT artisans by owner_user_id failed:', {
      code: ownerErr.code,
      message: ownerErr.message,
      details: ownerErr.details,
      hint: ownerErr.hint,
      userId,
    });
    return { artisan: null, error: ownerErr };
  }

  if (rows && rows.length > 0) {
    return { artisan: mapArtisanRowToArtisan(rows[0] as ArtisanRow), error: null };
  }

  if (expectedArtisanId) {
    const { data: byIdRows, error: byIdErr } = await supabase
      .from('artisans')
      .select('*')
      .eq('id', expectedArtisanId)
      .limit(1);

    if (byIdErr) {
      console.error('[CraftMitra Auth] SELECT artisans by id failed:', {
        code: byIdErr.code,
        message: byIdErr.message,
        details: byIdErr.details,
        hint: byIdErr.hint,
        expectedArtisanId,
      });
      return { artisan: null, error: byIdErr };
    }

    if (byIdRows && byIdRows.length > 0) {
      const candidate = byIdRows[0] as ArtisanRow;
      if (candidate.owner_user_id === userId) {
        return { artisan: mapArtisanRowToArtisan(candidate), error: null };
      }
      return {
        artisan: null,
        error: {
          code: 'OWNER_MISMATCH',
          message: `Workshop ${expectedArtisanId} belongs to a different owner account.`,
        },
      };
    }
  }

  return { artisan: null, error: null };
}

/**
 * Builds a normalized UserSession from Auth user + optional profile + optional artisan.
 */
export function buildUserSession(
  user: { id: string; email?: string | null; user_metadata?: Record<string, any> },
  profile?: ProfileRow | null,
  artisan?: Artisan | null,
): UserSession {
  const metadata = user.user_metadata || {};
  const hasSellerAccess = Boolean(
    profile?.has_seller_access ||
      profile?.role === 'artisan' ||
      artisan ||
      (!profile && metadata.role === 'artisan'),
  );
  const displayName =
    profile?.full_name?.trim() ||
    metadata.full_name?.trim() ||
    artisan?.name?.trim() ||
    (user.email ? user.email.split('@')[0] : 'Craft Patron');

  return {
    id: user.id,
    name: displayName,
    emailOrPhone: profile?.phone?.trim() || profile?.email?.trim() || user.email || '',
    hasBuyerAccess: true,
    hasSellerAccess,
    activeMode: hasSellerAccess ? 'artisan' : 'buyer',
    artisanId: artisan?.id,
    phone: profile?.phone?.trim() || undefined,
    defaultAddress: profile?.default_address?.trim() || undefined,
    defaultCity: profile?.default_city?.trim() || undefined,
    defaultPincode: profile?.default_pincode?.trim() || undefined,
    preferredLanguage: normalizePreferredLanguage(metadata.preferred_language),
  };
}

/**
 * Queries the profiles and artisans tables for a given user ID.
 */
export async function getUserProfileAndArtisan(userId: string): Promise<{
  profile: ProfileRow | null;
  artisan: Artisan | null;
  error: Error | null;
  profileError: Error | null;
}> {
  if (!supabase) {
    return { profile: null, artisan: null, error: null, profileError: null };
  }

  try {
    // 1. Fetch user profile
    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profileErr) {
      console.warn('[CraftMitra Auth] Failed to fetch profile row:', {
        code: profileErr.code,
        message: profileErr.message,
        details: profileErr.details,
      });
    }

    const profile: ProfileRow | null = profileData;

    // 2. Always check whether this user owns an artisan workshop in public.artisans
    const owned = await fetchOwnedArtisanRow(userId);
    const artisan = owned.artisan;
    const artisanLookupErr = owned.error;

    return {
      profile,
      artisan,
      error: artisanLookupErr ? new Error(formatSupabaseErr(artisanLookupErr)) : null,
      profileError: profileErr ? new Error(formatSupabaseErr(profileErr)) : null,
    };
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    return { profile: null, artisan: null, error, profileError: error };
  }
}

/**
 * Hydrates the user session on application mount from the persisted Supabase session.
 */
export async function hydrateUserSession(): Promise<UserSession | null> {
  if (!supabase || !isSupabaseConfigured) {
    return null;
  }

  try {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error || !session?.user) {
      return null;
    }

    const { profile, artisan } = await getUserProfileAndArtisan(session.user.id);
    return buildUserSession(session.user, profile, artisan);
  } catch (err) {
    console.warn('[CraftMitra Auth] Error hydrating active session:', err);
    return null;
  }
}

/**
 * Subscribes to real-time auth state changes and resolves profile + artisan details.
 */
export function subscribeToAuthChanges(
  onSessionChange: (session: UserSession | null, event?: string) => void,
): { unsubscribe: () => void } {
  if (!supabase || !isSupabaseConfigured) {
    return { unsubscribe: () => {} };
  }

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    // Run asynchronously outside callback tick to prevent Supabase internal lock contention
    setTimeout(async () => {
      try {
        if (event === 'SIGNED_OUT' || !session?.user) {
          onSessionChange(null, event);
          return;
        }

        if (
          event === 'SIGNED_IN' ||
          event === 'INITIAL_SESSION' ||
          event === 'USER_UPDATED'
        ) {
          const { profile, artisan } = await getUserProfileAndArtisan(session.user.id);
          const userSession = buildUserSession(session.user, profile, artisan);
          onSessionChange(userSession, event);
        }
      } catch (err) {
        console.warn('[CraftMitra Auth] Auth state change resolution error:', err);
        onSessionChange(session?.user ? buildUserSession(session.user, null, null) : null, event);
      }
    }, 0);
  });

  return {
    unsubscribe: () => subscription.unsubscribe(),
  };
}

/**
 * Signs in an existing user with email and password.
 */
export async function supabaseSignIn(credentials: {
  email: string;
  password: string;
}): Promise<{ session: UserSession | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { session: null, error: 'SUPABASE_NOT_CONFIGURED' };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email.trim(),
      password: credentials.password,
    });

    if (error) {
      return { session: null, error: error.message };
    }

    if (!data.user) {
      return { session: null, error: 'Sign in succeeded but user object was not returned.' };
    }

    let { profile, artisan, profileError } = await getUserProfileAndArtisan(data.user.id);

    // Auto-create basic buyer profile ONLY when no profile row exists (never overwrite/insert if SELECT failed)
    if (!profile && !profileError) {
      const defaultName = data.user.user_metadata?.full_name || credentials.email.split('@')[0];
      const { data: newProfile, error: insertErr } = await supabase
        .from('profiles')
        .insert({
          id: data.user.id,
          full_name: defaultName,
          email: data.user.email,
          role: 'buyer',
          has_seller_access: false,
        })
        .select()
        .maybeSingle();

      if (!insertErr && newProfile) {
        profile = newProfile as ProfileRow;
      } else {
        const refreshed = await getUserProfileAndArtisan(data.user.id);
        profile = refreshed.profile;
        artisan = refreshed.artisan ?? artisan;
      }
    }

    const session = buildUserSession(data.user, profile, artisan);
    return { session, error: null };
  } catch (err) {
    return {
      session: null,
      error: err instanceof Error ? err.message : 'Unexpected authentication error occurred.',
    };
  }
}

export interface ArtisanRegistrationPayload {
  name?: string;
  workshopName: string;
  craftSpecialty: CraftCategory;
  craftTradition?: string;
  city?: string;
  state?: string;
  lat?: number;
  lng?: number;
  yearsExperience?: number;
  bio?: string;
  galleryType?: 'Rural Workshop' | 'Artisan Collective' | 'Heritage Gallery';
  visitingHours?: string;
  specialties?: CraftCategory[];
  portraitKey?: string;
  upcyclesWaste?: boolean;
}

export interface WorkshopSetupResult {
  artisan: Artisan | null;
  session: UserSession | null;
  alreadyExists?: boolean;
  error: string | null;
}

const EXTENDED_INDIAN_CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  jaipur: INDIAN_CITY_COORDS.Jaipur,
  delhi: INDIAN_CITY_COORDS.Delhi,
  'new delhi': INDIAN_CITY_COORDS.Delhi,
  mumbai: INDIAN_CITY_COORDS.Mumbai,
  bengaluru: INDIAN_CITY_COORDS.Bengaluru,
  bangalore: INDIAN_CITY_COORDS.Bengaluru,
  ahmedabad: INDIAN_CITY_COORDS.Ahmedabad,
  kochi: INDIAN_CITY_COORDS.Kochi,
  kolkata: INDIAN_CITY_COORDS.Kolkata,
  bhubaneswar: INDIAN_CITY_COORDS.Bhubaneswar,
  patna: INDIAN_CITY_COORDS.Patna,
  varanasi: { lat: 25.3176, lng: 82.9739 },
  jodhpur: { lat: 26.2389, lng: 73.0243 },
  udaipur: { lat: 24.5854, lng: 73.7125 },
  kondagaon: { lat: 19.5919, lng: 81.6637 },
  madhubani: { lat: 26.3484, lng: 86.0712 },
  channapatna: { lat: 12.6518, lng: 77.2066 },
  moradabad: { lat: 28.8386, lng: 78.7733 },
  srinagar: { lat: 34.0837, lng: 74.7973 },
  bhuj: { lat: 23.242, lng: 69.6669 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  pune: { lat: 18.5204, lng: 73.8567 },
  lucknow: { lat: 26.8467, lng: 80.9462 },
  bhopal: { lat: 23.2599, lng: 77.4126 },
};

function resolveCityCoordinates(city?: string): { lat: number; lng: number } {
  const normalized = city?.trim().toLowerCase() || '';
  if (normalized && EXTENDED_INDIAN_CITY_COORDS[normalized]) {
    return EXTENDED_INDIAN_CITY_COORDS[normalized];
  }
  return { lat: 26.9124, lng: 75.7873 };
}

export function resolvePortraitKeyForCraft(category: CraftCategory): string {
  switch (category) {
    case 'Wood & Brass':
      return 'artisan-metalsmith';
    case 'Textiles':
      return 'artisan-weaver';
    case 'Paintings & Drawings':
      return 'artisan-madhubani';
    case 'Trash into Art':
      return 'artisan-upcycler';
    default:
      return 'artisan-potter';
  }
}

export interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: 'buyer' | 'artisan';
  artisanDetails?: ArtisanRegistrationPayload;
}

/**
 * Signs up a new user (buyer or artisan) and inserts corresponding profiles and artisans rows.
 */
export async function supabaseSignUp(
  params: SignUpParams,
): Promise<{ session: UserSession | null; error: string | null; emailConfirmationRequired?: boolean }> {
  if (!supabase || !isSupabaseConfigured) {
    return { session: null, error: 'SUPABASE_NOT_CONFIGURED' };
  }

  try {
    const isArtisan = params.role === 'artisan';

    const userMetadata: Record<string, any> = {
      full_name: params.fullName.trim(),
      role: params.role,
      phone: params.phone?.trim() || null,
    };

    if (isArtisan && params.artisanDetails) {
      const details = params.artisanDetails;
      userMetadata.workshop_name = details.workshopName.trim();
      userMetadata.craft_specialty = details.craftSpecialty;
      userMetadata.craft_tradition =
        details.craftTradition?.trim() || `${details.craftSpecialty} Heritage Studio`;
      userMetadata.city = details.city?.trim() || 'Jaipur';
      userMetadata.state = details.state?.trim() || 'Rajasthan';
      userMetadata.bio = details.bio?.trim();
      userMetadata.years_experience = details.yearsExperience ?? 8;
      userMetadata.specialties = details.specialties || [details.craftSpecialty];
      userMetadata.portrait_key = details.portraitKey || 'artisan-potter';
      userMetadata.upcycles_waste = Boolean(details.upcyclesWaste);
    }

    const { data, error } = await supabase.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: userMetadata,
      },
    });

    if (error) {
      return { session: null, error: error.message };
    }

    const user = data.user;
    if (!user) {
      return { session: null, error: 'User registration failed to return user data.' };
    }

    // In Supabase, if an email already exists and email confirmation is on,
    // signUp returns a user with identities: [] to prevent email enumeration.
    if (user && Array.isArray(user.identities) && user.identities.length === 0) {
      return {
        session: null,
        error: 'An account with this email address already exists. Please sign in instead.',
      };
    }

    // Check if email confirmation is required (no session returned)
    if (!data.session) {
      return {
        session: null,
        error: null,
        emailConfirmationRequired: true,
      };
    }

    // When session is immediately active (email confirmation disabled in Supabase),
    // retrieve the profile and artisan workshop created atomically by handle_new_user().
    let { profile: createdProfile, artisan: artisanObj } = await getUserProfileAndArtisan(user.id);

    if (!createdProfile) {
      console.warn(
        '[CraftMitra Auth] Profile row missing after signUp. Ensure handle_new_user trigger from supabase/schema.sql is installed.',
      );
      if (!isArtisan) {
        const { data: fallbackProfile } = await supabase
          .from('profiles')
          .insert({
            id: user.id,
            full_name: params.fullName.trim(),
            email: params.email.trim(),
            phone: params.phone?.trim() || null,
            role: 'buyer',
            has_seller_access: false,
          })
          .select()
          .maybeSingle();
        createdProfile = fallbackProfile as ProfileRow | null;
      } else {
        return {
          session: null,
          error:
            'Unable to finish initializing your artisan profile right now. Please try signing in or contact support if the issue persists.',
        };
      }
    }

    if (isArtisan && createdProfile?.has_seller_access && !artisanObj && params.artisanDetails) {
      const { session: upgradedSession, error: rpcErr } = await supabaseUpgradeToArtisan(
        buildUserSession(user, createdProfile, null),
        params.artisanDetails,
      );
      if (rpcErr) {
        console.warn('[CraftMitra Auth] Workshop hydration notice:', rpcErr);
      } else if (upgradedSession) {
        return { session: upgradedSession, error: null };
      }
    }

    const session = buildUserSession(user, createdProfile, artisanObj);
    return { session, error: null };
  } catch (err) {
    return {
      session: null,
      error: err instanceof Error ? err.message : 'Registration failed due to an unexpected error.',
    };
  }
}

/**
 * Upgrades an authenticated buyer into an artisan via the controlled `upgrade_to_artisan` RPC.
 */
export async function supabaseUpgradeToArtisan(
  currentSession: UserSession,
  artisanDetails: ArtisanRegistrationPayload,
): Promise<{ session: UserSession | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { session: null, error: 'SUPABASE_NOT_CONFIGURED' };
  }

  try {
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return { session: null, error: 'Please sign in before upgrading your account to an artisan workshop.' };
    }

    const coords =
      artisanDetails.lat !== undefined && artisanDetails.lng !== undefined
        ? { lat: artisanDetails.lat, lng: artisanDetails.lng }
        : resolveCityCoordinates(artisanDetails.city);

    const workshopPayload = {
      name: artisanDetails.name?.trim() || currentSession.name,
      workshop_name: artisanDetails.workshopName.trim(),
      craft_specialty: artisanDetails.craftSpecialty,
      craft_tradition:
        artisanDetails.craftTradition?.trim() ||
        `${artisanDetails.craftSpecialty} Heritage Studio`,
      city: artisanDetails.city?.trim() || 'Jaipur',
      state: artisanDetails.state?.trim() || 'Rajasthan',
      lat: coords.lat,
      lng: coords.lng,
      years_experience: artisanDetails.yearsExperience ?? 8,
      bio:
        artisanDetails.bio?.trim() ||
        `Direct-from-maker ${artisanDetails.craftSpecialty.toLowerCase()} workshop founded by ${artisanDetails.name?.trim() || currentSession.name}.`,
      gallery_type: artisanDetails.galleryType || 'Rural Workshop',
      visiting_hours: artisanDetails.visitingHours?.trim() || 'Mon–Sat · 10:00 AM – 6:00 PM',
      specialties: artisanDetails.specialties || [artisanDetails.craftSpecialty],
      portrait_key:
        artisanDetails.portraitKey || resolvePortraitKeyForCraft(artisanDetails.craftSpecialty),
      upcycles_waste: Boolean(artisanDetails.upcyclesWaste),
    };

    const { data: rpcData, error: rpcErr } = await supabase.rpc('upgrade_to_artisan', {
      _workshop: workshopPayload,
    });

    if (rpcErr) {
      console.warn('[CraftMitra Auth] upgrade_to_artisan RPC error:', rpcErr.message);
      const isMissingMigration =
        rpcErr.code === 'PGRST202' ||
        rpcErr.code === '42883' ||
        rpcErr.message.includes('upgrade_to_artisan');

      if (isMissingMigration) {
        return {
          session: null,
          error: 'Workshop activation service is temporarily unavailable. Please try again shortly.',
        };
      }
      return { session: null, error: rpcErr.message };
    }

    const { profile, artisan } = await getUserProfileAndArtisan(user.id);
    const rpcArtisanId =
      rpcData && typeof rpcData === 'object' && 'artisan_id' in rpcData
        ? String((rpcData as { artisan_id: string }).artisan_id)
        : undefined;

    const baseSession = buildUserSession(user, profile, artisan);
    const nextSession: UserSession = {
      ...baseSession,
      hasSellerAccess: profile?.has_seller_access ?? true,
      activeMode: 'artisan',
      artisanId: artisan?.id || rpcArtisanId || baseSession.artisanId,
    };

    return { session: nextSession, error: null };
  } catch (err) {
    return {
      session: null,
      error: err instanceof Error ? err.message : 'Failed to upgrade account.',
    };
  }
}

/**
 * Creates or links the authenticated artisan's workshop record in `public.artisans`.
 * Prevents duplicate workshops and supports both `upgrade_to_artisan` RPC and RLS-guarded direct insert.
 */
export async function createArtisanWorkshop(
  workshopDetails: ArtisanRegistrationPayload,
): Promise<WorkshopSetupResult> {
  if (!supabase || !isSupabaseConfigured) {
    return {
      artisan: null,
      session: null,
      error: 'Supabase is not configured.',
    };
  }

  try {
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return {
        artisan: null,
        session: null,
        error: 'Your session has expired. Please sign in again to complete workshop registration.',
      };
    }

    // 1. Prevent duplicate workshops if registration/submission is retried
    const { artisan: existingArtisan, error: existingErr } = await fetchOwnedArtisanRow(user.id);
    const { data: profileData, error: profileReadErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (profileReadErr) {
      console.warn('[CraftMitra Auth] Profile read failed during workshop setup:', {
        code: profileReadErr.code,
        message: profileReadErr.message,
        details: profileReadErr.details,
      });
    }

    const currentProfile = (profileData as ProfileRow | null) ?? null;

    if (existingArtisan) {
      return {
        artisan: existingArtisan,
        session: buildUserSession(user, currentProfile, existingArtisan),
        alreadyExists: true,
        error: null,
      };
    }

    if (existingErr) {
      return {
        artisan: null,
        session: null,
        error: `Unable to check existing workshop record: ${formatSupabaseErr(existingErr)}`,
      };
    }

    const workshopName = workshopDetails.workshopName.trim();
    const city = workshopDetails.city?.trim() || '';
    const state = workshopDetails.state?.trim() || '';
    const bio = workshopDetails.bio?.trim() || '';

    if (!workshopName || !city || !state || !bio) {
      return {
        artisan: null,
        session: null,
        error: 'Please complete your Workshop Name, City, State, and Workshop Description.',
      };
    }

    let ensuredProfile = currentProfile;
    if (!ensuredProfile) {
      const fallbackName =
        workshopDetails.name?.trim() ||
        user.user_metadata?.full_name ||
        (user.email ? user.email.split('@')[0] : 'CraftMitra Artisan');
      const { data: insertedProfile, error: profileInsertErr } = await supabase
        .from('profiles')
        .insert({
          id: user.id,
          full_name: fallbackName,
          email: user.email || null,
          role: 'buyer',
          has_seller_access: false,
        })
        .select('*')
        .maybeSingle();
      if (profileInsertErr) {
        console.warn('[CraftMitra Auth] Profile fallback insert failed:', {
          code: profileInsertErr.code,
          message: profileInsertErr.message,
        });
      }
      ensuredProfile = (insertedProfile as ProfileRow | null) ?? null;
    }

    const resolvedName =
      workshopDetails.name?.trim() ||
      ensuredProfile?.full_name?.trim() ||
      user.user_metadata?.full_name?.trim() ||
      'CraftMitra Artisan';
    const craftSpecialty = workshopDetails.craftSpecialty;
    const craftTradition =
      workshopDetails.craftTradition?.trim() || `${craftSpecialty} Heritage Studio`;
    const galleryType = workshopDetails.galleryType || 'Rural Workshop';
    const visitingHours =
      workshopDetails.visitingHours?.trim() || 'Mon–Sat · 10:00 AM – 6:00 PM';
    const yearsExperience = Math.min(
      100,
      Math.max(0, Math.round(Number(workshopDetails.yearsExperience ?? 5) || 0)),
    );
    const upcyclesWaste = Boolean(
      workshopDetails.upcyclesWaste || craftSpecialty === 'Trash into Art',
    );
    const specialties = Array.from(
      new Set([
        ...(workshopDetails.specialties?.length ? workshopDetails.specialties : [craftSpecialty]),
        ...(upcyclesWaste ? (['Trash into Art'] as CraftCategory[]) : []),
      ]),
    );
    const portraitKey =
      workshopDetails.portraitKey || resolvePortraitKeyForCraft(craftSpecialty);
    const coords =
      workshopDetails.lat !== undefined && workshopDetails.lng !== undefined
        ? { lat: workshopDetails.lat, lng: workshopDetails.lng }
        : resolveCityCoordinates(city);

    const directInsertPayload = {
      owner_user_id: user.id,
      name: resolvedName,
      workshop_name: workshopName,
      craft_tradition: craftTradition,
      city,
      state,
      lat: coords.lat,
      lng: coords.lng,
      years_experience: yearsExperience,
      bio,
      gallery_type: galleryType,
      visiting_hours: visitingHours,
      specialties,
      portrait_key: portraitKey,
      upcycles_waste: upcyclesWaste,
      verified_direct: false,
    };

    // 2. When seller access is already enabled on the profile, insert directly via RLS and use the returned row.
    let shouldTryRpc = !ensuredProfile?.has_seller_access;

    if (ensuredProfile?.has_seller_access) {
      let candidateId = `art-${user.id.slice(0, 8)}`;
      let { data: insertedRow, error: insertErr } = await supabase
        .from('artisans')
        .insert({ id: candidateId, ...directInsertPayload })
        .select('*')
        .single();

      if (insertErr?.code === '23505') {
        const { artisan: dupArtisan, error: dupErr } = await fetchOwnedArtisanRow(user.id);
        if (dupArtisan) {
          return {
            artisan: dupArtisan,
            session: buildUserSession(user, ensuredProfile, dupArtisan),
            alreadyExists: true,
            error: null,
          };
        }
        if (dupErr) {
          return {
            artisan: null,
            session: null,
            error: `Duplicate workshop check failed: ${formatSupabaseErr(dupErr)}`,
          };
        }

        candidateId = `art-${user.id.slice(0, 12)}`;
        const retry = await supabase
          .from('artisans')
          .insert({ id: candidateId, ...directInsertPayload })
          .select('*')
          .single();
        insertedRow = retry.data;
        insertErr = retry.error;
      }

      if (!insertErr && insertedRow) {
        const createdArtisan = mapArtisanRowToArtisan(insertedRow as ArtisanRow);
        return {
          artisan: createdArtisan,
          session: buildUserSession(user, ensuredProfile, createdArtisan),
          alreadyExists: false,
          error: null,
        };
      }

      if (insertErr) {
        console.error('[CraftMitra Auth] Direct artisan INSERT failed:', {
          code: insertErr.code,
          message: insertErr.message,
          details: insertErr.details,
          hint: insertErr.hint,
        });
        if (insertErr.code === '42501') {
          shouldTryRpc = true;
        } else {
          return {
            artisan: null,
            session: null,
            error: `Could not create workshop: ${formatSupabaseErr(insertErr)}`,
          };
        }
      }
    }

    // 3. Controlled `upgrade_to_artisan` RPC path (or fallback when direct INSERT hits 42501)
    if (shouldTryRpc) {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('upgrade_to_artisan', {
        _workshop: {
          name: resolvedName,
          workshop_name: workshopName,
          craft_specialty: craftSpecialty,
          craft_tradition: craftTradition,
          city,
          state,
          lat: coords.lat,
          lng: coords.lng,
          years_experience: yearsExperience,
          bio,
          gallery_type: galleryType,
          visiting_hours: visitingHours,
          specialties,
          portrait_key: portraitKey,
          upcycles_waste: upcyclesWaste,
        },
      });

      if (rpcErr) {
        console.error('[CraftMitra Auth] upgrade_to_artisan RPC failed:', {
          code: rpcErr.code,
          message: rpcErr.message,
          details: rpcErr.details,
          hint: rpcErr.hint,
        });
        return {
          artisan: null,
          session: null,
          error: `Workshop creation failed: ${formatSupabaseErr(rpcErr)}`,
        };
      }

      if (
        rpcData &&
        typeof rpcData === 'object' &&
        'success' in rpcData &&
        (rpcData as { success?: unknown }).success === false
      ) {
        const rpcMessage =
          'error' in rpcData ? String((rpcData as { error?: unknown }).error) : 'RPC returned failure';
        return {
          artisan: null,
          session: null,
          error: `Workshop creation failed: ${rpcMessage}`,
        };
      }

      const rpcArtisanId =
        rpcData && typeof rpcData === 'object' && 'artisan_id' in rpcData
          ? String((rpcData as { artisan_id: string }).artisan_id)
          : undefined;
      const alreadyExists = Boolean(
        rpcData &&
          typeof rpcData === 'object' &&
          'already_exists' in rpcData &&
          (rpcData as { already_exists?: boolean }).already_exists,
      );

      const { artisan: fetchedArtisan, error: fetchErr } = await fetchOwnedArtisanRow(
        user.id,
        rpcArtisanId,
      );

      if (fetchedArtisan) {
        const { data: refreshedProfileData } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();
        const refreshedProfile = (refreshedProfileData as ProfileRow | null) ?? ensuredProfile;
        return {
          artisan: fetchedArtisan,
          session: buildUserSession(user, refreshedProfile, fetchedArtisan),
          alreadyExists,
          error: null,
        };
      }

      if (fetchErr) {
        return {
          artisan: null,
          session: null,
          error: `Workshop saved${rpcArtisanId ? ` (${rpcArtisanId})` : ''}, but reading it back failed: ${formatSupabaseErr(fetchErr)}`,
        };
      }

      return {
        artisan: null,
        session: null,
        error: `Workshop upgrade completed${rpcArtisanId ? ` (${rpcArtisanId})` : ''}, but SELECT returned no readable row for owner ${user.id}.`,
      };
    }

    return {
      artisan: null,
      session: null,
      error: 'Workshop could not be created or retrieved from Supabase.',
    };
  } catch (err) {
    return {
      artisan: null,
      session: null,
      error: err instanceof Error ? err.message : 'Unable to save workshop profile.',
    };
  }
}

/**
 * Updates the currently authenticated artisan's existing `public.artisans` row
 * without modifying `id`, `owner_user_id`, or `verified_direct`.
 */
export async function updateArtisanWorkshop(
  artisanId: string,
  workshopDetails: ArtisanRegistrationPayload,
): Promise<WorkshopSetupResult> {
  if (!supabase || !isSupabaseConfigured) {
    return {
      artisan: null,
      session: null,
      error: 'Supabase is not configured.',
    };
  }

  try {
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return {
        artisan: null,
        session: null,
        error: 'Your session has expired. Please sign in again to save workshop changes.',
      };
    }

    const { artisan: ownedArtisan, error: ownedErr } = await fetchOwnedArtisanRow(user.id);
    if (ownedErr) {
      return {
        artisan: null,
        session: null,
        error: `Unable to verify workshop ownership: ${formatSupabaseErr(ownedErr)}`,
      };
    }

    if (!ownedArtisan || ownedArtisan.id !== artisanId) {
      return {
        artisan: null,
        session: null,
        error: 'Unauthorized: You can only edit the workshop linked to your own account.',
      };
    }

    const resolvedName = workshopDetails.name?.trim() || '';
    const workshopName = workshopDetails.workshopName.trim();
    const craftSpecialty = workshopDetails.craftSpecialty;
    const craftTradition = workshopDetails.craftTradition?.trim() || '';
    const city = workshopDetails.city?.trim() || '';
    const state = workshopDetails.state?.trim() || '';
    const bio = workshopDetails.bio?.trim() || '';

    if (!resolvedName || !workshopName || !craftTradition || !city || !state || !bio) {
      return {
        artisan: null,
        session: null,
        error:
          'Please complete Artisan Name, Workshop Name, Craft Tradition, City, State, and Workshop Story.',
      };
    }

    const galleryType = workshopDetails.galleryType || ownedArtisan.galleryType || 'Rural Workshop';
    const visitingHours =
      workshopDetails.visitingHours?.trim() ||
      ownedArtisan.visitingHours ||
      'Mon–Sat · 10:00 AM – 6:00 PM';
    const yearsExperience = Math.min(
      100,
      Math.max(0, Math.round(Number(workshopDetails.yearsExperience ?? ownedArtisan.yearsExperience) || 0)),
    );
    const upcyclesWaste = Boolean(
      workshopDetails.upcyclesWaste || craftSpecialty === 'Trash into Art',
    );
    const specialties = Array.from(
      new Set([
        craftSpecialty,
        ...(upcyclesWaste ? (['Trash into Art'] as CraftCategory[]) : []),
      ]),
    );
    const portraitKey = resolvePortraitKeyForCraft(craftSpecialty);
    const cityChanged = city.toLowerCase() !== ownedArtisan.city.trim().toLowerCase();
    const coords =
      workshopDetails.lat !== undefined && workshopDetails.lng !== undefined
        ? { lat: workshopDetails.lat, lng: workshopDetails.lng }
        : cityChanged
          ? resolveCityCoordinates(city)
          : { lat: ownedArtisan.lat, lng: ownedArtisan.lng };

    const { data: updatedRow, error: updateErr } = await supabase
      .from('artisans')
      .update({
        name: resolvedName,
        workshop_name: workshopName,
        craft_tradition: craftTradition,
        city,
        state,
        lat: coords.lat,
        lng: coords.lng,
        years_experience: yearsExperience,
        bio,
        gallery_type: galleryType,
        visiting_hours: visitingHours,
        specialties,
        portrait_key: portraitKey,
        upcycles_waste: upcyclesWaste,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ownedArtisan.id)
      .eq('owner_user_id', user.id)
      .select('*')
      .single();

    if (updateErr) {
      console.error('[CraftMitra Auth] Update artisan workshop failed:', {
        code: updateErr.code,
        message: updateErr.message,
        details: updateErr.details,
        hint: updateErr.hint,
      });
      return {
        artisan: null,
        session: null,
        error: `Could not update workshop profile: ${formatSupabaseErr(updateErr)}`,
      };
    }

    if (!updatedRow) {
      return {
        artisan: null,
        session: null,
        error: 'Workshop update completed, but the updated record was not returned.',
      };
    }

    const updatedArtisan = mapArtisanRowToArtisan(updatedRow as ArtisanRow);
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    return {
      artisan: updatedArtisan,
      session: buildUserSession(user, (profileData as ProfileRow | null) ?? null, updatedArtisan),
      error: null,
    };
  } catch (err) {
    return {
      artisan: null,
      session: null,
      error: err instanceof Error ? err.message : 'Unable to update workshop profile.',
    };
  }
}

/**
 * Persists the authenticated user's preferred UI language in Supabase Auth user_metadata
 * without requiring database schema migrations or RLS changes.
 */
export async function saveUserPreferredLanguage(lang: SupportedLanguage): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    if (user.user_metadata?.preferred_language === lang) return;
    await supabase.auth.updateUser({
      data: { preferred_language: lang },
    });
  } catch (err) {
    console.warn('[CraftMitra Auth] Unable to sync language preference to Supabase:', err);
  }
}

/**
 * Signs out the currently active Supabase user session.
 */
export async function supabaseSignOut(): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  try {
    await supabase.auth.signOut();
  } catch (err) {
    console.warn('[CraftMitra Auth] Error signing out from Supabase:', err);
  }
}
