import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_ARTISANS, SEED_PRODUCTS } from '../data/seedData.ts';
import {
  extractTranscriptFromResults,
  getSpeechRecognitionLocale,
  isVoiceRecognitionSupported,
  SPEECH_LOCALE_BY_LANGUAGE,
} from '../hooks/useVoiceSearch.ts';
import {
  normalizeIndicDigits,
  normalizeMultilingualCraftQuery,
} from './multilingualQueryNormalizer.ts';
import {
  buildStudioDesignFromSearchQuery,
  evaluateNaturalCraftSearch,
  parseNaturalCraftQuery,
} from './naturalCraftSearch.ts';

test('getSpeechRecognitionLocale maps all 7 CraftMitra locales to Indian BCP-47 speech tags', () => {
  assert.deepEqual(SPEECH_LOCALE_BY_LANGUAGE, {
    en: 'en-IN',
    hi: 'hi-IN',
    kn: 'kn-IN',
    ml: 'ml-IN',
    ta: 'ta-IN',
    te: 'te-IN',
    bn: 'bn-IN',
  });
  assert.equal(getSpeechRecognitionLocale('en'), 'en-IN');
  assert.equal(getSpeechRecognitionLocale('hi'), 'hi-IN');
  assert.equal(getSpeechRecognitionLocale('kn'), 'kn-IN');
  assert.equal(getSpeechRecognitionLocale('ml'), 'ml-IN');
  assert.equal(getSpeechRecognitionLocale('ta'), 'ta-IN');
  assert.equal(getSpeechRecognitionLocale('te'), 'te-IN');
  assert.equal(getSpeechRecognitionLocale('bn'), 'bn-IN');
  assert.equal(isVoiceRecognitionSupported(), false);
});

test('extractTranscriptFromResults merges Web Speech alternatives cleanly', () => {
  const mockResults = {
    length: 2,
    0: { isFinal: true, length: 1, 0: { transcript: '  brass diya ', confidence: 0.9 } },
    1: { isFinal: false, length: 1, 0: { transcript: 'under   3000  ', confidence: 0.85 } },
  };
  assert.equal(extractTranscriptFromResults(mockResults), 'brass diya under 3000');
});

test('standard English natural craft search queries remain exact and regression-free', () => {
  const cobalt = evaluateNaturalCraftSearch('cobalt pottery', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(cobalt.isZeroMatchFallback, false);
  assert.ok(cobalt.exactMatches.some((p) => p.id === 'prod-jaipur-urn'));

  const brassUnder = evaluateNaturalCraftSearch('brass under 5000', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(brassUnder.isZeroMatchFallback, false);
  assert.equal(brassUnder.parsed.maxPrice, 5000);
  assert.ok(brassUnder.exactMatches.every((p) => p.priceINR <= 5000));
  assert.ok(brassUnder.exactMatches.some((p) => p.id === 'prod-bastar-bull'));
});

test('Romanized regional queries and price postpositions match canonical products', () => {
  // Hindi Romanized: "pittal" -> brass, "5000 ke neeche" -> under 5000
  const hindiRom = evaluateNaturalCraftSearch(
    'mujhe pittal 5000 ke neeche chahiye',
    SEED_PRODUCTS,
    SEED_ARTISANS,
  );
  assert.equal(hindiRom.isZeroMatchFallback, false);
  assert.equal(hindiRom.parsed.rawQuery, 'mujhe pittal 5000 ke neeche chahiye');
  assert.equal(hindiRom.parsed.maxPrice, 5000);
  assert.ok(hindiRom.exactMatches.some((p) => p.id === 'prod-bastar-bull'));
  assert.ok(hindiRom.exactMatches.every((p) => p.priceINR <= 5000));

  // Hindi/Bengali Romanized pottery + blue colour
  const potteryRom = evaluateNaturalCraftSearch('neela mitti pot', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(potteryRom.isZeroMatchFallback, false);
  assert.ok(potteryRom.exactMatches.some((p) => p.id === 'prod-jaipur-urn'));

  // Kannada Romanized wood craft
  const kannadaRom = evaluateNaturalCraftSearch('channapatna marada', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(kannadaRom.isZeroMatchFallback, false);
  assert.ok(kannadaRom.exactMatches.some((p) => p.id === 'prod-channapatna-bowls'));

  // Tamil / South Indian silk textiles
  const tamilRom = evaluateNaturalCraftSearch('pattu stole', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(tamilRom.isZeroMatchFallback, false);
  assert.ok(tamilRom.exactMatches.some((p) => p.id === 'prod-kutch-ajrakh'));

  // Bengali Romanized clay vase
  const bengaliRom = evaluateNaturalCraftSearch('matir phuldani', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(bengaliRom.isZeroMatchFallback, false);
  assert.ok(bengaliRom.exactMatches.some((p) => p.id === 'prod-jaipur-urn'));
});

test('native-script queries and native Indic numerals resolve to canonical crafts cleanly', () => {
  assert.equal(normalizeIndicDigits('५००० / ೨೫೦೦'), '5000 / 2500');

  const hindiNative = evaluateNaturalCraftSearch(
    'पीतल मूर्ति ५००० के नीचे',
    SEED_PRODUCTS,
    SEED_ARTISANS,
  );
  assert.equal(hindiNative.isZeroMatchFallback, false);
  assert.equal(hindiNative.parsed.maxPrice, 5000);
  assert.ok(hindiNative.exactMatches.some((p) => p.id === 'prod-bastar-bull'));

  const kannadaNative = evaluateNaturalCraftSearch('ನೀಲಿ ಹೂದಾನಿ', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(kannadaNative.isZeroMatchFallback, false);
  assert.ok(kannadaNative.exactMatches.some((p) => p.id === 'prod-jaipur-urn'));

  const malayalamNative = evaluateNaturalCraftSearch('നീല പാത്രം', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(malayalamNative.isZeroMatchFallback, false);
  assert.ok(malayalamNative.exactMatches.some((p) => p.id === 'prod-jaipur-urn'));

  const tamilNative = evaluateNaturalCraftSearch('பித்தளை சிற்பம்', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(tamilNative.isZeroMatchFallback, false);
  assert.ok(tamilNative.exactMatches.length > 0);

  const teluguNative = evaluateNaturalCraftSearch('పట్టు వస్త్రం', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(teluguNative.isZeroMatchFallback, false);
  assert.ok(teluguNative.exactMatches.some((p) => p.id === 'prod-kutch-ajrakh'));

  const bengaliNative = evaluateNaturalCraftSearch('মাটির ফুলদানি', SEED_PRODUCTS, SEED_ARTISANS);
  assert.equal(bengaliNative.isZeroMatchFallback, false);
  assert.ok(bengaliNative.exactMatches.some((p) => p.id === 'prod-jaipur-urn'));
});

test('normalizeMultilingualCraftQuery preserves unknown English words cleanly for Studio seed', () => {
  assert.equal(normalizeMultilingualCraftQuery('brass temple bell'), 'brass temple bell');
  const parsed = parseNaturalCraftQuery('pittal diya', SEED_ARTISANS);
  assert.ok(parsed.keywords.includes('brass'));
  assert.ok(parsed.keywords.includes('lamp'));

  const studioSeed = buildStudioDesignFromSearchQuery('pittal diya');
  assert.equal(studioSeed.craftType, 'lamp');
  assert.equal(studioSeed.finish, 'hammered_brass');
});
