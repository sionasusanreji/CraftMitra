const INDIC_DIGIT_RANGES: Array<[number, number]> = [
  [0x0966, 0x096f], // Devanagari (Hindi)
  [0x0ce6, 0x0cef], // Kannada
  [0x0d66, 0x0d6f], // Malayalam
  [0x0be6, 0x0bef], // Tamil
  [0x0c66, 0x0c6f], // Telugu
  [0x09e6, 0x09ef], // Bengali
];

const MULTILINGUAL_TERM_MAP: Array<[RegExp, string]> = [
  // Currency & price comparators
  [/₹|रुपये|रुपया|रू\.?|ರೂಪಾಯಿ|രൂപ|ரூபாய்|రూపాయలు|টাকা/g, ' rupees '],
  [/से\s*कम|के\s*नीचे|तक|अंदर|ಕೆಳಗೆ|कम|ಒಳಗೆ|താഴെ|குறைவாக|ಕಡಿಮೆ|கீழ்|కింద|లోపు|নিচে|কম/g, ' under '],
  [/से\s*ज्यादा|से\s*अधिक|ऊपर|मेले|ಮೇಲೆ|മുകളിൽ|மேல்|పైన|উপরে/g, ' over '],

  // Categories & craft materials (hi, kn, ml, ta, te, bn)
  [/मिट्टी|कुम्हार|मटका|सुराही|पॉटरी|ಮಣ್ಣು|ಕುಂಬಾರಿಕೆ|മൺപാത്രം|மட்பாண்டம்|కుమ్మరి|মৃৎশিল্প|মাটি|পটারি/g, ' pottery ceramic clay terracotta '],
  [/पीतल|कांसा|धातु|तांबा|लकड़ी|काष्ठ|ಹಿತ್ತಾಳೆ|ಮರ|പിച്ചള|തടി|பித்தளை|மரம்|ఇత్తడి|చెక్క|পিতল|কাঠ|ব্রাস/g, ' brass wood copper bronze '],
  [/कपड़ा|वस्त्र|शॉल|दुपट्टा|हैंडलूम|बुनकर|ಸೀರೆ|ಬಟ್ಟೆ|கைத்தறி|തുണി|വസ്ത്രം|నెయ్యడం|বস্ত্র|তাঁত|কাপড়/g, ' textile stole woven handloom cotton '],
  [/पेंटिंग|चित्र|मधुबनी|पट्टचित्र|ಚಿತ್ರ|चित्रकला|ചിത്രം|ஓவியம்|చిత్రం|চিত্র|ছবি|আঁকা/g, ' painting drawing scroll madhubani pattachitra '],
  [/उपहार|गिफ्ट|तोहफा|ಉಡುಗೊರೆ|സമ്മാനം|பரிசு|బహుమతి|উপহার/g, ' gift gifts '],
  [/कचरा|पुनर्चक्रण|अपसाइकल|रीसायकल|ಮರುಬಳಕೆ|പുനരുപയോഗം|மறுசுழற்சி|రీసైకిల్|পুনর্ব্যবহার|রিসাইকেল/g, ' upcycled recycled trash '],
  [/अनुकूलन|कस्टम|मनचाहा|ಕಸ್ಟಮ್|കസ്റ്റം|தனிப்பயன்|కస్టమ్|কাস্টম/g, ' customizable custom '],

  // Common craft items & colors
  [/दीया|लैंप|दीपक|लालटेन|ದೀಪ|വിളക്ക്|விளக்கு|దీపం|প্রদীপ|ল্যাম্প/g, ' lamp luminaire lantern '],
  [/मूर्ति|प्रतिमा|नंदी|बैल|ವಿಗ್ರಹ|പ്രതിമ|சிலை|విగ్రహం|মূর্তি|ভাস্কর্য/g, ' sculpture idol nandi '],
  [/थैला|बैग|झोला|ಬ್ಯಾಗ್|സഞ്ചി|பை|సంచి|ব্যাগ|থলে/g, ' bag tote '],
  [/कटोरा|बाउल|बर्तन|ಬಟ್ಟಲು|പാത്രം|கிண்ணம்|గిన్నె|বাটি/g, ' bowl bowls '],
  [/फूलदान|कलश|गमला|ಹೂದಾನಿ|പൂപ്പാത്രം|பூஜாடி|పూలకుండీ|ফুলদানি/g, ' vase urn planter '],
  [/नीला|कोबाल्ट|इंडिगो|ನೀಲಿ|നീല|நீலம்|నీలం|নীল/g, ' blue cobalt indigo '],
  [/लाल|सिंदूर|ಕೆಂಪು|ചുവപ്പ്|சிவப்பு|ఎరుపు|লাল/g, ' red crimson '],
  [/हरा|ನೀಲಹಸಿರು|ಹಸಿರು|പച്ച|பச்சை|ఆకుపచ్చ|সবুজ/g, ' green '],
  [/सोना|सुनहरा|पीला|ಚಿನ್ನ|സ്വർണം|தங்கம்|బంగారం|সোনালি/g, ' gold golden saffron '],
  [/जयपुर|ಜೈಪುರ|ജയ്പൂർ|ஜெய்ப்பூர்|జైపూర్|জয়পুর/g, ' jaipur '],
  [/कोच्चि|ಕೊಚ್ಚಿ|കൊച്ചി|கொச்சி|కొచ్చి|কোচি/g, ' kochi '],
  [/मधुबनी|ಮಧುಬನಿ|മധുബനി|மதுபனி|మధుబని|মধুবনি/g, ' madhubani '],
  [/पुरी|ಪುರಿ|പുരി|பூரி|పూరి|পুরী/g, ' puri '],
  [/चन्नपटना|ಚನ್ನಪಟ್ಟಣ|ചന്നപട്ടണ|சன்னபட்னா|చన్నపట్న|চন্নপটনা/g, ' channapatna '],
  [/बस्तर|ಬಸ್ತರ್|ബസ്തർ|பஸ்தர்|బస్తర్|বস্তার/g, ' bastar '],
  [/कच्छ|ಕಚ್|കച്ച്|கட்ச்|కచ్|কচ্ছ/g, ' kutch '],
];

function convertIndicDigitsToAscii(input: string): string {
  let result = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    let converted = false;
    for (const [start, end] of INDIC_DIGIT_RANGES) {
      if (code >= start && code <= end) {
        result += String(code - start);
        converted = true;
        break;
      }
    }
    if (!converted) {
      result += input[i];
    }
  }
  return result;
}

/**
 * Normalizes multilingual search queries across English + 6 Indian languages
 * into space-separated ASCII-friendly search hints while retaining original text.
 */
export function normalizeMultilingualCraftQuery(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return '';

  let normalized = convertIndicDigitsToAscii(trimmed);
  for (const [pattern, replacement] of MULTILINGUAL_TERM_MAP) {
    if (pattern.test(normalized)) {
      normalized = `${normalized} ${normalized.replace(pattern, replacement)}`;
    }
  }

  return normalized.replace(/\s+/g, ' ').trim();
}
