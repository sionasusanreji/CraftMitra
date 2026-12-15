import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_ARTISANS, SEED_PRODUCTS } from '../data/seedData.ts';
import type { DesignBlueprint, SupportedLanguage } from '../types/craftmitra.ts';
import {
  ensureBlueprintTranslation,
  ensureCatalogTranslations,
  getLocalizedArtisan,
  getLocalizedBlueprint,
  getLocalizedProduct,
} from './contentTranslationService.ts';

const NON_EN_LANGS: SupportedLanguage[] = ['hi', 'kn', 'ml', 'ta', 'te', 'bn'];

test('seed bundle resolves localized copy for all 7 artisans across all 6 non-English languages', () => {
  assert.equal(SEED_ARTISANS.length, 7);

  for (const lang of NON_EN_LANGS) {
    for (const artisan of SEED_ARTISANS) {
      const loc = getLocalizedArtisan(artisan, lang);

      assert.equal(loc.id, artisan.id);
      assert.deepEqual(loc.specialties, artisan.specialties);
      assert.equal(loc.verifiedDirect, artisan.verifiedDirect);
      assert.equal(loc.yearsExperience, artisan.yearsExperience);
      assert.equal(loc.lat, artisan.lat);
      assert.equal(loc.lng, artisan.lng);
      assert.equal(loc.portraitKey, artisan.portraitKey);

      assert.notEqual(loc.name, artisan.name, `Missing ${lang} name for ${artisan.id}`);
      assert.notEqual(
        loc.workshopName,
        artisan.workshopName,
        `Missing ${lang} workshopName for ${artisan.id}`,
      );
      assert.notEqual(
        loc.craftTradition,
        artisan.craftTradition,
        `Missing ${lang} craftTradition for ${artisan.id}`,
      );
      assert.notEqual(loc.bio, artisan.bio, `Missing ${lang} bio for ${artisan.id}`);
      assert.notEqual(loc.city, artisan.city, `Missing ${lang} city for ${artisan.id}`);
      assert.notEqual(loc.state, artisan.state, `Missing ${lang} state for ${artisan.id}`);
      assert.notEqual(
        loc.visitingHours,
        artisan.visitingHours,
        `Missing ${lang} visitingHours for ${artisan.id}`,
      );
    }
  }
});

test('seed bundle resolves localized copy for all 10 products across all 6 non-English languages while preserving immutable fields', () => {
  assert.equal(SEED_PRODUCTS.length, 10);

  for (const lang of NON_EN_LANGS) {
    for (const product of SEED_PRODUCTS) {
      const loc = getLocalizedProduct(product, lang);

      assert.equal(loc.id, product.id);
      assert.equal(loc.artisanId, product.artisanId);
      assert.equal(loc.category, product.category);
      assert.equal(loc.priceINR, product.priceINR);
      assert.equal(loc.stock, product.stock);
      assert.equal(loc.dimensions, product.dimensions);
      assert.equal(loc.weightGrams, product.weightGrams);
      assert.equal(loc.leadTimeDays, product.leadTimeDays);
      assert.equal(loc.artworkKey, product.artworkKey);
      assert.deepEqual(loc.threeDConfig, product.threeDConfig);
      assert.equal(loc.craftDna.artisanSharePercent, product.craftDna.artisanSharePercent);
      assert.equal(loc.craftDna.laborHours, product.craftDna.laborHours);
      assert.equal(loc.craftDna.wasteDivertedKg, product.craftDna.wasteDivertedKg);

      assert.notEqual(loc.title, product.title, `Missing ${lang} title for ${product.id}`);
      assert.notEqual(
        loc.subtitle,
        product.subtitle,
        `Missing ${lang} subtitle for ${product.id}`,
      );
      assert.notEqual(
        loc.description,
        product.description,
        `Missing ${lang} description for ${product.id}`,
      );
      assert.notEqual(
        loc.craftDna.origin,
        product.craftDna.origin,
        `Missing ${lang} origin for ${product.id}`,
      );
      assert.notEqual(
        loc.craftDna.sustainabilityNote,
        product.craftDna.sustainabilityNote,
        `Missing ${lang} sustainabilityNote for ${product.id}`,
      );
      assert.equal(loc.craftDna.materials.length, product.craftDna.materials.length);
      assert.equal(loc.craftDna.techniques.length, product.craftDna.techniques.length);
      assert.equal(
        loc.craftDna.massProducedContrast.length,
        product.craftDna.massProducedContrast.length,
      );
    }
  }
});

test('source-hash invalidation falls back cleanly when source content changes', () => {
  const editedProduct = {
    ...SEED_PRODUCTS[0],
    title: 'Updated Fresh Handpainted Amphora 2026',
  };
  const loc = getLocalizedProduct(editedProduct, 'hi');
  // Edited field no longer matches old hash -> falls back cleanly to edited canonical text
  assert.equal(loc.title, 'Updated Fresh Handpainted Amphora 2026');
  // Unchanged fields still retain cached translation
  assert.notEqual(loc.subtitle, editedProduct.subtitle);
  assert.notEqual(loc.description, editedProduct.description);
});

test('ensureCatalogTranslations resolves seeded catalog without network calls and falls back gracefully on API failure', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = 0;
  globalThis.fetch = (async () => {
    fetchCalled += 1;
    throw new Error('Offline in test');
  }) as typeof fetch;

  try {
    let notified = 0;
    await ensureCatalogTranslations({
      lang: 'kn',
      artisans: SEED_ARTISANS,
      products: SEED_PRODUCTS,
      onUpdated: () => {
        notified += 1;
      },
    });
    assert.equal(fetchCalled, 0);
    assert.equal(notified, 0);

    // Custom unseeded product triggers lazy fetch and degrades silently without throwing when offline
    const customProduct = {
      ...SEED_PRODUCTS[0],
      id: 'prod-custom-test',
      title: 'Limited Festival Copper Brass Diya',
      subtitle: 'Hand-hammered temple lamp',
      description: 'Bespoke diya for festive interiors.',
    };
    await ensureCatalogTranslations({
      lang: 'kn',
      artisans: [],
      products: [customProduct],
      onUpdated: () => {
        notified += 1;
      },
    });
    assert.equal(fetchCalled, 1);
    assert.equal(notified, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ensureBlueprintTranslation and getLocalizedBlueprint preserve immutable design fields cleanly', async () => {
  const blueprint: DesignBlueprint = {
    originalPrompt: 'Carved peacock wall hanging in teakwood and gold foil',
    title: 'Carved Peacock Wall Relief',
    description: 'Ornate hand-carved teakwood peacock wall piece with gold leafing.',
    handicraftType: 'Wood Carving Wall Relief',
    craftCategory: 'Wood & Brass',
    suggestedMaterial: 'Seasoned Burma Teakwood',
    dimensionsText: '45 × 30 × 4 cm',
    primaryHex: '#6F4E37',
    primaryColorName: 'Deep Teakwood',
    secondaryHex: '#D4A017',
    secondaryColorName: 'Antique Gold',
    accentHex: '#1F6E58',
    patternsAndDetails: ['Plume Feather Relief', 'Floral Scroll Border'],
    finishAndTexture: 'Hand-rubbed wax sheen with gold leafing',
    traditionalInfluences: ['Mysore Wood Inlay', 'Chola Temple Motifs'],
    artisanInstructions: 'Hand-carve teak panel with fine chisel feather relief.',
    previewMode: 'concept_visual',
    previewReason: 'Organic sculpted peacock form',
    conceptSvg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="30"/></svg>',
    conceptSlots: [
      { slot: 'primary', label: 'Peacock Body & Frame', hex: '#6F4E37' },
      { slot: 'secondary', label: 'Plume Highlights', hex: '#D4A017' },
    ],
  };

  const translatedPayload = {
    title: 'खोदकामाचे मोर भित्तीचित्र',
    description: 'सोन्याच्या वर्खासह सागवान लाकडातील नक्षीदार मोर.',
    handicraftType: 'लाकूड कोरीवकाम',
    suggestedMaterial: 'सागवान लाकूड',
    finishAndTexture: 'हात-घासलेली मेण चमक',
    primaryColorName: 'गडद सागवान',
    secondaryColorName: 'प्राचीन सोनेरी',
    patternsAndDetails: ['पिसांचे नक्षीकाम', 'फुलांची किनार'],
    traditionalInfluences: ['म्हैसूर कोरीवकाम', 'चोल मंदिर शैली'],
    artisanInstructions: 'बारीक पटाशीने मोराचे पंख कोरावेत.',
    previewReason: 'नैसर्गिक कलात्मक मोर रचना',
    conceptSlots: [
      { slot: 'primary', label: 'मोराचे शरीर आणि चौकट' },
      { slot: 'secondary', label: 'पिसांचे तेज' },
    ],
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        fields: [
          {
            fieldName: 'design_blueprint',
            sourceHash: 'unused',
            translatedValue: translatedPayload,
            status: 'ready',
            usedFallback: false,
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as typeof fetch;

  try {
    let updated = 0;
    await ensureBlueprintTranslation({
      blueprint,
      lang: 'hi',
      onUpdated: () => {
        updated += 1;
      },
    });
    assert.equal(updated, 1);

    const localized = getLocalizedBlueprint(blueprint, 'hi');
    assert.equal(localized.title, translatedPayload.title);
    assert.equal(localized.description, translatedPayload.description);
    assert.equal(localized.conceptSlots?.[0]?.label, 'मोराचे शरीर आणि चौकट');
    assert.equal(localized.conceptSlots?.[0]?.hex, '#6F4E37');
    assert.equal(localized.conceptSlots?.[0]?.slot, 'primary');
    assert.equal(localized.craftCategory, blueprint.craftCategory);
    assert.equal(localized.originalPrompt, blueprint.originalPrompt);
    assert.equal(localized.primaryHex, '#6F4E37');
    assert.equal(localized.dimensionsText, '45 × 30 × 4 cm');
    assert.equal(localized.conceptSvg, blueprint.conceptSvg);
    assert.equal(localized.previewMode, 'concept_visual');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
