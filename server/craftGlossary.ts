import type { SupportedLanguage } from '../src/types/craftmitra.ts';

export interface CraftGlossaryEntry {
  key: string;
  terms: Record<SupportedLanguage, string>;
}

/**
 * Shared craft terminology dictionary guaranteeing uniform Indian handicraft
 * domain translations across product cards, Craft DNA panels, artisan profiles,
 * and AI translation prompts across all 7 languages.
 */
export const CRAFT_TERMINOLOGY_GLOSSARY: CraftGlossaryEntry[] = [
  {
    key: 'terracotta',
    terms: {
      en: 'Terracotta',
      hi: 'टेराकोटा (पकी हुई लाल मिट्टी)',
      kn: 'ಟೆರಾಕೋಟಾ (ಸುಟ್ಟ ಮಣ್ಣು)',
      ml: 'ടെറാക്കോട്ട (ചുട്ട കളിമണ്ണ്)',
      ta: 'சுடுமண் (டெரகோட்டா)',
      te: 'టెర్రాకోటా (కాల్చిన మట్టి)',
      bn: 'টেরাকোটা (পোড়ামাটি)',
    },
  },
  {
    key: 'rosewood',
    terms: {
      en: 'Rosewood',
      hi: 'शीशम (रोज़वुड)',
      kn: 'ಬೀಟೆ ಮರ (ರೋಸ್‌ವುಡ್)',
      ml: 'വീട്ടിത്തടി (റോസ്‌വുഡ്)',
      ta: 'நூக்கமரம் (ரோஸ்வுட்)',
      te: 'రోజ్‌వుడ్ (జిట్టేగి కలప)',
      bn: 'রোজউড (শিশু কাঠ)',
    },
  },
  {
    key: 'brass',
    terms: {
      en: 'Brass',
      hi: 'पीतल',
      kn: 'ಹಿತ್ತಾಳೆ',
      ml: 'പിച്ചള',
      ta: 'பித்தளை',
      te: 'ఇత్తడి',
      bn: 'পিতল',
    },
  },
  {
    key: 'handwoven',
    terms: {
      en: 'Handwoven',
      hi: 'हाथ से बुना हुआ (हैंडलूम)',
      kn: 'ಕೈಮಗ್ಗದಲ್ಲಿ ನೇಯ್ದ',
      ml: 'കൈത്തറിയിൽ നെയ്ത',
      ta: 'கைத்தறியில் நெய்த',
      te: 'చేనేతతో నేసిన',
      bn: 'হাতে বোনা (তাঁত)',
    },
  },
  {
    key: 'block_printing',
    terms: {
      en: 'Block Printing',
      hi: 'लकड़ी के ठप्पे की छपाई (ब्लॉक प्रिंटिंग)',
      kn: 'ಮರದ ಬ್ಲಾಕ್ ಮುದ್ರಣ',
      ml: 'വുഡ് ബ്ലോക്ക് പ്രിന്റിംഗ്',
      ta: 'மர அச்சுக் கலை (பிளாக் பிரிண்டிங்)',
      te: 'చెక్క బ్లాక్ ప్రింటింగ్',
      bn: 'কাঠের ব্লক প্রিন্টিং',
    },
  },
  {
    key: 'pottery',
    terms: {
      en: 'Pottery',
      hi: 'मिट्टी के बर्तन कला (कुम्हारी)',
      kn: 'ಮಡಿಕೆ ಕಲೆ (ಕುಂಬಾರಿಕೆ)',
      ml: 'മൺപാത്ര നിർമ്മാണം',
      ta: 'மண்பாண்டக் கலை',
      te: 'మట్టి పాత్రల కళ (కుమ్మరి)',
      bn: 'মৃৎশিল্প',
    },
  },
  {
    key: 'wood_carving',
    terms: {
      en: 'Wood Carving',
      hi: 'लकड़ी की नक्काशी',
      kn: 'ಮರದ ಕೆತ್ತನೆ',
      ml: 'മരക്കൊത്തുപണി',
      ta: 'மரச் செதுக்கல்',
      te: 'చెక్క చెక్కడం',
      bn: 'কাঠ খোদাই শিল্প',
    },
  },
  {
    key: 'recycled_materials',
    terms: {
      en: 'Recycled Materials',
      hi: 'पुनर्नवीनीकृत (रीसायकल की गई) सामग्री',
      kn: 'ಮರುಬಳಕೆ ಮಾಡಿದ ಸಾಮಗ್ರಿಗಳು',
      ml: 'പുനരുപയോഗിച്ച വസ്തുക്കൾ',
      ta: 'மறுசுழற்சி செய்யப்பட்ட பொருட்கள்',
      te: 'రీసైకిల్ చేసిన పదార్థాలు',
      bn: 'পুনর্ব্যবহৃত উপকরণ',
    },
  },
  {
    key: 'traditional_motifs',
    terms: {
      en: 'Traditional Motifs',
      hi: 'पारंपरिक भारतीय रूपांकन',
      kn: 'ಸಾಂಪ್ರದಾಯಿಕ ಕಲಾ ವಿನ್ಯಾಸಗಳು',
      ml: 'പരമ്പരാഗത കൊത്തുപണി രൂപങ്ങൾ',
      ta: 'பாரம்பரிய வடிவமைப்புகள்',
      te: 'సంప్రదాయ నమూనాలు',
      bn: 'ঐতিহ্যবাহী নকশা',
    },
  },
  {
    key: 'natural_dyes',
    terms: {
      en: 'Natural Dyes',
      hi: 'प्राकृतिक वानस्पतिक रंग',
      kn: 'ನೈಸರ್ಗಿಕ ಬಣ್ಣಗಳು',
      ml: 'പ്രകൃതിദത്ത ചായങ്ങൾ',
      ta: 'இயற்கைச் சாயங்கள்',
      te: 'సహజ రంగులు',
      bn: 'প্রাকৃতিক ও ভেষজ রং',
    },
  },
  {
    key: 'blue_pottery',
    terms: {
      en: 'Quartz Blue Pottery',
      hi: 'जयपुर क्वार्ट्ज़ ब्लू पॉटरी',
      kn: 'ಜೈಪುರ ಕ್ವಾರ್ಟ್ಜ್ ನೀಲಿ ಪಾಟರಿ',
      ml: 'ജയ്പൂർ ക്വാർട്സ് ബ്ലൂ പോട്ടറി',
      ta: 'ஜெய்ப்பூர் குவார்ட்ஸ் நீல மட்பாண்டம்',
      te: 'జైపూర్ క్వార్ట్జ్ బ్లూ పాటరీ',
      bn: 'জয়পুর কোয়ার্টজ ব্লু পটারি',
    },
  },
  {
    key: 'dhokra',
    terms: {
      en: 'Dhokra Lost-Wax Casting',
      hi: 'ढोकरा लॉस्ट-वैक्स पीतल ढलाई',
      kn: 'ಢೋಕ್ರಾ ಮೇಣದ ಎರಕಹೊಯ್ಯುವ ಕಲೆ',
      ml: 'ധോക്ര ലോസ്റ്റ്-വാക്സ് ശിൽപകല',
      ta: 'தோக்ரா மெழுகு வார்ப்புக் கலை',
      te: 'ధోక్రా లాస్ట్-వ్యాక్స్ ఇత్తడి కళ',
      bn: 'ঢোকরা মোম-ঢালাই শিল্প',
    },
  },
  {
    key: 'ajrakh',
    terms: {
      en: 'Ajrakh',
      hi: 'अजरख',
      kn: 'ಅಜರಖ್',
      ml: 'അജ്റഖ്',
      ta: 'அஜ்ரக்',
      te: 'అజ్రఖ్',
      bn: 'আজরখ',
    },
  },
  {
    key: 'madhubani',
    terms: {
      en: 'Madhubani (Mithila) Painting',
      hi: 'मधुबनी (मिथिला) चित्रकला',
      kn: 'ಮಧುಬನಿ (ಮಿಥಿಲಾ) ಚಿತ್ರಕಲೆ',
      ml: 'മധുബനി (മിഥില) ചിത്രകല',
      ta: 'மதுபனி (மிதிலா) ஓவியம்',
      te: 'మధుబని (మిథిల) చిత్రలేఖనం',
      bn: 'মধুবনী (মিথিলা) চিত্রকলা',
    },
  },
  {
    key: 'pattachitra',
    terms: {
      en: 'Pattachitra',
      hi: 'पट्टचित्र',
      kn: 'ಪಟ್ಟಚಿತ್ರ',
      ml: 'പട്ടചിത്ര',
      ta: 'பட்டசித்திரம்',
      te: 'పట్టచిత్ర',
      bn: 'পটচিত্র',
    },
  },
];

export const LANGUAGE_DISPLAY_NAMES: Record<SupportedLanguage, string> = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  kn: 'Kannada (ಕನ್ನಡ)',
  ml: 'Malayalam (മലയാളം)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  bn: 'Bengali (বাংলা)',
};

/**
 * Formats target-language glossary lines for prompt injection so Gemini produces
 * standardized terminology across product listings, Craft DNA, and artisan bios.
 */
export function buildGlossaryInstructions(targetLang: SupportedLanguage): string {
  return CRAFT_TERMINOLOGY_GLOSSARY.map(
    (entry) => `- "${entry.terms.en}" -> "${entry.terms[targetLang]}"`,
  ).join('\n');
}
