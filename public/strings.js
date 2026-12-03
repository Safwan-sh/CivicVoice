'use strict';
const LANGS = {
  en: { label: 'English', code: 'en-IN' },
  hi: { label: 'हिन्दी', code: 'hi-IN' },
  mr: { label: 'मराठी', code: 'mr-IN' },
  kn: { label: 'ಕನ್ನಡ', code: 'kn-IN' }
};
const CATS = ['road', 'garbage', 'water', 'light', 'drain'];
const STATUSES = ['Registered', 'Under Review', 'Assigned', 'Work in Progress', 'Resolved', 'Reopened'];
// Keyword rules (no AI model, no keys). Covers English, Hindi, Marathi, Kannada and mixed speech.
const KW = {
  road: /pothole|pot ?hole|road|crack|gaddha|gadda|sadak|rasta|khadda|खड्डा|गड्ढा|सड़क|रस्ता|रास्ता|पॉट ?होल|पोट ?होल|पाटोल|पोट्फोलू|रोड|क्रैक|ರಸ್ತೆ|ಗುಂಡಿ|ಪಾಟ್ ?ಹೋಲ್|ಪೊಟ್ ?ಹೋಲ್|ಪೋಟ್ಫೋಲೂ|ರೋಡ್/i,
  garbage: /garbage|waste|trash|dustbin|litter|kachra|kasa|कचरा|कूड़ा|कचऱ्या|गार्बेज|डस्टबिन|ಕಸ|ಗಾರ್ಬೇಜ್|ಡಸ್ಟ್‌ಬಿನ್/i,
  water: /water|tap|pipe|leak|supply|paani|pani|neeru|नल|पानी|पाणी|वाटर|पाइप|लीक|ನೀರು|ನಲ್ಲಿ|ವಾಟರ್|ಪೈಪ್|ಲೀಕ್/i,
  light: /street ?light|lamp|bulb|light|batti|बत्ती|लाइट|दिवा|ದೀಪ|ಲೈಟ್|ಸ್ಟ್ರೀಟ್/i,
  drain: /drain|sewage|sewer|gutter|nali|नाली|गटार|सीवर|ड्रेन|ड्रेनेज|ಚರಂಡಿ|ಡ್ರೈನ್|ಡ್ರೈನೇಜ್/i
};
const LM = /((?:\S+\s+){1,3})(?:ke paas|ke bahar|ke samne|के पास|के बाहर|के सामने|जवळ|ಹತ್ತಿರ)|(?:near|opposite|outside|behind|next to)\s+([^,.]{3,40})/i;
const NO = /\b(no|nope|not|nahi|nahin|nahi|naahi|illa|still|abhi bhi)\b|नहीं|नाही|ಇಲ್ಲ/i;
const YES = /\b(yes|yeah|yep|fixed|done|haan|haa|ha|hoy|houdu)\b|हाँ|हां|हो|होय|ಹೌದು/i;
const UNSURE = /not sure|pakka nahi|nahi pata|पक्का नहीं|खात्री नाही|ಖಚಿತವಿಲ್ಲ/i;
const S = {
  en: {
    tap: 'Tap & Speak to Report', stop: 'Listening… tap to stop', type: 'Type instead', saved: 'Saved Complaints', home: 'Home',
    ph: 'Speak or type here', send: 'Send', askDesc: 'Please describe the problem.', askArea: 'Which area is this in?',
    askLm: 'Is there a landmark nearby? You can say "I am not sure".', noted: 'I noted {c}.', pick: 'Please choose the category that fits best.',
    which: 'Did you mean one of these?', evQ: 'Optional: add a photo, your location or a voice note.', photo: 'Add photo', loc: 'Share location',
    note: 'Voice note', remove: 'Remove', review: 'Please check your complaint', cat: 'Category', desc: 'Description', area: 'Area',
    lm: 'Landmark', lang: 'Language', ev: 'Evidence', none: 'None', demo: 'Demo only - this does not submit to a government portal.',
    confirm: 'Confirm and Save', draft: 'Save draft offline', done: 'Saved. Your demo ID is CV-DEMO-{id}. Status: Recorded in Janamitra demo.',
    noise: 'There was background noise. Please repeat just the area name, or type it below.', silence: 'I did not catch that. Tap to speak again or type below.',
    nf: 'I could not find ID {id}. Say the last four digits again or tap your complaint below.', st: 'Complaint {id} status: {s}.',
    rq: 'This complaint is marked Resolved. Has the {c} problem been fixed?', fixed: 'Yes, Fixed', still: 'No, Still an Issue',
    reo: 'Got it. I have marked this complaint as Reopened and saved your feedback.', thx: 'Thank you for confirming.',
    off: 'Offline Mode - saving locally', offb: 'Saved Offline - Not Yet Confirmed', rev: 'Review and confirm', elder: 'Elder mode (large text)',
    read: 'Read aloud', speed: 'Speed', repeat: 'Repeat', empty: 'No saved complaints yet.', unsure: 'I am not sure',
    cats: { road: 'Road damage / potholes', garbage: 'Garbage accumulation', water: 'Water-supply issue', light: 'Streetlight not working', drain: 'Drainage / sewage issue' }
  },
  hi: {
    tap: 'बोलने के लिए दबाएँ', stop: 'सुन रहा हूँ… रोकने के लिए दबाएँ', type: 'टाइप करें', saved: 'सहेजी शिकायतें', home: 'होम',
    ph: 'यहाँ बोलें या लिखें', send: 'भेजें', askDesc: 'कृपया समस्या बताइए।', askArea: 'यह किस इलाके में है?',
    askLm: 'पास में कोई पहचान की जगह है? आप "पक्का नहीं" कह सकते हैं।', noted: 'मैंने {c} नोट किया है।', pick: 'कृपया सही श्रेणी चुनिए।',
    which: 'क्या आपका मतलब इनमें से कोई है?', evQ: 'वैकल्पिक: फोटो, लोकेशन या आवाज़ नोट जोड़ें।', photo: 'फोटो जोड़ें', loc: 'लोकेशन साझा करें',
    note: 'आवाज़ नोट', remove: 'हटाएँ', review: 'कृपया अपनी शिकायत जाँचें', cat: 'श्रेणी', desc: 'विवरण', area: 'इलाका',
    lm: 'पहचान की जगह', lang: 'भाषा', ev: 'सबूत', none: 'कोई नहीं', demo: 'सिर्फ़ डेमो - यह किसी सरकारी पोर्टल पर जमा नहीं होती।',
    confirm: 'पक्का करें और सहेजें', draft: 'ऑफ़लाइन ड्राफ़्ट सहेजें', done: 'सहेज ली गई। आपकी डेमो आईडी CV-DEMO-{id} है। स्थिति: Janamitra डेमो में दर्ज।',
    noise: 'आसपास शोर था। कृपया सिर्फ़ इलाके का नाम दोबारा बोलें, या नीचे टाइप करें।', silence: 'मुझे सुनाई नहीं दिया। दोबारा बोलने के लिए दबाएँ या नीचे टाइप करें।',
    nf: 'आईडी {id} नहीं मिली। आखिरी चार अंक फिर बोलें या नीचे अपनी शिकायत चुनें।', st: 'शिकायत {id} की स्थिति: {s}।',
    rq: 'यह शिकायत Resolved दिख रही है। क्या {c} की समस्या ठीक हो गई?', fixed: 'हाँ, ठीक हुआ', still: 'नहीं, अभी भी समस्या है',
    reo: 'ठीक है। मैंने शिकायत को Reopened कर दिया और आपकी प्रतिक्रिया सहेज ली।', thx: 'पुष्टि के लिए धन्यवाद।',
    off: 'ऑफ़लाइन मोड - फ़ोन में सहेज रहे हैं', offb: 'ऑफ़लाइन सहेजा - अभी पुष्ट नहीं', rev: 'जाँचें और पक्का करें', elder: 'बड़ा टेक्स्ट',
    read: 'बोलकर सुनाएँ', speed: 'गति', repeat: 'दोहराएँ', empty: 'अभी कोई शिकायत नहीं।', unsure: 'पक्का नहीं',
    cats: { road: 'सड़क खराब / गड्ढे', garbage: 'कचरे का ढेर', water: 'पानी की समस्या', light: 'स्ट्रीटलाइट बंद', drain: 'नाली / सीवर की समस्या' }
  },
  mr: {
    tap: 'बोलण्यासाठी दाबा', stop: 'ऐकत आहे… थांबवण्यासाठी दाबा', type: 'टाइप करा', saved: 'जतन केलेल्या तक्रारी', home: 'मुख्यपृष्ठ',
    ph: 'इथे बोला किंवा लिहा', send: 'पाठवा', askDesc: 'कृपया समस्या सांगा.', askArea: 'हे कोणत्या भागात आहे?',
    askLm: 'जवळ एखादी खूण आहे का? तुम्ही "खात्री नाही" म्हणू शकता.', noted: 'मी {c} नोंदवले आहे.', pick: 'कृपया योग्य प्रकार निवडा.',
    which: 'तुम्हाला यापैकी काही म्हणायचे आहे का?', evQ: 'पर्यायी: फोटो, लोकेशन किंवा आवाजाची नोंद जोडा.', photo: 'फोटो जोडा', loc: 'लोकेशन शेअर करा',
    note: 'आवाजाची नोंद', remove: 'काढा', review: 'कृपया तुमची तक्रार तपासा', cat: 'प्रकार', desc: 'वर्णन', area: 'भाग',
    lm: 'जवळची खूण', lang: 'भाषा', ev: 'पुरावा', none: 'काही नाही', demo: 'फक्त डेमो - ही तक्रार सरकारी पोर्टलवर सादर होत नाही.',
    confirm: 'निश्चित करा आणि जतन करा', draft: 'ऑफलाइन मसुदा जतन करा', done: 'जतन झाले. तुमचा डेमो आयडी CV-DEMO-{id} आहे. स्थिती: Janamitra डेमोमध्ये नोंद.',
    noise: 'आजूबाजूला आवाज होता. कृपया फक्त भागाचे नाव पुन्हा सांगा, किंवा खाली टाइप करा.', silence: 'मला ऐकू आले नाही. पुन्हा बोलण्यासाठी दाबा किंवा खाली टाइप करा.',
    nf: 'आयडी {id} सापडला नाही. शेवटचे चार अंक पुन्हा सांगा किंवा खाली तक्रार निवडा.', st: 'तक्रार {id} ची स्थिती: {s}.',
    rq: 'ही तक्रार Resolved दाखवत आहे. {c} ची समस्या सुटली का?', fixed: 'हो, सुटली', still: 'नाही, अजूनही समस्या आहे',
    reo: 'ठीक आहे. मी तक्रार Reopened केली आणि तुमचा अभिप्राय जतन केला.', thx: 'पुष्टीबद्दल धन्यवाद.',
    off: 'ऑफलाइन मोड - फोनमध्ये जतन करत आहे', offb: 'ऑफलाइन जतन - अजून निश्चित नाही', rev: 'तपासा आणि निश्चित करा', elder: 'मोठा मजकूर',
    read: 'वाचून दाखवा', speed: 'गती', repeat: 'पुन्हा सांगा', empty: 'अजून कोणतीही तक्रार नाही.', unsure: 'खात्री नाही',
    cats: { road: 'रस्ता खराब / खड्डे', garbage: 'कचऱ्याचा ढीग', water: 'पाणी पुरवठा समस्या', light: 'पथदिवा बंद', drain: 'गटार / सांडपाणी समस्या' }
  },
  kn: {
    tap: 'ಮಾತನಾಡಲು ಒತ್ತಿ', stop: 'ಆಲಿಸುತ್ತಿದ್ದೇನೆ… ನಿಲ್ಲಿಸಲು ಒತ್ತಿ', type: 'ಟೈಪ್ ಮಾಡಿ', saved: 'ಉಳಿಸಿದ ದೂರುಗಳು', home: 'ಮುಖಪುಟ',
    ph: 'ಇಲ್ಲಿ ಮಾತನಾಡಿ ಅಥವಾ ಬರೆಯಿರಿ', send: 'ಕಳುಹಿಸಿ', askDesc: 'ದಯವಿಟ್ಟು ಸಮಸ್ಯೆಯನ್ನು ಹೇಳಿ.', askArea: 'ಇದು ಯಾವ ಪ್ರದೇಶದಲ್ಲಿದೆ?',
    askLm: 'ಹತ್ತಿರ ಯಾವುದಾದರೂ ಗುರುತಿನ ಸ್ಥಳವಿದೆಯೇ? "ಖಚಿತವಿಲ್ಲ" ಎನ್ನಬಹುದು.', noted: 'ನಾನು {c} ಎಂದು ಗುರುತಿಸಿದ್ದೇನೆ.', pick: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ವರ್ಗ ಆರಿಸಿ.',
    which: 'ಇವುಗಳಲ್ಲಿ ಯಾವುದನ್ನು ಹೇಳುತ್ತಿದ್ದೀರಿ?', evQ: 'ಐಚ್ಛಿಕ: ಫೋಟೋ, ಸ್ಥಳ ಅಥವಾ ಧ್ವನಿ ಟಿಪ್ಪಣಿ ಸೇರಿಸಿ.', photo: 'ಫೋಟೋ ಸೇರಿಸಿ', loc: 'ಸ್ಥಳ ಹಂಚಿ',
    note: 'ಧ್ವನಿ ಟಿಪ್ಪಣಿ', remove: 'ತೆಗೆಯಿರಿ', review: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ದೂರನ್ನು ಪರಿಶೀಲಿಸಿ', cat: 'ವರ್ಗ', desc: 'ವಿವರ', area: 'ಪ್ರದೇಶ',
    lm: 'ಗುರುತಿನ ಸ್ಥಳ', lang: 'ಭಾಷೆ', ev: 'ಸಾಕ್ಷ್ಯ', none: 'ಯಾವುದೂ ಇಲ್ಲ', demo: 'ಡೆಮೊ ಮಾತ್ರ - ಇದು ಸರ್ಕಾರಿ ಪೋರ್ಟಲ್‌ಗೆ ಸಲ್ಲಿಕೆಯಾಗುವುದಿಲ್ಲ.',
    confirm: 'ಖಚಿತಪಡಿಸಿ ಮತ್ತು ಉಳಿಸಿ', draft: 'ಆಫ್‌ಲೈನ್ ಡ್ರಾಫ್ಟ್ ಉಳಿಸಿ', done: 'ಉಳಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಡೆಮೊ ಐಡಿ CV-DEMO-{id}. ಸ್ಥಿತಿ: Janamitra ಡೆಮೊದಲ್ಲಿ ದಾಖಲಾಗಿದೆ.',
    noise: 'ಸುತ್ತಲೂ ಶಬ್ದವಿತ್ತು. ದಯವಿಟ್ಟು ಪ್ರದೇಶದ ಹೆಸರನ್ನು ಮಾತ್ರ ಮತ್ತೆ ಹೇಳಿ, ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.', silence: 'ನನಗೆ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಮಾತನಾಡಲು ಒತ್ತಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    nf: 'ಐಡಿ {id} ಸಿಗಲಿಲ್ಲ. ಕೊನೆಯ ನಾಲ್ಕು ಅಂಕಿಗಳನ್ನು ಮತ್ತೆ ಹೇಳಿ ಅಥವಾ ಕೆಳಗಿನಿಂದ ದೂರನ್ನು ಆರಿಸಿ.', st: 'ದೂರು {id} ಸ್ಥಿತಿ: {s}.',
    rq: 'ಈ ದೂರು Resolved ಎಂದು ತೋರಿಸುತ್ತಿದೆ. {c} ಸಮಸ್ಯೆ ಸರಿಯಾಯಿತೇ?', fixed: 'ಹೌದು, ಸರಿಯಾಗಿದೆ', still: 'ಇಲ್ಲ, ಇನ್ನೂ ಸಮಸ್ಯೆ ಇದೆ',
    reo: 'ಸರಿ. ನಾನು ದೂರನ್ನು Reopened ಮಾಡಿ ನಿಮ್ಮ ಪ್ರತಿಕ್ರಿಯೆಯನ್ನು ಉಳಿಸಿದ್ದೇನೆ.', thx: 'ದೃಢೀಕರಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ.',
    off: 'ಆಫ್‌ಲೈನ್ ಮೋಡ್ - ಫೋನ್‌ನಲ್ಲಿ ಉಳಿಸುತ್ತಿದೆ', offb: 'ಆಫ್‌ಲೈನ್ ಉಳಿಸಲಾಗಿದೆ - ಇನ್ನೂ ದೃಢಪಟ್ಟಿಲ್ಲ', rev: 'ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಖಚಿತಪಡಿಸಿ', elder: 'ದೊಡ್ಡ ಅಕ್ಷರ',
    read: 'ಓದಿ ಹೇಳಿ', speed: 'ವೇಗ', repeat: 'ಮತ್ತೆ ಹೇಳಿ', empty: 'ಇನ್ನೂ ಯಾವುದೇ ದೂರುಗಳಿಲ್ಲ.', unsure: 'ಖಚಿತವಿಲ್ಲ',
    cats: { road: 'ರಸ್ತೆ ಹಾನಿ / ಗುಂಡಿಗಳು', garbage: 'ಕಸ ಸಂಗ್ರಹ', water: 'ನೀರು ಪೂರೈಕೆ ಸಮಸ್ಯೆ', light: 'ಬೀದಿ ದೀಪ ಕೆಟ್ಟಿದೆ', drain: 'ಚರಂಡಿ / ಒಳಚರಂಡಿ ಸಮಸ್ಯೆ' }
  }
};

// Extra strings for the refined build
Object.assign(S.en, {
  title: 'Title', cid: 'Complaint ID', notes: 'Notifications', formal: 'Formal description for authorities', copy: 'Copy', back: 'Back',
  allow: 'Allow notifications', photoQ: 'I cannot recognise photos by myself. What does this photo show?',
  askDesc2: 'Please describe it in a few words and say the nearest landmark.', rvw: 'Your complaint is still under review.',
  askId: 'Which complaint? Say the 4-digit ID or tap one below.', novoice: 'This device has no voice for this language, so replies are shown as text only.',
  autosend: 'Sending in 3 seconds. Tap the box to edit.', tip: 'Tip: dictation tools like Wispr Flow also work in this box.', open: 'Open',
  notedWithArea: 'I noted {c} in {a}.',
  repeatAlert: 'I could not recognize a civic issue in what you said. Please repeat your problem clearly (for example: pothole/road damage, garbage, water supply, streetlight, or drainage).'
});
Object.assign(S.hi, {
  title: 'शीर्षक', cid: 'शिकायत आईडी', notes: 'सूचनाएँ', formal: 'अधिकारियों के लिए औपचारिक विवरण', copy: 'कॉपी करें', back: 'वापस',
  allow: 'सूचनाएँ चालू करें', photoQ: 'मैं फोटो खुद नहीं पहचान सकता। यह फोटो किस बारे में है?',
  askDesc2: 'कृपया थोड़े शब्दों में बताइए और सबसे पास की पहचान की जगह बताइए।', rvw: 'आपकी शिकायत अभी समीक्षा में है।',
  askId: 'कौन सी शिकायत? 4 अंकों की आईडी बोलें या नीचे चुनें।', novoice: 'इस फ़ोन में इस भाषा की आवाज़ नहीं है, इसलिए जवाब सिर्फ़ लिखे दिखेंगे।',
  autosend: '3 सेकंड में भेज रहा हूँ। बदलने के लिए बॉक्स दबाइए।', tip: 'सुझाव: Wispr Flow जैसे डिक्टेशन टूल भी इस बॉक्स में काम करते हैं।', open: 'खोलें',
  notedWithArea: 'मैंने {a} में {c} नोट किया है।',
  repeatAlert: 'आपकी बात में कोई नागरिक समस्या समझ नहीं आई। कृपया अपनी समस्या दोबारा स्पष्ट रूप से बोलें या लिखें (जैसे: सड़क/गड्ढा, कचरा, पानी की समस्या, स्ट्रीटलाइट, या नाली)।'
});
Object.assign(S.mr, {
  title: 'शीर्षक', cid: 'तक्रार आयडी', notes: 'सूचना', formal: 'अधिकाऱ्यांसाठी औपचारिक वर्णन', copy: 'कॉपी करा', back: 'मागे',
  allow: 'सूचना चालू करा', photoQ: 'मला फोटो स्वतः ओळखता येत नाही. हा फोटो कशाबद्दल आहे?',
  askDesc2: 'कृपया थोडक्यात सांगा आणि जवळची खूण सांगा.', rvw: 'तुमची तक्रार अजूनही तपासणीत आहे.',
  askId: 'कोणती तक्रार? ४ अंकी आयडी सांगा किंवा खाली निवडा.', novoice: 'या फोनमध्ये या भाषेचा आवाज नाही, त्यामुळे उत्तरे फक्त लिखित दिसतील.',
  autosend: '३ सेकंदात पाठवत आहे. बदलण्यासाठी बॉक्सला स्पर्श करा.', tip: 'टीप: Wispr Flow सारखी डिक्टेशन साधनेही या बॉक्समध्ये चालतात.', open: 'उघडा',
  notedWithArea: 'मी {a} येथे {c} नोंदवले आहे.',
  repeatAlert: 'तुमच्या बोलण्यातून नागरी समस्या ओळखता आली नाही. कृपया तुमची समस्या पुन्हा स्पष्टपणे सांगा (उदा. रस्ता/खड्डा, कचरा, पाणीपुरवठा, पथदिवा किंवा गटार).'
});
Object.assign(S.kn, {
  title: 'ಶೀರ್ಷಿಕೆ', cid: 'ದೂರು ಐಡಿ', notes: 'ಅಧಿಸೂಚನೆಗಳು', formal: 'ಅಧಿಕಾರಿಗಳಿಗಾಗಿ ಔಪಚಾರಿಕ ವಿವರ', copy: 'ನಕಲಿಸಿ', back: 'ಹಿಂದೆ',
  allow: 'ಅಧಿಸೂಚನೆ ಅನುಮತಿಸಿ', photoQ: 'ನನಗೆ ಫೋಟೋವನ್ನು ತಾನೇ ಗುರುತಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ. ಈ ಫೋಟೋ ಯಾವುದರ ಬಗ್ಗೆ?',
  askDesc2: 'ದಯವಿಟ್ಟು ಕೆಲವು ಪದಗಳಲ್ಲಿ ಹೇಳಿ ಮತ್ತು ಹತ್ತಿರದ ಗುರುತಿನ ಸ್ಥಳ ಹೇಳಿ.', rvw: 'ನಿಮ್ಮ ದೂರು ಇನ್ನೂ ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ.',
  askId: 'ಯಾವ ದೂರು? 4 ಅಂಕಿಯ ಐಡಿ ಹೇಳಿ ಅಥವಾ ಕೆಳಗೆ ಆರಿಸಿ.', novoice: 'ಈ ಫೋನ್‌ನಲ್ಲಿ ಈ ಭಾಷೆಯ ಧ್ವನಿ ಇಲ್ಲ, ಆದ್ದರಿಂದ ಉತ್ತರಗಳು ಬರಹದಲ್ಲಿ ಮಾತ್ರ ಕಾಣುತ್ತವೆ.',
  autosend: '3 ಸೆಕೆಂಡ್‌ನಲ್ಲಿ ಕಳುಹಿಸುತ್ತಿದ್ದೇನೆ. ಬದಲಿಸಲು ಬಾಕ್ಸ್ ಒತ್ತಿ.', tip: 'ಸಲಹೆ: Wispr Flow ಮುಂತಾದ ಡಿಕ್ಟೇಶನ್ ಸಾಧನಗಳೂ ಈ ಬಾಕ್ಸ್‌ನಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತವೆ.', open: 'ತೆರೆಯಿರಿ',
  notedWithArea: 'ನಾನು {a} ಪ್ರದೇಶದಲ್ಲಿ {c} ಎಂದು ಗುರುತಿಸಿದ್ದೇನೆ.',
  repeatAlert: 'ನೀವು ಹೇಳಿದ ಮಾತಿನಲ್ಲಿ ಯಾವುದೇ ನಾಗರಿಕ ಸಮಸ್ಯೆ ಗುರುತಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಸಮಸ್ಯೆಯನ್ನು ಮತ್ತೆ ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ (ಉದಾ: ರಸ್ತೆ/ಗುಂಡಿ, ಕಸ, ನೀರು ಪೂರೈಕೆ, ಬೀದಿ ದೀಪ, ಅಥವಾ ಚರಂಡಿ).'
});
// Built-in Multilingual ML Classifier Corpus (TF-IDF + Naive Bayes + Char N-Grams)
const ML_CORPUS = {
  road: [
    'pothole on the road', 'deep pothole in the street', 'saw a pothole', 'road damage and cracks',
    'broken road surface', 'uneven asphalt road', 'road caved in', 'crater on the main road',
    'damaged footpath and road', 'tar road broken', 'bumpy road with holes',
    'सड़क पर गड्ढा है', 'सड़क टूट गई है', 'रास्ता खराब है', 'पॉटहोल है', 'गड्ढे हो गए हैं',
    'रस्त्यावर खड्डा आहे', 'रस्ता खराब झाला आहे', 'रस्त्याला भगदाड पडले आहे',
    'ರಸ್ತೆಯಲ್ಲಿ ಗುಂಡಿ ಇದೆ', 'ರಸ್ತೆ ಹಾಳಾಗಿದೆ', 'ಪಾಟ್‌ಹೋಲ್ ಆಗಿದೆ', 'ರಸ್ತೆ ಒಡೆದಿದೆ'
  ],
  garbage: [
    'garbage accumulation on street', 'garbage pile not collected', 'overflowing dustbin',
    'trash and waste dumped', 'foul smell from garbage', 'litter and rubbish heap',
    'uncollected waste pile', 'dirty garbage dump', 'plastic waste accumulated',
    'कचरा जमा है', 'कूड़े का ढेर लगा है', 'कचरा नहीं उठाया गया', 'बदबू आ रही है', 'डस्टबिन भरा है',
    'कचरा साचला आहे', 'कचऱ्याचा ढीग आहे', 'कचरा उचलला नाही', 'दुर्गंधी येत आहे',
    'ಕಸದ ರಾಶಿ ಇದೆ', 'ಕಸ ತೆಗೆದಿಲ್ಲ', 'ದುರ್ವಾಸನೆ ಬರುತ್ತಿದೆ', 'ಕಸ ತುಂಬಿದೆ'
  ],
  water: [
    'water supply issue', 'no water coming in tap', 'water pipe leaking', 'burst water pipeline',
    'low water pressure', 'dirty drinking water supply', 'tap is dry since morning',
    'water wastage from broken pipe', 'irregular water supply',
    'पानी नहीं आ रहा है', 'पानी की पाइप लीक हो रही है', 'नल में पानी नहीं है', 'गंदा पानी आ रहा है',
    'पाणी येत नाही', 'पाण्याची पाइप गळती आहे', 'नलाला पाणी नाही', 'पाणीपुरवठा बंद आहे',
    'ನೀರು ಬರುತ್ತಿಲ್ಲ', 'ನೀರಿನ ಪೈಪ್ ಲೀಕ್ ಆಗಿದೆ', 'ನಲ್ಲಿ ನೀರು ಇಲ್ಲ', 'ನೀರು ಪೂರೈಕೆ ಸಮಸ್ಯೆ'
  ],
  light: [
    'streetlight not working', 'street lamp is broken', 'dark street at night',
    'bulb fused on electric pole', 'street light flickering', 'no light on the road',
    'pole light off since days', 'lamp post damaged',
    'स्ट्रीटलाइट बंद है', 'खंभे की बत्ती खराब है', 'सड़क पर अंधेरा है', 'लाइट नहीं जल रही',
    'पथदिवा बंद आहे', 'रस्त्यावर अंधार आहे', 'दिवा लागत नाही', 'स्ट्रीटलाइट खराब आहे',
    'ಬೀದಿ ದೀಪ ಕೆಟ್ಟಿದೆ', 'ದೀಪ ಉರಿಯುತ್ತಿಲ್ಲ', 'ರಸ್ತೆಯಲ್ಲಿ ಕತ್ತಲಾಗಿದೆ', 'ಲೈಟ್ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ'
  ],
  drain: [
    'drainage and sewage issue', 'blocked drain overflowing', 'sewer water on road',
    'clogged gutter and foul smell', 'open manhole cover', 'dirty sewage stagnation',
    'stormwater drain choked', 'sewage backup near house',
    'नाली जाम है', 'सीवर ओवरफ्लो हो रहा है', 'गटर का गंदा पानी बह रहा है', 'मेनहोल खुला है',
    'गटार तुंबले आहे', 'सांडपाणी रस्त्यावर वाहत आहे', 'ड्रेनेज चोक झाले आहे',
    'ಚರಂಡಿ ಕಟ್ಟಿಕೊಂಡಿದೆ', 'ಕೊಳಚೆ ನೀರು ಹರಿಯುತ್ತಿದೆ', 'ಮ್ಯಾನ್‌ಹೋಲ್ ತೆರೆದಿದೆ', 'ಡ್ರೈನೇಜ್ ಸಮಸ್ಯೆ'
  ]
};

const KNOWN_AREAS = [
  'kharghar', 'panvel', 'kamothe', 'kalamboli', 'taloja', 'belapur', 'cbd belapur',
  'nerul', 'seawoods', 'vashi', 'sanpada', 'turbhe', 'kopar khairane', 'ghansoli', 'airoli',
  'thane', 'mulund', 'bhandup', 'powai', 'andheri', 'bandra', 'dadar', 'kurla', 'chembur',
  'borivali', 'kandivali', 'malad', 'goregaon', 'colaba', 'worli', 'santacruz', 'juhu',
  'indiranagar', 'koramangala', 'whitefield', 'jayanagar', 'malleshwaram', 'hsr layout',
  'btm layout', 'electronic city', 'yelahanka', 'hebbal', 'banashankari', 'rajajinagar',
  'marathahalli', 'bellandur', 'sarjapur', 'jp nagar', 'basavanagudi', 'mg road',
  'kothrud', 'hinjewadi', 'wakad', 'baner', 'viman nagar', 'hadapsar', 'aundh', 'shivajinagar',
  'खारघर', 'पनवेल', 'कामोठे', 'कळंबोली', 'तळोजा', 'बेलापूर', 'बेलापुर', 'नेरुल', 'वाशी', 'ऐरोली', 'ठाणे',
  'अंधेरी', 'बांद्रा', 'दादर', 'कुर्ला', 'बोरीवली', 'पवई', 'इंदिरानगर', 'कोरमंगला', 'कोथरुड', 'हिंजवडी',
  'ಖಾರ್ಘರ್', 'ಪನ್ವೇಲ್', 'ವಾಶಿ', 'ಇಂದಿರಾನಗರ', 'ಕೋರಮಂಗಲ', 'ವೈಟ್‌ಫೀಲ್ಡ್', 'ಜಯನಗರ', 'ಮಲ್ಲೇಶ್ವರಂ', 'ಯಲಹಂಕ', 'ಹೆಬ್ಬಾಳ'
];

const AREA_STOP = /^(the|a|an|my|our|this|that|some|any|road|roads|street|streets|area|areas|locality|place|spot|front|front of|middle|corner|side|morning|evening|night|afternoon|day|days|time|dark|rain|water|pothole|potholes|garbage|waste|drain|drainage|sewage|light|streetlight|english|hindi|marathi|kannada|few words|detail|details|general|total|here|there|सड़क|रस्ता|रास्ता|घर|इलाका|इलाके|क्षेत्र|गली|कोने|ಮನೆ|ರಸ್ತೆ|ಪ್ರದೇಶ|ಬೀದಿ)$/i;
const STEPS = ['Registered', 'Under Review', 'Assigned', 'Work in Progress', 'Resolved'];
const CAT_EN = { road: 'Road damage / potholes', garbage: 'Garbage accumulation', water: 'Water-supply issue', light: 'Streetlight not working', drain: 'Drainage / sewage issue' };
const CAT_TITLE = { road: 'Road damage', garbage: 'Garbage', water: 'Water supply issue', light: 'Streetlight not working', drain: 'Drainage issue' };
// Upgrade 2: Opt-in in-browser Whisper (Transformers.js) strings
const WHISPER_LANG = { en: 'english', hi: 'hindi', mr: 'marathi', kn: 'kannada' };
const WHISPER_PROMPT = {
  en: 'Civic complaint: pothole on the road near my house, garbage pile, water pipe leak, broken streetlight, blocked drain.',
  hi: 'नागरिक शिकायत: मेरे घर के सामने सड़क पर गड्ढा या पॉटहोल है, कचरा जमा है, पानी की पाइप लीक है, स्ट्रीटलाइट खराब है, नाली जाम है।',
  mr: 'नागरी तक्रार: माझ्या घरासमोर रस्त्यावर खड्डा किंवा पॉटहोल आहे, कचरा साचला आहे, पाण्याची पाइप गळती आहे, पथदिवा बंद आहे, गटार तुंबले आहे.',
  kn: 'ನಾಗರಿಕ ದೂರು: ನನ್ನ ಮನೆಯ ಮುಂದೆ ರಸ್ತೆಯಲ್ಲಿ ಗುಂಡಿ ಅಥವಾ ಪಾಟ್‌ಹೋಲ್ ಆಗಿದೆ, ಕಸದ ರಾಶಿ ಇದೆ, ನೀರಿನ ಪೈಪ್ ಲೀಕ್ ಆಗಿದೆ, ಬೀದಿ ದೀಪ ಕೆಟ್ಟಿದೆ, ಚರಂಡಿ ಕಟ್ಟಿಕೊಂಡಿದೆ.'
};
Object.assign(S.en, {
  aiOff: 'Offline AI Mic: OFF',
  aiOn: 'Offline AI Mic: ON',
  aiHint: 'Optional ~180 MB on-device Whisper',
  aiLoading: 'Loading Whisper model ({p}%)…',
  aiReady: 'Whisper ready · works offline',
  aiRec: 'Recording for Whisper… tap to finish',
  aiTrans: 'Transcribing locally on device…',
  aiFail: 'Offline AI Mic could not load right now. Using standard mic or typing instead.',
  aiNeedNet: 'Connect once to download the ~180 MB Whisper model; after that it works offline.'
});
Object.assign(S.hi, {
  aiOff: 'ऑफ़लाइन AI माइक: बंद',
  aiOn: 'ऑफ़लाइन AI माइक: चालू',
  aiHint: 'वैकल्पिक ~180 MB ऑन-डिवाइस Whisper',
  aiLoading: 'Whisper मॉडल लोड हो रहा है ({p}%)…',
  aiReady: 'Whisper तैयार · ऑफ़लाइन काम करता है',
  aiRec: 'Whisper के लिए रिकॉर्ड हो रहा है… रोकने के लिए दबाएँ',
  aiTrans: 'फ़ोन पर ही आवाज़ को टेक्स्ट में बदल रहे हैं…',
  aiFail: 'ऑफ़लाइन AI माइक अभी लोड नहीं हो सका। सामान्य माइक या टाइपिंग का उपयोग करें।',
  aiNeedNet: 'मॉडल (~180 MB) एक बार डाउनलोड करने के लिए इंटरनेट जोड़ें; उसके बाद यह ऑफ़लाइन चलेगा।'
});
Object.assign(S.mr, {
  aiOff: 'ऑफलाइन AI माइक: बंद',
  aiOn: 'ऑफलाइन AI माइक: चालू',
  aiHint: 'पर्यायी ~180 MB ऑन-डिव्हाइस Whisper',
  aiLoading: 'Whisper मॉडेल लोड होत आहे ({p}%)…',
  aiReady: 'Whisper तयार · ऑफलाइन चालते',
  aiRec: 'Whisper साठी रेकॉर्ड होत आहे… थांबवण्यासाठी दाबा',
  aiTrans: 'डिव्हाइसवरच आवाज मजकुरात बदलत आहे…',
  aiFail: 'ऑफलाइन AI माइक सध्या लोड होऊ शकला नाही. नेहमीचा माइक किंवा टायपिंग वापरा.',
  aiNeedNet: 'मॉडेल (~180 MB) एकदा डाउनलोड करण्यासाठी इंटरनेट जोडा; त्यानंतर ते ऑफलाइन चालेल.'
});
Object.assign(S.kn, {
  aiOff: 'ಆಫ್‌ಲೈನ್ AI ಮೈಕ್: ಆಫ್',
  aiOn: 'ಆಫ್‌ಲೈನ್ AI ಮೈಕ್: ಆನ್',
  aiHint: 'ಐಚ್ಛಿಕ ~180 MB ಸಾಧನದಲ್ಲೇ Whisper',
  aiLoading: 'Whisper ಮಾದರಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ ({p}%)…',
  aiReady: 'Whisper ಸಿದ್ಧವಾಗಿದೆ · ಆಫ್‌ಲೈನ್ ಕೆಲಸ ಮಾಡುತ್ತದೆ',
  aiRec: 'Whisper ಗಾಗಿ ರೆಕಾರ್ಡ್ ಆಗುತ್ತಿದೆ… ನಿಲ್ಲಿಸಲು ಒತ್ತಿ',
  aiTrans: 'ಸಾಧನದಲ್ಲೇ ಧ್ವನಿಯನ್ನು ಪಠ್ಯಕ್ಕೆ ಬದಲಾಯಿಸಲಾಗುತ್ತಿದೆ…',
  aiFail: 'ಆಫ್‌ಲೈನ್ AI ಮೈಕ್ ಈಗ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಸಾಮಾನ್ಯ ಮೈಕ್ ಅಥವಾ ಟೈಪಿಂಗ್ ಬಳಸಿ.',
  aiNeedNet: 'ಮಾದರಿಯನ್ನು (~180 MB) ಒಮ್ಮೆ ಡೌನ್‌ಲೋಡ್ ಮಾಡಲು ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕಿಸಿ; ನಂತರ ಆಫ್‌ಲೈನ್ ಕೆಲಸ ಮಾಡುತ್ತದೆ.'
});
