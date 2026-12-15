// Deterministic offline normalization for native Indic scripts and Romanized
// regional craft queries across Hindi, Kannada, Malayalam, Tamil, Telugu, and Bengali.
// Zero paid API calls; runs prior to canonical CraftMitra keyword/facet extraction.

const INDIC_DIGIT_OFFSETS: Array<[number, number]> = [
  [0x0966, 0x096f], // Devanagari (Hindi)
  [0x0ce6, 0x0cef], // Kannada
  [0x0d66, 0x0d6f], // Malayalam
  [0x0be6, 0x0bef], // Tamil
  [0x0c66, 0x0c6f], // Telugu
  [0x09e6, 0x09ef], // Bengali
];

export function normalizeIndicDigits(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    let mapped = input[i];
    for (const [start, end] of INDIC_DIGIT_OFFSETS) {
      if (code >= start && code <= end) {
        mapped = String(code - start);
        break;
      }
    }
    out += mapped;
  }
  return out;
}

const REGIONAL_STOP_TOKENS = new Set([
  // Romanized Hindi / Bengali / South Indian fillers
  'ka',
  'ke',
  'ki',
  'ko',
  'kya',
  'hai',
  'hain',
  'ho',
  'mujhe',
  'mujhko',
  'chahiye',
  'chaahiye',
  'chahie',
  'dikhao',
  'dikhaiye',
  'batao',
  'wala',
  'wali',
  'wale',
  'mein',
  'aur',
  'bhi',
  'ek',
  'koi',
  'accha',
  'achha',
  'sundar',
  'khubsurat',
  'banaya',
  'hua',
  'hui',
  'nanage',
  'beku',
  'torisi',
  'torsi',
  'yava',
  'enikku',
  'venam',
  'veenum',
  'kaattu',
  'kattunga',
  'enakku',
  'vendum',
  'venum',
  'naaku',
  'kavali',
  'kavalandi',
  'chupinchu',
  'amake',
  'lagbe',
  'chai',
  'dekhao',
  'dekhan',
  'ar',
  'er',
  // Devanagari (Hindi)
  'मुझे',
  'को',
  'का',
  'के',
  'की',
  'में',
  'से',
  'और',
  'है',
  'हैं',
  'चाहिए',
  'दिखाओ',
  'दिखाइए',
  'बताओ',
  'वाला',
  'वाली',
  'वाले',
  'सुंदर',
  'अच्छा',
  'कोई',
  'एक',
  'हस्तशिल्प',
  'हस्तनिर्मित',
  // Kannada
  'ನನಗೆ',
  'ಬೇಕು',
  'ತೋರಿಸಿ',
  'ಮತ್ತು',
  'ಒಂದು',
  'ಇರುವ',
  'ಕರಕುಶಲ',
  // Malayalam
  'എനിക്ക്',
  'വേണം',
  'കാണിക്കൂ',
  'ഉള്ള',
  'ഒരു',
  'കരകൗശല',
  // Tamil
  'எனக்கு',
  'வேண்டும்',
  'காட்டு',
  'மற்றும்',
  'ஒரு',
  'கைவினை',
  // Telugu
  'నాకు',
  'కావాలి',
  'చూపించు',
  'మరియు',
  'ఒక',
  'హస్తకళ',
  // Bengali
  'আমাকে',
  'চাই',
  'লাগবে',
  'দেখান',
  'এবং',
  'একটি',
  'হস্তশিল্প',
]);

// Regional & Romanized token -> canonical English craft token(s).
// Keys must be lowercase. Multi-word regional phrases are matched separately below.
const TOKEN_MAP: Record<string, string> = {
  // Pottery / Clay / Terracotta
  mitti: 'terracotta',
  matka: 'pot',
  ghada: 'pot',
  kumhar: 'pottery',
  gamla: 'vase',
  kalash: 'urn',
  kalasham: 'urn',
  kunda: 'pot',
  kumbha: 'pot',
  mannu: 'terracotta',
  manpaanai: 'pottery',
  paanai: 'pot',
  mati: 'terracotta',
  matir: 'terracotta',
  phuldani: 'vase',
  fuldani: 'vase',
  मिट्टी: 'terracotta',
  मटका: 'pot',
  घड़ा: 'pot',
  गमला: 'vase',
  फूलदान: 'vase',
  कलश: 'urn',
  ಮಣ್ಣು: 'terracotta',
  ಮಣ್ಣಿನ: 'terracotta',
  ಕುಂಡ: 'pot',
  ಹೂದಾನಿ: 'vase',
  ಮಡಕೆ: 'pot',
  മണ്ണ്: 'terracotta',
  മൺപാത്രം: 'pottery',
  പാത്രം: 'pot',
  ഭരണി: 'urn',
  പൂപ്പാത്രം: 'vase',
  மண்: 'terracotta',
  பானை: 'pot',
  மண்பானை: 'pottery',
  ஜாடி: 'urn',
  పూలకుండీ: 'vase',
  మట్టి: 'terracotta',
  కుండ: 'pot',
  মাটি: 'terracotta',
  মাটির: 'terracotta',
  ফুলদানি: 'vase',
  কলস: 'urn',
  মৃৎশিল্প: 'pottery',

  // Brass / Bell Metal / Copper
  pittal: 'brass',
  pital: 'brass',
  peetal: 'brass',
  kansa: 'brass',
  kaansa: 'brass',
  kanchu: 'brass',
  pithala: 'brass',
  pithalai: 'brass',
  ittadi: 'brass',
  tamba: 'copper',
  tambe: 'copper',
  chemb: 'copper',
  chembu: 'copper',
  ragi: 'copper',
  पीतल: 'brass',
  कांसा: 'brass',
  तांबा: 'copper',
  तांबे: 'copper',
  ಹಿತ್ತಾಳೆ: 'brass',
  ಕಂಚು: 'brass',
  ತಾಮ್ರ: 'copper',
  പിച്ചള: 'brass',
  ഓട്: 'brass',
  ചെമ്പ്: 'copper',
  பித்தளை: 'brass',
  வெண்கலம்: 'brass',
  செம்பு: 'copper',
  ఇత్తడి: 'brass',
  కంచు: 'brass',
  రాగి: 'copper',
  পিতল: 'brass',
  কাঁসা: 'brass',
  তামা: 'copper',

  // Wood / Carved / Lacquerware
  lakdi: 'wood',
  lakadi: 'wood',
  kaath: 'wood',
  kath: 'wood',
  marada: 'wood',
  mara: 'wood',
  maram: 'wood',
  thadi: 'wood',
  gombegalu: 'wood',
  channapatna: 'channapatna',
  लकड़ी: 'wood',
  काठ: 'wood',
  ಮರ: 'wood',
  ಮರದ: 'wood',
  ಗೊಂಬೆಗಳು: 'wood',
  ಮರಕೆಲಸ: 'wood',
  മരം: 'wood',
  തടി: 'wood',
  മരപ്പണി: 'wood',
  மரம்: 'wood',
  மர: 'wood',
  చెక్క: 'wood',
  কাঠ: 'wood',
  কাঠের: 'wood',

  // Sculpture / Figurines
  murti: 'sculpture',
  moorti: 'sculpture',
  vigraham: 'sculpture',
  silai: 'sculpture',
  shilpam: 'sculpture',
  shilpa: 'sculpture',
  prathima: 'sculpture',
  putul: 'sculpture',
  मूर्ति: 'sculpture',
  ಮೂರ್ತಿ: 'sculpture',
  ಶಿಲ್ಪ: 'sculpture',
  ശില്പം: 'sculpture',
  പ്രതിമ: 'sculpture',
  சிலை: 'sculpture',
  சிற்பம்: 'sculpture',
  ವಿಗ್ರಹ: 'sculpture',
  విగ్రహం: 'sculpture',
  శిల్పం: 'sculpture',
  মূর্তি: 'sculpture',
  পুতুল: 'sculpture',

  // Lamps & Lighting
  diya: 'lamp',
  deep: 'lamp',
  deepak: 'lamp',
  vilakku: 'lamp',
  kuthuvilakku: 'lamp',
  deepam: 'lamp',
  jyoti: 'lamp',
  lalten: 'lantern',
  दीया: 'lamp',
  दीपक: 'lamp',
  लालटेन: 'lantern',
  ದೀಪ: 'lamp',
  ವಿಳಕ್ಕು: 'lamp',
  വിളക്ക്: 'lamp',
  ദീപം: 'lamp',
  விளக்கு: 'lamp',
  தீபம்: 'lamp',
  దీపం: 'lamp',
  ప్రమిద: 'lamp',
  প্রদীপ: 'lamp',
  লণ্ঠন: 'lantern',

  // Textiles / Silk / Cotton / Stoles / Bags / Bowls
  kapda: 'textiles',
  kapde: 'textiles',
  vastra: 'textiles',
  vastram: 'textiles',
  resham: 'silk',
  reshami: 'silk',
  pattu: 'silk',
  sooti: 'cotton',
  suti: 'cotton',
  paruthi: 'cotton',
  karpas: 'cotton',
  dupatta: 'stole',
  odhni: 'stole',
  shaal: 'stole',
  chadar: 'stole',
  thaila: 'bag',
  jhola: 'bag',
  sanchi: 'bag',
  basta: 'bag',
  katora: 'bowl',
  katori: 'bowl',
  कपड़ा: 'textiles',
  कपड़े: 'textiles',
  रेशम: 'silk',
  रेशमी: 'silk',
  सूती: 'cotton',
  दुपट्टा: 'stole',
  शाल: 'stole',
  थैला: 'bag',
  कटोरा: 'bowl',
  बगुचा: 'bag',
  ಬಟ್ಟೆ: 'textiles',
  ರೇಷ್ಮೆ: 'silk',
  ಹತ್ತಿ: 'cotton',
  ಶಾಲು: 'stole',
  ಚೀಲ: 'bag',
  ಬಟ್ಟಲು: 'bowl',
  തുണി: 'textiles',
  പട്ട്: 'silk',
  കോട്ടൺ: 'cotton',
  ഷാൾ: 'stole',
  സഞ്ചി: 'bag',
  പാത്രങ്ങൾ: 'bowl',
  துணி: 'textiles',
  பட்டு: 'silk',
  பருத்தி: 'cotton',
  சால்வை: 'stole',
  பை: 'bag',
  கிண்ணம்: 'bowl',
  వస్త్రం: 'textiles',
  పట్టు: 'silk',
  నూలు: 'cotton',
  శాలువా: 'stole',
  సంచి: 'bag',
  గిన్నె: 'bowl',
  কাপড়: 'textiles',
  রেশম: 'silk',
  সুতি: 'cotton',
  শাল: 'stole',
  ব্যাগ: 'bag',
  থলে: 'bag',
  বাটি: 'bowl',

  // Paintings / Scroll / Wall
  chitra: 'painting',
  chitrakala: 'painting',
  tasveer: 'painting',
  oviyam: 'painting',
  chobi: 'painting',
  deewar: 'wall',
  चित्र: 'painting',
  चित्रकला: 'painting',
  तस्वीर: 'painting',
  पेंटिंग: 'painting',
  दीवार: 'wall',
  ಚಿತ್ರ: 'painting',
  ಚಿತ್ರಕಲೆ: 'painting',
  ಗೋಡೆ: 'wall',
  ചിത്രം: 'painting',
  ഓவியം: 'painting',
  ചുമർ: 'wall',
  ஓவியம்: 'painting',
  சுவர்: 'wall',
  చిత్రం: 'painting',
  గోడ: 'wall',
  চিত্র: 'painting',
  ছবি: 'painting',
  দেওয়াল: 'wall',

  // Upcycled / Trash into Art / Customizable / Gift
  kachra: 'upcycled',
  kabadi: 'upcycled',
  punarchakran: 'upcycled',
  manpasand: 'customizable',
  tohfa: 'gift',
  uphar: 'gift',
  upahaar: 'gift',
  bhet: 'gift',
  udugore: 'gift',
  sammanam: 'gift',
  parisu: 'gift',
  bahumati: 'gift',
  कचरा: 'upcycled',
  पुनर्चक्रित: 'upcycled',
  अपसाइकिल: 'upcycled',
  कस्टम: 'customizable',
  मनपसंद: 'customizable',
  उपहार: 'gift',
  तोहफा: 'gift',
  भेंट: 'gift',
  ತ್ಯಾಜ್ಯ: 'upcycled',
  ಮರುಬಳಕೆ: 'upcycled',
  ಕಸ್ಟಮ್: 'customizable',
  ಉಡುಗೊರೆ: 'gift',
  മാലിന്യം: 'upcycled',
  പുനരുപയോഗം: 'upcycled',
  ഇഷ്ടാനുസൃത: 'customizable',
  സമ്മാനം: 'gift',
  கழிவு: 'upcycled',
  மறுசுழற்சி: 'upcycled',
  பரிசு: 'gift',
  వ్యర్థం: 'upcycled',
  పునర్వినియోగం: 'upcycled',
  బహుమతి: 'gift',
  বর্জ্য: 'upcycled',
  পুনর্ব্যবহৃত: 'upcycled',
  কাস্টম: 'customizable',
  উপহার: 'gift',

  // Colours
  neela: 'cobalt blue',
  neeli: 'cobalt blue',
  nila: 'cobalt blue',
  neel: 'indigo',
  asmani: 'blue',
  नीला: 'cobalt blue',
  नीली: 'cobalt blue',
  ನೀಲಿ: 'cobalt blue',
  നീല: 'cobalt blue',
  நீலம்: 'cobalt blue',
  நீல: 'cobalt blue',
  నీలం: 'cobalt blue',
  নীল: 'cobalt blue',

  laal: 'crimson red',
  lal: 'crimson red',
  kempu: 'crimson red',
  chuvappu: 'crimson red',
  sevappu: 'crimson red',
  erupu: 'crimson red',
  लाल: 'crimson red',
  ಕೆಂಪು: 'crimson red',
  ചുവപ്പ്: 'crimson red',
  சிவப்பு: 'crimson red',
  ఎరుపు: 'crimson red',
  লাল: 'crimson red',

  sunehra: 'gold',
  sonali: 'gold',
  peela: 'saffron yellow',
  pila: 'saffron yellow',
  kesariya: 'saffron',
  bangaru: 'gold',
  manjal: 'saffron yellow',
  pasupu: 'saffron yellow',
  सुनहरा: 'gold',
  सोना: 'gold',
  पीला: 'saffron yellow',
  केसरिया: 'saffron',
  ಚಿನ್ನದ: 'gold',
  ಹಳದಿ: 'saffron yellow',
  സ്വർണ്ണ: 'gold',
  മഞ്ഞ: 'saffron yellow',
  தங்கம்: 'gold',
  மஞ்சள்: 'saffron yellow',
  బంగారు: 'gold',
  పసుపు: 'saffron yellow',
  সোনালি: 'gold',
  হলুদ: 'saffron yellow',

  // Motifs
  phool: 'floral',
  pushpa: 'floral',
  huvu: 'floral',
  poovu: 'floral',
  puvvu: 'floral',
  kamal: 'lotus',
  mor: 'peacock',
  mayura: 'peacock',
  mayil: 'peacock',
  nemali: 'peacock',
  moyur: 'peacock',
  फूल: 'floral',
  कमल: 'lotus',
  मोर: 'peacock',
  ಹೂವು: 'floral',
  ತಾವರೆ: 'lotus',
  ನವಿಲು: 'peacock',
  പൂ: 'floral',
  താമര: 'lotus',
  മയിൽ: 'peacock',
  பூ: 'floral',
  தாமரை: 'lotus',
  மயில்: 'peacock',
  పువ్వు: 'floral',
  తామర: 'lotus',
  నెమలి: 'peacock',
  ফুল: 'floral',
  পদ্ম: 'lotus',
  ময়ূর: 'peacock',

  // Major Craft Hubs in native scripts
  जयपुर: 'jaipur',
  जोधपुर: 'jaipur',
  कोच्चि: 'kochi',
  मधुबनी: 'madhubani',
  कच्छ: 'kutch',
  भुज: 'bhuj',
  बस्तर: 'bastar',
  पुरी: 'puri',
  चन्नापटना: 'channapatna',
  राजस्थान: 'rajasthan',
  कर्नाटक: 'karnataka',
  केरल: 'kerala',
  गुजरात: 'gujarat',
  बिहार: 'bihar',
  ओडिशा: 'odisha',
  ಜೈಪುರ: 'jaipur',
  ಚನ್ನಪಟ್ಟಣ: 'channapatna',
  ಕರ್ನಾಟಕ: 'karnataka',
  ಕೊಚ್ಚಿ: 'kochi',
  മധുബനി: 'madhubani',
  കൊച്ചി: 'kochi',
  കേരളം: 'kerala',
  ജയ്പൂർ: 'jaipur',
  ஜெய்ப்பூர்: 'jaipur',
  கொச்சி: 'kochi',
  జైపూర్: 'jaipur',
  కొచ్చి: 'kochi',
  জয়পুর: 'jaipur',
  কোচি: 'kochi',
  মধুবনী: 'madhubani',
};

const UNDER_PHRASE_RE =
  /(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?\s*(?:rupaye|rupaiye|rupees|rs|inr|rupiya|taka|रुपये|रुपए|ರೂಪಾಯಿ|രൂപ|ரூபாய்|రూపాయలు|টাকা)?\s*(?:ke\s+neeche|ke\s+niche|se\s+kam|ke\s+andar|ke\s+bhitar|tak|olage|kadime|kizh|ulla|thazhe|kuravu|lopu|takkuva|modhye|niche|kom|के\s+नीचे|से\s+कम|के\s+अंदर|तक|ಒಳಗೆ|ಕಡಿಮೆ|താഴെ|കുറവ്|കുറഞ്ഞത്|குறைவாக|உள்|கீழ்|లోపు|తక్కువ|নিচে|কম|মধ্যে)/gi;

const ABOVE_PHRASE_RE =
  /(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?\s*(?:rupaye|rupaiye|rupees|rs|inr|rupiya|taka|रुपये|रुपए|ರೂಪಾಯಿ|രൂപ|ரூபாய்|రూపాయలు|টাকা)?\s*(?:ke\s+upar|se\s+zyada|se\s+jyada|se\s+adhik|mele|mel|munde|kooduthal|adhikam|ekkuva|beshi|upore|के\s+ऊपर|से\s+ज्यादा|से\s+अधिक|ಮೇಲೆ|മുകളിൽ|മേലെ|மேல்|అధికంగా|పైన|বেশি|উপরে)/gi;

const CURRENCY_WORD_RE =
  /(?:^|\s)(?:rupaye|rupaiye|rupiya|taka|रुपये|रुपए|ರೂಪಾಯಿ|രൂപ|ரூபாய்|రూపాయలు|টাকা)(?=$|\s)/gi;

/**
 * Expands and normalizes native-script and Romanized regional craft queries into
 * canonical CraftMitra English search syntax (preserving ASCII English intact).
 */
export function normalizeMultilingualCraftQuery(rawQuery: string): string {
  const trimmed = rawQuery.trim();
  if (!trimmed) return '';

  // 1. Normalize native Indic digits to ASCII digits
  let normalized = normalizeIndicDigits(trimmed);

  // 2. Normalize regional postposition price constraints ("3000 ke neeche", "2500 ಒಳಗೆ")
  normalized = normalized.replace(
    UNDER_PHRASE_RE,
    (_m, num: string, k?: string) => ` under ${num}${k || ''} `,
  );
  normalized = normalized.replace(
    ABOVE_PHRASE_RE,
    (_m, num: string, k?: string) => ` above ${num}${k || ''} `,
  );

  // 3. Normalize regional currency tokens
  normalized = normalized.replace(CURRENCY_WORD_RE, ' rupees ');

  // 4. Token-wise translation/transliteration mapping without altering punctuation structure
  const parts = normalized.split(/(\s+|[₹,?!.;:()|।]+)/);
  const mappedParts: string[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (/^(\s+|[₹,?!.;:()|।]+)$/.test(part)) {
      mappedParts.push(part);
      continue;
    }

    const lower = part.toLowerCase();
    if (REGIONAL_STOP_TOKENS.has(lower)) {
      continue;
    }

    const mapped = TOKEN_MAP[lower];
    if (mapped) {
      mappedParts.push(mapped);
    } else {
      mappedParts.push(part);
    }
  }

  return mappedParts.join('').replace(/\s+/g, ' ').trim();
}
