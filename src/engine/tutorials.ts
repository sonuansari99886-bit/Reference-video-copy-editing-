export type TutorialCategory =
  | 'Beginner Course'
  | 'AI Editing Course'
  | 'Manual Editing Course'
  | 'Effects and Animation Course'
  | 'Voice and Captions Course'
  | 'Professional Editing Course'
  | 'Export and Project Management';

export const TUTORIAL_CATEGORIES: Array<{
  id: TutorialCategory;
  labelHi: string;
  descriptionHi: string;
}> = [
  {
    id: 'Beginner Course',
    labelHi: 'शुरुआती कोर्स',
    descriptionHi: 'ऐप चलाना, नया प्रोजेक्ट बनाना और वीडियो इम्पोर्ट करना सीखें।',
  },
  {
    id: 'AI Editing Course',
    labelHi: 'AI एडिटिंग कोर्स',
    descriptionHi: 'रेफरेंस वीडियो से स्टाइल निकालकर AI Auto Edit चलाएं।',
  },
  {
    id: 'Manual Editing Course',
    labelHi: 'मैनुअल एडिटिंग कोर्स',
    descriptionHi: 'टाइमलाइन पर कट, स्प्लिट, ट्रिम, ट्रांज़िशन, ज़ूम और कीफ्रेम्स सीखें।',
  },
  {
    id: 'Effects and Animation Course',
    labelHi: 'इफेक्ट्स और एनीमेशन',
    descriptionHi: 'स्पीड रैंप, स्लो-मोशन, कलर ग्रेडिंग और एनिमेटेड टेक्स्ट लगाएं।',
  },
  {
    id: 'Voice and Captions Course',
    labelHi: 'वॉयस और कैप्शन',
    descriptionHi: 'अपनी आवाज़, स्क्रिप्ट, AI वॉयस, B-roll और म्यूज़िक बीट सिंक जोड़ें।',
  },
  {
    id: 'Professional Editing Course',
    labelHi: 'प्रोफेशनल एडिटिंग',
    descriptionHi: 'शेप मास्किंग, एडवांस एनीमेशन और लाइव प्रीव्यू कंट्रोल सीखें।',
  },
  {
    id: 'Export and Project Management',
    labelHi: 'एक्सपोर्ट और प्रोजेक्ट',
    descriptionHi: 'फाइनल MP4 एक्सपोर्ट करें और प्रोजेक्ट सेव व रीओपन करें।',
  },
];

export interface TutorialSubtitleCue {
  start: number;
  end: number;
  text: string;
}

export interface TutorialPracticeTarget {
  screen:
    | 'home'
    | 'ai-studio'
    | 'editor'
    | 'motion'
    | 'documentary'
    | 'typography'
    | 'chat'
    | 'audio'
    | 'media'
    | 'library'
    | 'settings';
  aiStudioTab?: 'reference' | 'media' | 'voice' | 'assemble';
  editorInspectorTab?: 'transform' | 'motion' | 'effects' | 'color' | 'text' | 'audio';
  openExport?: boolean;
  openOnboarding?: boolean;
  labelHi: string;
}

export interface TutorialLesson {
  id: string;
  number: number;
  slug: string;
  title: string;
  titleHi: string;
  category: TutorialCategory;
  summaryHi: string;
  stepsHi: string[];
  narrationHi: string;
  cues: TutorialSubtitleCue[];
  practiceTarget: TutorialPracticeTarget;
  videoUrl: string;
  posterUrl: string;
  vttUrl: string;
}

export interface TutorialAvailability {
  available: boolean;
  durationSec: number;
  videoUrl?: string;
  posterUrl?: string;
  vttUrl?: string;
}

export const HINDI_TUTORIALS: TutorialLesson[] = [
  {
    id: 'tut-01',
    number: 1,
    slug: '01-first-time-use',
    title: 'App ko pehli baar kaise use karein',
    titleHi: 'ऐप को पहली बार कैसे यूज़ करें',
    category: 'Beginner Course',
    summaryHi:
      'ReferenceCut AI खोलने के बाद वेलकम गाइड, होम डैशबोर्ड और ऊपर के मुख्य नेविगेशन टैब्स को समझें।',
    stepsHi: [
      'ऐप खोलने पर 3 आसान वेलकम स्क्रीन पढ़ें और Next दबाएं।',
      'होम स्क्रीन पर New AI Editing Project, Import Reference Video और Start Manual Editing बटन देखें।',
      'ऊपर नेविगेशन बार से Home, AI Studio, Editor, Library और Tutorials कभी भी खोलें।',
    ],
    narrationHi:
      'नमस्ते! आज हम सीखेंगे ReferenceCut AI को पहली बार कैसे इस्तेमाल करें। होम स्क्रीन पर आपको AI प्रोजेक्ट बनाने, रेफरेंस वीडियो लाने और मैनुअल एडिटर खोलने के बटन मिलते हैं। ऊपर बार से आप किसी भी सेक्शन में जा सकते हैं।',
    cues: [
      { start: 0, end: 4.5, text: 'नमस्ते! आइए सीखें ReferenceCut AI को पहली बार कैसे यूज़ करें।' },
      { start: 4.5, end: 9.5, text: 'होम स्क्रीन पर New AI Project और Manual Editing के साफ विकल्प मिलते हैं।' },
      { start: 9.5, end: 14, text: 'ऊपर के नेविगेशन बार से AI Studio, Editor और Tutorials तुरंत खोलें।' },
    ],
    practiceTarget: {
      screen: 'home',
      openOnboarding: true,
      labelHi: 'Welcome Guide खोलें',
    },
    videoUrl: '/tutorials/01-first-time-use.mp4',
    posterUrl: '/tutorials/01-first-time-use.jpg',
    vttUrl: '/tutorials/01-first-time-use.vtt',
  },
  {
    id: 'tut-02',
    number: 2,
    slug: '02-new-project',
    title: 'New project kaise banayein',
    titleHi: 'नया प्रोजेक्ट कैसे बनाएं',
    category: 'Beginner Course',
    summaryHi:
      'नया वीडियो प्रोजेक्ट शुरू करना, प्रोजेक्ट का नाम बदलना और Aspect Ratio (16:9, 9:16, 1:1) चुनना सीखें।',
    stepsHi: [
      'होम स्क्रीन पर "New AI Editing Project" या "Start Manual Editing" पर क्लिक करें।',
      'ऊपर बाईं ओर प्रोजेक्ट नाम पर क्लिक करके अपना टाइटल टाइप करें।',
      'Reels/Shorts के लिए 9:16 या YouTube के लिए 16:9 Aspect Ratio चुनें।',
    ],
    narrationHi:
      'नया प्रोजेक्ट बनाने के लिए होम स्क्रीन पर New Project बटन दबाएं। अब ऊपर प्रोजेक्ट का नाम बदलें और जरूरत के हिसाब से सोलह-नौ या रील्स के लिए नौ-सोलह रेशियो चुनें। आपका प्रोजेक्ट तुरंत सेव हो जाता है।',
    cues: [
      { start: 0, end: 4.5, text: 'होम स्क्रीन से New AI Editing Project बटन पर क्लिक करें।' },
      { start: 4.5, end: 9, text: 'ऊपर प्रोजेक्ट टाइटल बदलें और 16:9 या 9:16 फॉर्मेट चुनें।' },
      { start: 9, end: 13.5, text: 'नया प्रोजेक्ट अपने आप सेव हो जाता है और एडिटिंग के लिए तैयार है।' },
    ],
    practiceTarget: {
      screen: 'home',
      labelHi: 'होम पर नया प्रोजेक्ट बनाएं',
    },
    videoUrl: '/tutorials/02-new-project.mp4',
    posterUrl: '/tutorials/02-new-project.jpg',
    vttUrl: '/tutorials/02-new-project.vtt',
  },
  {
    id: 'tut-03',
    number: 3,
    slug: '03-import-video',
    title: 'Apna video kaise import karein',
    titleHi: 'अपना वीडियो कैसे इम्पोर्ट करें',
    category: 'Beginner Course',
    summaryHi:
      'AI Studio के Footage & B-Roll टैब या टाइमलाइन के Add Clip बटन से अपने फोन/कंप्यूटर के वीडियो और फोटो जोड़ें।',
    stepsHi: [
      'AI Studio में "02 Footage & B-Roll" टैब खोलें।',
      '"Upload Media" पर क्लिक करके MP4, MOV, WebM या फोटो चुनें।',
      'प्रैक्टिस के लिए नीचे दिए गए Studio Sample Clips पर क्लिक करके तुरंत क्लिप जोड़ें।',
    ],
    narrationHi:
      'अपना वीडियो इम्पोर्ट करने के लिए AI Studio में Footage and B-Roll टैब खोलें। यहाँ Upload Media दबाकर आप अपने फोन या लैपटॉप से वीडियो और फोटो चुन सकते हैं। आपकी ओरिजिनल फाइल हमेशा सुरक्षित रहती है।',
    cues: [
      { start: 0, end: 4.5, text: 'AI Studio में 02 Footage & B-Roll टैब पर जाएं।' },
      { start: 4.5, end: 9.5, text: 'Upload Media से अपने वीडियो और फोटो चुनें या Sample Clips जोड़ें।' },
      { start: 9.5, end: 14, text: 'आपकी ओरिजिनल फाइल बिना बदलाव के सुरक्षित रहती है।' },
    ],
    practiceTarget: {
      screen: 'ai-studio',
      aiStudioTab: 'media',
      labelHi: 'Footage & B-Roll खोलें',
    },
    videoUrl: '/tutorials/03-import-video.mp4',
    posterUrl: '/tutorials/03-import-video.jpg',
    vttUrl: '/tutorials/03-import-video.vtt',
  },
  {
    id: 'tut-04',
    number: 4,
    slug: '04-upload-reference-video',
    title: 'Reference video kaise upload karein',
    titleHi: 'रेफरेंस वीडियो कैसे अपलोड करें',
    category: 'AI Editing Course',
    summaryHi:
      'जिस वीडियो जैसा एडिटिंग स्टाइल आपको पसंद है, उस रेफरेंस वीडियो को अपलोड करना और प्रीव्यू देखना सीखें।',
    stepsHi: [
      'AI Studio के पहले टैब "01 Reference Analysis" में जाएं।',
      '"Upload Video" दबाएं और कोई MP4 या MOV रेफरेंस क्लिप चुनें।',
      'आप चाहें तो नीचे दिए गए Sample Reference Clips में से भी एक चुन सकते हैं।',
    ],
    narrationHi:
      'रेफरेंस वीडियो अपलोड करने के लिए AI Studio के Reference Analysis टैब में जाएं। Upload Video बटन से वह वीडियो चुनें जिसकी कटिंग और स्टाइल से आप प्रेरणा लेना चाहते हैं। वीडियो स्क्रीन पर तुरंत चलने लगेगा।',
    cues: [
      { start: 0, end: 4.5, text: 'AI Studio में 01 Reference Analysis टैब खोलें।' },
      { start: 4.5, end: 9.5, text: 'Upload Video पर क्लिक करके अपना रेफरेंस MP4 वीडियो अपलोड करें।' },
      { start: 9.5, end: 13.5, text: 'प्लेयर में वीडियो चेक करें — अब यह AI एनालिसिस के लिए तैयार है।' },
    ],
    practiceTarget: {
      screen: 'ai-studio',
      aiStudioTab: 'reference',
      labelHi: 'Reference Upload खोलें',
    },
    videoUrl: '/tutorials/04-upload-reference-video.mp4',
    posterUrl: '/tutorials/04-upload-reference-video.jpg',
    vttUrl: '/tutorials/04-upload-reference-video.vtt',
  },
  {
    id: 'tut-05',
    number: 5,
    slug: '05-ai-analyze-style',
    title: 'AI se reference video ka editing style kaise analyse karwayein',
    titleHi: 'AI से रेफरेंस वीडियो का स्टाइल कैसे एनालाइज़ करवाएं',
    category: 'AI Editing Course',
    summaryHi:
      'रेफरेंस वीडियो के कट्स, BPM बीट्स, ज़ूम पैटर्न, ट्रांज़िशन और कलर टोन को AI ब्लूप्रिंट में बदलें।',
    stepsHi: [
      'रेफरेंस वीडियो चुनने के बाद नीला बटन "Analyze Reference Style" दबाएं।',
      'दाईं ओर Extracted Editing Blueprint देखें — इसमें Cut Rhythm, Avg Shot, Audio Tempo और Scenes दिखेंगे।',
      'नीचे दिए Color Profile स्लाइडर्स से कंट्रास्ट या टेम्परेचर एडजस्ट करें और Save Template दबाएं।',
    ],
    narrationHi:
      'रेफरेंस वीडियो से स्टाइल निकालने के लिए Analyze Reference Style पर क्लिक करें। AI आपके वीडियो के कट्स, म्यूज़िक बीट, ज़ूम और कलर प्रोफाइल को मापकर एक साफ ब्लूप्रिंट बना देगा। आप इसे टेम्पलेट के रूप में सेव भी कर सकते हैं।',
    cues: [
      { start: 0, end: 4.5, text: 'Analyze Reference Style बटन दबाकर AI स्कैन शुरू करें।' },
      { start: 4.5, end: 9.5, text: 'दाईं ओर कट रिदम, BPM बीट्स और सीन ट्रांज़िशन की रिपोर्ट देखें।' },
      { start: 9.5, end: 14, text: 'कॉपीराइट कंटेंट के बिना सिर्फ एडिटिंग स्टाइल का ब्लूप्रिंट तैयार होता है।' },
    ],
    practiceTarget: {
      screen: 'ai-studio',
      aiStudioTab: 'reference',
      labelHi: 'Reference Analysis आज़माएं',
    },
    videoUrl: '/tutorials/05-ai-analyze-style.mp4',
    posterUrl: '/tutorials/05-ai-analyze-style.jpg',
    vttUrl: '/tutorials/05-ai-analyze-style.vtt',
  },
  {
    id: 'tut-06',
    number: 6,
    slug: '06-ai-auto-edit',
    title: 'AI Auto Edit kaise use karein',
    titleHi: 'AI Auto Edit कैसे यूज़ करें',
    category: 'AI Editing Course',
    summaryHi:
      'रेफरेंस स्टाइल, अपनी फुटेज और स्क्रिप्ट को मिलाकर एक क्लिक में मल्टी-ट्रैक टाइमलाइन तैयार करें।',
    stepsHi: [
      'AI Studio के आखिरी टैब "04 AI Auto-Edit" पर जाएं।',
      'Editing Intensity (Light, Balanced या Dynamic) और Target Duration चुनें।',
      '"Generate AI Edit" पर क्लिक करें — पूरा एडिटेड प्रोजेक्ट अपने आप टाइमलाइन एडिटर में खुल जाएगा।',
    ],
    narrationHi:
      'AI Auto Edit के लिए चौथे टैब पर जाएं। यहाँ Light, Balanced या Dynamic में से अपनी पसंद का पेस चुनें, वीडियो की लंबाई सेट करें और Generate AI Edit दबाएं। कुछ ही सेकंड में आपकी पूरी मल्टी-ट्रैक टाइमलाइन तैयार हो जाएगी।',
    cues: [
      { start: 0, end: 4.5, text: '04 AI Auto-Edit टैब में एडिटिंग इंटेंसिटी चुनें — Balanced या Dynamic।' },
      { start: 4.5, end: 9, text: 'Aspect Ratio और Target Duration सेट करके Generate AI Edit दबाएं।' },
      { start: 9, end: 14, text: 'AI आपके क्लिप्स, B-roll और कैप्शन को टाइमलाइन में जोड़ देगा।' },
    ],
    practiceTarget: {
      screen: 'ai-studio',
      aiStudioTab: 'assemble',
      labelHi: 'AI Auto-Edit खोलें',
    },
    videoUrl: '/tutorials/06-ai-auto-edit.mp4',
    posterUrl: '/tutorials/06-ai-auto-edit.jpg',
    vttUrl: '/tutorials/06-ai-auto-edit.vtt',
  },
  {
    id: 'tut-07',
    number: 7,
    slug: '07-manual-timeline',
    title: 'Manual editing timeline kaise use karein',
    titleHi: 'मैनुअल एडिटिंग टाइमलाइन कैसे यूज़ करें',
    category: 'Manual Editing Course',
    summaryHi:
      'Main Video, B-Roll V2, Text, Voice और Music ट्रैक्स, लाल प्लेहेड और टाइमलाइन ज़ूम को चलाना सीखें।',
    stepsHi: [
      'ऊपर नेविगेशन में "Editor" टैब खोलें।',
      'नीचे Main Video, B-Roll, Text, Voice और Music ट्रैक्स पर किसी भी क्लिप को पकड़कर आगे-पीछे खींचें।',
      'ऊपर टाइम रूलर पर क्लिक करके प्लेहेड को किसी भी सेकंड पर ले जाएं और आंख/स्पीकर आइकन से ट्रैक शो या म्यूट करें।',
    ],
    narrationHi:
      'मैनुअल टाइमलाइन में नीचे आपको वीडियो, बी-रोल, टेक्स्ट, वॉयस और म्यूज़िक के अलग-अलग ट्रैक मिलते हैं। आप किसी भी क्लिप को ड्रैग करके उसकी जगह बदल सकते हैं, रूलर पर क्लिक करके प्लेहेड घुमा सकते हैं और ज़ूम स्लाइडर से टाइमलाइन बड़ी कर सकते हैं।',
    cues: [
      { start: 0, end: 5, text: 'टाइमलाइन में Main, B-Roll, Text, Voice और Music ट्रैक अलग-अलग होते हैं।' },
      { start: 5, end: 10, text: 'रूलर पर क्लिक करके लाल प्लेहेड को किसी भी टाइम पर ले जाएं।' },
      { start: 10, end: 14.5, text: 'ट्रैक के आंख या स्पीकर बटन से लेयर छिपाएं या म्यूट करें।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'transform',
      labelHi: 'Manual Timeline खोलें',
    },
    videoUrl: '/tutorials/07-manual-timeline.mp4',
    posterUrl: '/tutorials/07-manual-timeline.jpg',
    vttUrl: '/tutorials/07-manual-timeline.vtt',
  },
  {
    id: 'tut-08',
    number: 8,
    slug: '08-cut-split-trim-delete',
    title: 'Video cut, split, trim aur delete kaise karein',
    titleHi: 'वीडियो कट, स्प्लिट, ट्रिम और डिलीट कैसे करें',
    category: 'Manual Editing Course',
    summaryHi:
      'क्लिप को बीच से काटने (Split), किनारे से छोटा करने (Trim), डुप्लीकेट करने और अनचाहा हिस्सा डिलीट करने का तरीका सीखें।',
    stepsHi: [
      'टाइमलाइन पर किसी क्लिप को चुनें और प्लेहेड को कट वाली जगह पर ले जाएं।',
      '"Split" बटन दबाएं (या कीबोर्ड पर S दबाएं) — क्लिप दो हिस्सों में बंट जाएगी।',
      'क्लिप के दाएं किनारे को खींचकर लंबाई ट्रिम करें, और बेकार हिस्सा चुनकर डिलीट (Trash आइकन) दबाएं।',
    ],
    narrationHi:
      'वीडियो काटने के लिए प्लेहेड को सही जगह रखें और Split बटन या S कुंजी दबाएं। अब क्लिप दो टुकड़ों में बंट गई है। किसी क्लिप की लंबाई कम करने के लिए उसके दाएं किनारे को खींचें और अनचाहा हिस्सा डिलीट बटन से हटाएं।',
    cues: [
      { start: 0, end: 4.5, text: 'क्लिप सेलेक्ट करें और प्लेहेड को कट पॉइंट पर ले जाएं।' },
      { start: 4.5, end: 9.5, text: 'Split बटन दबाएं — एक क्लिप दो अलग हिस्सों में कट जाएगी।' },
      { start: 9.5, end: 14, text: 'दाएं किनारे से ट्रिम करें और डिलीट आइकन से बेकार क्लिप हटाएं।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'transform',
      labelHi: 'Split और Trim आज़माएं',
    },
    videoUrl: '/tutorials/08-cut-split-trim-delete.mp4',
    posterUrl: '/tutorials/08-cut-split-trim-delete.jpg',
    vttUrl: '/tutorials/08-cut-split-trim-delete.vtt',
  },
  {
    id: 'tut-09',
    number: 9,
    slug: '09-transitions',
    title: 'Transitions kaise lagayein',
    titleHi: 'ट्रांज़िशन कैसे लगाएं',
    category: 'Manual Editing Course',
    summaryHi:
      'दो वीडियो सीन के बीच Smooth Fade, Dissolve, Slide, Zoom या Spin ट्रांज़िशन लगाना सीखें।',
    stepsHi: [
      'टाइमलाइन पर वह क्लिप चुनें जिस पर ट्रांज़िशन लगाना है।',
      'दाईं ओर इंस्पेक्टर पैनल में "FX" टैब खोलें।',
      '"Transition In" और "Transition Out" ड्रॉपडाउन से dissolve, slide-left, zoom-in या blur चुनें और प्ले करके देखें।',
    ],
    narrationHi:
      'ट्रांज़िशन लगाने के लिए पहले क्लिप चुनें, फिर दाईं तरफ FX टैब खोलें। यहाँ Transition In और Transition Out मेनू में आपको fade, dissolve, slide-left, zoom-in और spin जैसे इफेक्ट मिलते हैं। चुनते ही प्रीव्यू में बदलाव दिख जाएगा।',
    cues: [
      { start: 0, end: 4.5, text: 'टाइमलाइन से कोई वीडियो क्लिप चुनें और FX टैब खोलें।' },
      { start: 4.5, end: 9.5, text: 'Transition In मेनू से dissolve, slide-left या zoom-in चुनें।' },
      { start: 9.5, end: 13.5, text: 'प्ले करके दोनों क्लिप्स के बीच स्मूद ट्रांज़िशन देखें।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'effects',
      labelHi: 'FX Transitions खोलें',
    },
    videoUrl: '/tutorials/09-transitions.mp4',
    posterUrl: '/tutorials/09-transitions.jpg',
    vttUrl: '/tutorials/09-transitions.vtt',
  },
  {
    id: 'tut-10',
    number: 10,
    slug: '10-zoom-in-out',
    title: 'Zoom in aur zoom out animation kaise banayein',
    titleHi: 'ज़ूम इन और ज़ूम आउट एनीमेशन कैसे बनाएं',
    category: 'Manual Editing Course',
    summaryHi:
      'क्लिप पर क्रिएटर्स जैसा स्मूद पुश-इन या पुल-आउट ज़ूम इफेक्ट लगाना सीखें।',
    stepsHi: [
      'क्लिप चुनकर इंस्पेक्टर में "Speed" (Motion) टैब खोलें।',
      'नीचे Quick Motion Presets में "Smooth Zoom In" या "Smooth Zoom Out" पर क्लिक करें।',
      'प्रीव्यू प्ले करें — ऐप अपने आप स्टार्ट और एंड पर Scale कीफ्रेम जोड़ देगा।',
    ],
    narrationHi:
      'वीडियो में ज़ूम इन या ज़ूम आउट एनीमेशन लगाने का सबसे आसान तरीका Speed टैब में है। क्लिप चुनने के बाद Smooth Zoom In या Smooth Zoom Out दबाएं। यह ऑटोमैटिक कीफ्रेम बनाकर आपके फ्रेम में स्मूद कैमरा मोशन जोड़ देता है।',
    cues: [
      { start: 0, end: 4.5, text: 'क्लिप चुनें और दाईं ओर Speed टैब में जाएं।' },
      { start: 4.5, end: 9.5, text: 'Quick Motion Presets में Smooth Zoom In या Smooth Zoom Out दबाएं।' },
      { start: 9.5, end: 13.5, text: 'Keys टैब में जाकर आप ज़ूम की स्पीड और ज्यादा भी बढ़ा सकते हैं।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'motion',
      labelHi: 'Zoom Presets आज़माएं',
    },
    videoUrl: '/tutorials/10-zoom-in-out.mp4',
    posterUrl: '/tutorials/10-zoom-in-out.jpg',
    vttUrl: '/tutorials/10-zoom-in-out.vtt',
  },
  {
    id: 'tut-11',
    number: 11,
    slug: '11-keyframes',
    title: 'Keyframes kaise use karein',
    titleHi: 'कीफ्रेम्स (Keyframes) कैसे यूज़ करें',
    category: 'Manual Editing Course',
    summaryHi:
      'Scale, Position X/Y, Rotation और Opacity पर कस्टम कीफ्रेम्स लगाकर प्रो-लेवल एनीमेशन बनाएं।',
    stepsHi: [
      'क्लिप चुनकर इंस्पेक्टर के पहले टैब "Keys" में जाएं और Keyframe Easing (जैसे Ease Out) चुनें।',
      'प्लेहेड को शुरुआत में रखकर Scale के पास "+ Key" दबाएं।',
      'प्लेहेड को आगे बढ़ाएं, Scale या Rotation बदलें और दोबारा "+ Key" दबाएं — क्लिप बीच में अपने आप एनिमेट होगी।',
    ],
    narrationHi:
      'कीफ्रेम्स से आप वीडियो को अपने हिसाब से हिला-डुला और ज़ूम कर सकते हैं। Keys टैब खोलें, पहले टाइम पर + Key दबाएं, फिर प्लेहेड आगे बढ़ाकर Scale या Position बदलें और दूसरा कीफ्रेम लगाएं। Ease Out चुनने से मूवमेंट बिल्कुल स्मूद लगता है।',
    cues: [
      { start: 0, end: 5, text: 'Keys टैब में Easing चुनें और पहले टाइम पर + Key दबाएं।' },
      { start: 5, end: 10, text: 'प्लेहेड आगे ले जाकर Scale, X/Y या Rotation की वैल्यू बदलें।' },
      { start: 10, end: 14, text: 'दूसरा + Key दबाते ही दोनों पॉइंट्स के बीच स्मूद एनीमेशन बन जाएगा।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'transform',
      labelHi: 'Keys पैनल खोलें',
    },
    videoUrl: '/tutorials/11-keyframes.mp4',
    posterUrl: '/tutorials/11-keyframes.jpg',
    vttUrl: '/tutorials/11-keyframes.vtt',
  },
  {
    id: 'tut-12',
    number: 12,
    slug: '12-velocity-speed-ramp',
    title: 'Velocity aur speed ramp kaise lagayein',
    titleHi: 'वेलोसिटी और स्पीड रैंप कैसे लगाएं',
    category: 'Effects and Animation Course',
    summaryHi:
      'एक ही क्लिप को बीच में तेज़ और धीमा करने वाले Velocity / Speed Ramp प्रीसेट्स इस्तेमाल करना सीखें।',
    stepsHi: [
      'टाइमलाइन पर एक्शन क्लिप चुनें और इंस्पेक्टर में "Speed" टैब खोलें।',
      'Velocity / Speed Ramp Curve लिस्ट देखें।',
      'रील्स जैसा इफेक्ट चाहिए तो "Hero Slow-Mo Dip", "Flash Speed Ramp" या "Ramp Up" पर क्लिक करें।',
    ],
    narrationHi:
      'वेलोसिटी एडिट बनाने के लिए क्लिप चुनकर Speed टैब में आएं। यहाँ आपको Hero Slow-Mo Dip और Flash Speed Ramp जैसे तैयार वेलोसिटी कर्व मिलते हैं। बस एक क्लिक से क्लिप शुरुआत में तेज़ होकर बीच में स्मूद स्लो-मो हो जाती है।',
    cues: [
      { start: 0, end: 4.5, text: 'क्लिप चुनकर Speed टैब में Velocity / Speed Ramp Curve देखें।' },
      { start: 4.5, end: 9.5, text: 'Hero Slow-Mo Dip या Flash Speed Ramp कर्व चुनें।' },
      { start: 9.5, end: 14, text: 'प्रीव्यू में क्लिप की स्पीड अपने आप तेज़ और स्लो होती दिखेगी।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'motion',
      labelHi: 'Speed Ramp आज़माएं',
    },
    videoUrl: '/tutorials/12-velocity-speed-ramp.mp4',
    posterUrl: '/tutorials/12-velocity-speed-ramp.jpg',
    vttUrl: '/tutorials/12-velocity-speed-ramp.vtt',
  },
  {
    id: 'tut-13',
    number: 13,
    slug: '13-slow-fast-motion',
    title: 'Slow motion aur fast motion kaise banayein',
    titleHi: 'स्लो मोशन और फास्ट मोशन कैसे बनाएं',
    category: 'Effects and Animation Course',
    summaryHi:
      'Base Playback Speed स्लाइडर से वीडियो को 0.25x स्लो-मो या 4x तक फास्ट टाइम-लैप्स बनाएं।',
    stepsHi: [
      'क्लिप सेलेक्ट करें और इंस्पेक्टर में "Speed" टैब खोलें।',
      'स्लो मोशन के लिए "Base Playback Speed" स्लाइडर को बाईं ओर (जैसे 0.50x) ले जाएं।',
      'फास्ट मोशन के लिए स्लाइडर को दाईं ओर (जैसे 1.80x या 2.50x) सेट करें।',
    ],
    narrationHi:
      'पूरे क्लिप को स्लो या फास्ट करने के लिए Speed टैब में सबसे ऊपर Base Playback Speed स्लाइडर दिया गया है। पॉइंट पांच करने पर स्मूद स्लो-मोशन बनता है और दो या तीन गुना करने पर बढ़िया फास्ट मोशन तैयार होता है।',
    cues: [
      { start: 0, end: 4.5, text: 'Speed टैब में सबसे ऊपर Base Playback Speed स्लाइडर खोलें।' },
      { start: 4.5, end: 9, text: 'स्लो मोशन के लिए स्पीड 0.50x की तरफ कम करें।' },
      { start: 9, end: 13.5, text: 'फास्ट मोशन के लिए स्पीड 2.00x या उससे ज्यादा बढ़ाएं।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'motion',
      labelHi: 'Slow / Fast Motion खोलें',
    },
    videoUrl: '/tutorials/13-slow-fast-motion.mp4',
    posterUrl: '/tutorials/13-slow-fast-motion.jpg',
    vttUrl: '/tutorials/13-slow-fast-motion.vtt',
  },
  {
    id: 'tut-14',
    number: 14,
    slug: '14-effects-color-grading',
    title: 'Effects, filters aur color grading kaise karein',
    titleHi: 'इफेक्ट्स, फिल्टर्स और कलर ग्रेडिंग कैसे करें',
    category: 'Effects and Animation Course',
    summaryHi:
      'सिनेमैटिक Film LUT प्रीसेट्स और Exposure, Contrast, Saturation, Temperature स्लाइडर्स से वीडियो का लुक बदलें।',
    stepsHi: [
      'टाइमलाइन से क्लिप चुनें और इंस्पेक्टर में "Color" टैब खोलें।',
      'Film LUT Presets में से "Tokyo Night", "Golden Alpine" या "Matte Editorial" चुनकर तुरंत ग्रेड लगाएं।',
      'नीचे दिए Exposure, Contrast, Saturation और Temperature स्लाइडर्स से फाइन-ट्यून करें।',
    ],
    narrationHi:
      'वीडियो का कलर प्रोफेशनल बनाने के लिए Color टैब खोलें। सबसे ऊपर आपको Film LUT Presets मिलते हैं जैसे Tokyo Night या Golden Alpine। इसके नीचे Exposure, Contrast और Saturation स्लाइडर घुमाकर आप लाइव प्रीव्यू में रंग ठीक कर सकते हैं।',
    cues: [
      { start: 0, end: 4.5, text: 'इंस्पेक्टर में Color टैब खोलकर Film LUT Presets देखें।' },
      { start: 4.5, end: 9.5, text: 'Tokyo Night या Golden Alpine चुनते ही प्रीव्यू पर ग्रेड लागू होगा।' },
      { start: 9.5, end: 14, text: 'Contrast, Saturation और Temperature से हल्का फाइन-ट्यून करें।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'color',
      labelHi: 'Color Grading खोलें',
    },
    videoUrl: '/tutorials/14-effects-color-grading.mp4',
    posterUrl: '/tutorials/14-effects-color-grading.jpg',
    vttUrl: '/tutorials/14-effects-color-grading.vtt',
  },
  {
    id: 'tut-15',
    number: 15,
    slug: '15-text-animated-captions',
    title: 'Text aur animated captions kaise add karein',
    titleHi: 'टेक्स्ट और एनिमेटेड कैप्शन कैसे जोड़ें',
    category: 'Effects and Animation Course',
    summaryHi:
      'वीडियो पर एनिमेटेड टाइटल (Slide Up, Pop, Typewriter) और टाइमलाइन सबटाइटल्स जोड़ना सीखें।',
    stepsHi: [
      'टाइमलाइन के ऊपर "Text" बटन या इंस्पेक्टर के "Text" टैब में "+ Add Title" दबाएं।',
      'अपना टेक्स्ट टाइप करें, रंग चुनें और Animation में Fade, Slide Up, Pop या Typewriter सेट करें।',
      'नीचे Subtitles सेक्शन में "+ Add Caption" से किसी भी सेकंड पर सबटाइटल जोड़ें या .SRT डाउनलोड करें।',
    ],
    narrationHi:
      'वीडियो पर टेक्स्ट लगाने के लिए Text टैब में Add Title दबाएं। अब अपना टाइटल लिखें, पसंदीदा रंग चुनें और Pop या Slide Up एनीमेशन लगाएं। नीचे आप सबटाइटल्स भी एडिट कर सकते हैं और चाहें तो SRT फाइल डाउनलोड कर सकते हैं।',
    cues: [
      { start: 0, end: 4.5, text: 'टाइमलाइन या Text टैब में Add Title पर क्लिक करें।' },
      { start: 4.5, end: 9.5, text: 'अपना टाइटल लिखें, कलर चुनें और Pop या Slide Up एनीमेशन सेट करें।' },
      { start: 9.5, end: 14, text: 'नीचे Subtitles लिस्ट में हर लाइन का समय और टेक्स्ट एडिट करें।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'text',
      labelHi: 'Text और Captions खोलें',
    },
    videoUrl: '/tutorials/15-text-animated-captions.mp4',
    posterUrl: '/tutorials/15-text-animated-captions.jpg',
    vttUrl: '/tutorials/15-text-animated-captions.vtt',
  },
  {
    id: 'tut-16',
    number: 16,
    slug: '16-voice-recording',
    title: 'Apni voice recording kaise add karein',
    titleHi: 'अपनी वॉयस रिकॉर्डिंग कैसे जोड़ें',
    category: 'Voice and Captions Course',
    summaryHi:
      'सीधे ऐप के अंदर अपनी आवाज़ रिकॉर्ड करना, पॉज़/रिज़्यूम करना और रिकॉर्डिंग को प्रोजेक्ट में जोड़ना सीखें।',
    stepsHi: [
      'AI Studio में "03 Voice & Script" टैब खोलें।',
      'बाईं या दाईं ओर Voice Recorder में "Start Recording" दबाएं और माइक्रोफोन की अनुमति दें।',
      'रिकॉर्डिंग पूरी होने पर "Stop & Attach" दबाएं — आपकी आवाज़ सीधे प्रोजेक्ट और Voice ट्रैक में जुड़ जाएगी।',
    ],
    narrationHi:
      'अपनी खुद की आवाज़ रिकॉर्ड करने के लिए AI Studio में Voice and Script टैब पर जाएं। यहाँ बिल्ट-इन Voice Recorder में रिकॉर्डिंग शुरू करें, बीच में पॉज़ भी कर सकते हैं और Stop दबाते ही आवाज़ सीधे आपके प्रोजेक्ट में जुड़ जाएगी।',
    cues: [
      { start: 0, end: 4.5, text: 'AI Studio के 03 Voice & Script टैब में Voice Recorder देखें।' },
      { start: 4.5, end: 9, text: 'Start Recording दबाकर साफ आवाज़ में अपना वॉइसओवर बोलें।' },
      { start: 9, end: 13.5, text: 'Stop & Attach करते ही ऑडियो वेवफॉर्म के साथ प्रोजेक्ट में जुड़ जाता है।' },
    ],
    practiceTarget: {
      screen: 'ai-studio',
      aiStudioTab: 'voice',
      labelHi: 'Voice Recorder खोलें',
    },
    videoUrl: '/tutorials/16-voice-recording.mp4',
    posterUrl: '/tutorials/16-voice-recording.jpg',
    vttUrl: '/tutorials/16-voice-recording.vtt',
  },
  {
    id: 'tut-17',
    number: 17,
    slug: '17-script-to-captions-scenes',
    title: 'Script se captions aur scenes kaise banayein',
    titleHi: 'स्क्रिप्ट से कैप्शन और सीन कैसे बनाएं',
    category: 'Voice and Captions Course',
    summaryHi:
      'लिखी हुई या ट्रांसक्राइब की गई स्क्रिप्ट को टाइम-सिंक कैप्शन और B-roll सीन प्लान में बदलें।',
    stepsHi: [
      'AI Studio के "03 Voice & Script" टैब में अपनी स्क्रिप्ट लिखें, या .TXT फाइल इम्पोर्ट करें।',
      'अगर आपने वॉयस रिकॉर्ड की है तो "Transcribe to Script" से बोलकर स्क्रिप्ट बनाएं।',
      '"04 AI Auto-Edit" में Generate AI Edit दबाने पर स्क्रिप्ट के हर वाक्य से ऑटोमैटिक कैप्शन और सीन बन जाते हैं।',
    ],
    narrationHi:
      'स्क्रिप्ट से कैप्शन बनाना बहुत आसान है। Voice and Script बॉक्स में अपनी स्क्रिप्ट पेस्ट करें या TXT फाइल लाएं। जब आप Generate AI Edit चलाएंगे, तो ऐप हर वाक्य के हिसाब से टाइमलाइन पर सही समय के कैप्शन और सीन खुद सेट कर देगा।',
    cues: [
      { start: 0, end: 4.5, text: 'Script & Captions बॉक्स में अपनी स्क्रिप्ट लिखें या .TXT इम्पोर्ट करें।' },
      { start: 4.5, end: 9.5, text: 'चाहें तो रिकॉर्ड की गई आवाज़ को Transcribe to Script से टेक्स्ट में बदलें।' },
      { start: 9.5, end: 14, text: 'AI Auto-Edit चलाते ही पूरी स्क्रिप्ट के टाइम-सिंक सबटाइटल्स तैयार हो जाते हैं।' },
    ],
    practiceTarget: {
      screen: 'ai-studio',
      aiStudioTab: 'voice',
      labelHi: 'Script Editor खोलें',
    },
    videoUrl: '/tutorials/17-script-to-captions-scenes.mp4',
    posterUrl: '/tutorials/17-script-to-captions-scenes.jpg',
    vttUrl: '/tutorials/17-script-to-captions-scenes.vtt',
  },
  {
    id: 'tut-18',
    number: 18,
    slug: '18-ai-voice',
    title: 'AI voice kaise use karein',
    titleHi: 'AI वॉयसओवर कैसे यूज़ करें',
    category: 'Voice and Captions Course',
    summaryHi:
      'अपनी लिखी स्क्रिप्ट से AI Voiceover तैयार करके सीधे ऑडियो ट्रैक में जोड़ना सीखें।',
    stepsHi: [
      '"03 Voice & Script" टैब में स्क्रिप्ट बॉक्स के नीचे "Optional AI Voiceover" सेक्शन देखें।',
      'Kore, Puck, Charon, Fenrir या Zephyr में से कोई वॉयस प्रीसेट चुनें।',
      '"Generate Voice" बटन दबाएं — तैयार ऑडियो फाइल अपने आप प्रोजेक्ट में जुड़ जाएगी।',
    ],
    narrationHi:
      'अगर आप खुद बोलकर रिकॉर्ड नहीं करना चाहते तो Optional AI Voiceover का इस्तेमाल करें। अपनी स्क्रिप्ट लिखने के बाद Kore या Puck जैसी आवाज़ चुनें और Generate Voice दबाएं। कुछ ही सेकंड में साफ AI वॉयसओवर आपके प्रोजेक्ट में जुड़ जाएगा।',
    cues: [
      { start: 0, end: 4.5, text: 'Voice & Script टैब में स्क्रिप्ट बॉक्स के नीचे AI Voiceover सेक्शन खोलें।' },
      { start: 4.5, end: 9, text: 'Kore, Puck या Zephyr में से आवाज़ का स्टाइल चुनें।' },
      { start: 9, end: 13.5, text: 'Generate Voice दबाते ही ऑडियो बनकर प्रोजेक्ट में जुड़ जाता है।' },
    ],
    practiceTarget: {
      screen: 'ai-studio',
      aiStudioTab: 'voice',
      labelHi: 'AI Voiceover आज़माएं',
    },
    videoUrl: '/tutorials/18-ai-voice.mp4',
    posterUrl: '/tutorials/18-ai-voice.jpg',
    vttUrl: '/tutorials/18-ai-voice.vtt',
  },
  {
    id: 'tut-19',
    number: 19,
    slug: '19-broll-videos-photos',
    title: 'B-roll videos aur photos kaise add karein',
    titleHi: 'B-Roll वीडियो और फोटो कैसे जोड़ें',
    category: 'Voice and Captions Course',
    summaryHi:
      'वीडियो को दिलचस्प बनाने के लिए मुख्य फुटेज के ऊपर V2 ट्रैक पर B-roll क्लिप और AI सुझाव जोड़ें।',
    stepsHi: [
      'AI Studio के "02 Footage & B-Roll" टैब में नीचे "B-Roll Cutaway Clips" सेक्शन खोलें।',
      '"Upload B-Roll" से अपने क्लिप या फोटो जोड़ें, या सैंपल B-Roll पर क्लिक करें।',
      'स्क्रिप्ट के हिसाब से आइडिया पाने के लिए दाईं तरफ "Suggest from Script" बटन दबाएं।',
    ],
    narrationHi:
      'वीडियो को बोरिंग होने से बचाने के लिए B-Roll क्लिप्स बहुत काम आते हैं। Footage and B-Roll टैब में Upload B-Roll दबाकर सेकेंडरी वीडियो या फोटो जोड़ें। AI Auto-Edit इन्हें अपने आप V2 ओवरले ट्रैक पर सही जगह लगा देगा।',
    cues: [
      { start: 0, end: 4.5, text: '02 Footage & B-Roll टैब में B-Roll Cutaway Clips सेक्शन खोलें।' },
      { start: 4.5, end: 9.5, text: 'अपने फोटो/वीडियो अपलोड करें या Suggest from Script से आइडिया लें।' },
      { start: 9.5, end: 14, text: 'AI एडिटिंग और टाइमलाइन में ये क्लिप्स V2 ट्रैक पर जुड़ जाते हैं।' },
    ],
    practiceTarget: {
      screen: 'ai-studio',
      aiStudioTab: 'media',
      labelHi: 'B-Roll सेक्शन खोलें',
    },
    videoUrl: '/tutorials/19-broll-videos-photos.mp4',
    posterUrl: '/tutorials/19-broll-videos-photos.jpg',
    vttUrl: '/tutorials/19-broll-videos-photos.vtt',
  },
  {
    id: 'tut-20',
    number: 20,
    slug: '20-music-beat-sync',
    title: 'Music aur beat sync kaise karein',
    titleHi: 'म्यूज़िक और बीट सिंक कैसे करें',
    category: 'Voice and Captions Course',
    summaryHi:
      'बैकग्राउंड म्यूज़िक जोड़ना, टाइमलाइन पर बैंगनी बीट मार्कर देखना और क्लिप्स को बीट पर स्नैप करना सीखें।',
    stepsHi: [
      'AI Studio के "03 Voice & Script" टैब में Background Music सेक्शन से ऑडियो या सैंपल बीट ट्रैक जोड़ें।',
      'टाइमलाइन एडिटर में "Beat Snap" चेकबॉक्स ऑन रखें ताकि क्लिप ड्रैग करते समय बीट पर चिपके।',
      'किसी क्लिप को चुनकर इंस्पेक्टर के "Audio" टैब में "Snap Clip Start to Nearest Beat" दबाएं और वॉल्यूम व फेड सेट करें।',
    ],
    narrationHi:
      'म्यूज़िक की बीट पर कट लगाने के लिए पहले Background Music जोड़ें। अब टाइमलाइन पर ऊपर रूलर में बैंगनी बीट निशान दिखेंगे। Beat Snap ऑन रखें या Audio टैब में Snap Clip Start to Nearest Beat दबाकर क्लिप को बिल्कुल बीट पर लॉक करें।',
    cues: [
      { start: 0, end: 4.5, text: 'Voice & Script में अपना म्यूज़िक या सैंपल Beat Track अटैच करें।' },
      { start: 4.5, end: 9.5, text: 'एडिटर में Beat Snap ऑन करें — रूलर पर बैंगनी बीट मार्क दिखेंगे।' },
      { start: 9.5, end: 14, text: 'Audio टैब से वॉल्यूम, फेड इन/आउट और Nearest Beat Snap इस्तेमाल करें।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'audio',
      labelHi: 'Audio व Beat Sync खोलें',
    },
    videoUrl: '/tutorials/20-music-beat-sync.mp4',
    posterUrl: '/tutorials/20-music-beat-sync.jpg',
    vttUrl: '/tutorials/20-music-beat-sync.vtt',
  },
  {
    id: 'tut-21',
    number: 21,
    slug: '21-masking-advanced-animations',
    title: 'Masking aur advanced animations kaise karein',
    titleHi: 'मास्किंग और एडवांस एनीमेशन कैसे करें',
    category: 'Professional Editing Course',
    summaryHi:
      'Circle या Rectangle Shape Mask लगाकर पिक्चर-इन-पिक्चर और कीफ्रेम के साथ क्रिएटिव मोशन बनाएं।',
    stepsHi: [
      'कोई भी क्लिप चुनकर इंस्पेक्टर में "FX" टैब खोलें और नीचे "Shape Mask" सेक्शन पर आएं।',
      'None की जगह "Circle / Ellipse" या "Rectangle" चुनें।',
      'Mask Width, Height और X/Y ऑफसेट एडजस्ट करें, फिर Keys टैब में Position/Scale कीफ्रेम जोड़ें।',
    ],
    narrationHi:
      'प्रोफेशनल मास्किंग के लिए क्लिप चुनकर FX टैब में Shape Mask खोलें। यहाँ आप सर्कल या रेक्टैंगल मास्क चुनकर वीडियो को गोल या कस्टम आकार में क्रॉप कर सकते हैं। Width और Offset सेट करने के बाद Keys टैब से इसे एनिमेट भी कर सकते हैं।',
    cues: [
      { start: 0, end: 4.5, text: 'FX टैब में नीचे Shape Mask ड्रॉपडाउन से Circle या Rectangle चुनें।' },
      { start: 4.5, end: 9.5, text: 'Mask Width, Height और X/Y स्लाइडर से मास्क का आकार और जगह बदलें।' },
      { start: 9.5, end: 14, text: 'Keys टैब में Position और Scale कीफ्रेम जोड़कर एडवांस एनीमेशन बनाएं।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'effects',
      labelHi: 'Shape Mask खोलें',
    },
    videoUrl: '/tutorials/21-masking-advanced-animations.mp4',
    posterUrl: '/tutorials/21-masking-advanced-animations.jpg',
    vttUrl: '/tutorials/21-masking-advanced-animations.vtt',
  },
  {
    id: 'tut-22',
    number: 22,
    slug: '22-video-preview',
    title: 'Video preview kaise dekhein',
    titleHi: 'वीडियो प्रीव्यू कैसे देखें',
    category: 'Professional Editing Course',
    summaryHi:
      'एक्सपोर्ट करने से पहले पूरे मल्टी-ट्रैक एडिट, कैप्शन, मास्क और कलर ग्रेड को रियल-टाइम प्लेबैक में चेक करें।',
    stepsHi: [
      'एडिटर के बीच में वीडियो मॉनिटर के नीचे नीला "Play" बटन दबाएं (या Spacebar दबाएं)।',
      'शुरुआत पर लौटने के लिए Skip Back और एक फ्रेम आगे बढ़ने के लिए Step Forward इस्तेमाल करें।',
      'टाइम रूलर पर कहीं भी क्लिक करके किसी भी सेकंड का सीन तुरंत जांचें।',
    ],
    narrationHi:
      'एडिटिंग चेक करने के लिए प्लेयर के नीचे Play बटन या कीबोर्ड का Spacebar दबाएं। आप Skip Back से शुरू में जा सकते हैं, Step Forward से बारीक फ्रेम चेक कर सकते हैं और टाइम रूलर पर क्लिक करके किसी भी सीन का प्रीव्यू देख सकते हैं।',
    cues: [
      { start: 0, end: 4.5, text: 'Play बटन या Spacebar दबाकर लाइव मल्टी-ट्रैक प्रीव्यू चलाएं।' },
      { start: 4.5, end: 9, text: 'Skip Back और Step Forward से बारीक कट और कैप्शन चेक करें।' },
      { start: 9, end: 13.5, text: 'रूलर पर क्लिक करके तुरंत किसी भी सेकंड पर जंप करें।' },
    ],
    practiceTarget: {
      screen: 'editor',
      editorInspectorTab: 'transform',
      labelHi: 'Preview मॉनिटर खोलें',
    },
    videoUrl: '/tutorials/22-video-preview.mp4',
    posterUrl: '/tutorials/22-video-preview.jpg',
    vttUrl: '/tutorials/22-video-preview.vtt',
  },
  {
    id: 'tut-23',
    number: 23,
    slug: '23-final-video-export',
    title: 'Final video export kaise karein',
    titleHi: 'फाइनल वीडियो एक्सपोर्ट कैसे करें',
    category: 'Export and Project Management',
    summaryHi:
      'बिना किसी वॉटरमार्क के 480p, 720p या 1080p MP4 वीडियो रेंडर और डाउनलोड करना सीखें।',
    stepsHi: [
      'एडिटर के ऊपर दाईं ओर नीला "Export MP4" बटन दबाएं।',
      'अपनी पसंद का Resolution (480p, 720p, 1080p), FPS (24/30/60) और Subtitles ऑन/ऑफ चुनें।',
      '"Render MP4" पर क्लिक करें — रेंडरिंग पूरी होने पर वीडियो प्रीव्यू के साथ Download MP4 बटन मिल जाएगा।',
    ],
    narrationHi:
      'वीडियो सेव करने के लिए ऊपर Export MP4 बटन पर क्लिक करें। यहाँ 480p, 720p या 1080p रेजोल्यूशन और फ्रेम रेट चुनें। Render MP4 दबाते ही असली MP4 वीडियो बिना किसी वॉटरमार्क के रेंडर हो जाता है, जिसे आप तुरंत डाउनलोड कर सकते हैं।',
    cues: [
      { start: 0, end: 4.5, text: 'एडिटर में ऊपर दाईं ओर Export MP4 बटन पर क्लिक करें।' },
      { start: 4.5, end: 9.5, text: '480p, 720p या 1080p क्वालिटी और FPS सेट करके Render MP4 दबाएं।' },
      { start: 9.5, end: 14, text: 'कुछ ही पल में बिना वॉटरमार्क वाली MP4 फाइल डाउनलोड के लिए तैयार है।' },
    ],
    practiceTarget: {
      screen: 'editor',
      openExport: true,
      labelHi: 'Export MP4 खोलें',
    },
    videoUrl: '/tutorials/23-final-video-export.mp4',
    posterUrl: '/tutorials/23-final-video-export.jpg',
    vttUrl: '/tutorials/23-final-video-export.vtt',
  },
  {
    id: 'tut-24',
    number: 24,
    slug: '24-save-reopen-project',
    title: 'Project save aur reopen kaise karein',
    titleHi: 'प्रोजेक्ट सेव और दोबारा ओपन कैसे करें',
    category: 'Export and Project Management',
    summaryHi:
      'ऑटो-सेव के साथ-साथ प्रोजेक्ट की .rcut.json बैकअप फाइल सेव करना और Library या Home से दोबारा खोलना सीखें।',
    stepsHi: [
      'आपके सारे बदलाव ब्राउज़र स्टोरेज में अपने आप सेव रहते हैं; "Library" या "Home" में सभी प्रोजेक्ट्स दिखते हैं।',
      'बैकअप रखने के लिए प्रोजेक्ट कार्ड पर Download आइकन दबाकर .rcut.json फाइल सेव करें।',
      'बाद में होम स्क्रीन के "Import Project" बटन से वह फाइल चुनें या "Open Editor" से कोई भी प्रोजेक्ट दोबारा खोलें।',
    ],
    narrationHi:
      'आपका हर बदलाव अपने आप सेव होता रहता है और आप Library या Home से किसी भी प्रोजेक्ट को दोबारा खोल सकते हैं। बैकअप के लिए प्रोजेक्ट कार्ड के डाउनलोड बटन से .rcut.json फाइल सेव करें और जरूरत पड़ने पर Import Project से वापस लोड करें।',
    cues: [
      { start: 0, end: 4.5, text: 'Library और Home में आपके सभी सेव किए गए प्रोजेक्ट्स सुरक्षित रहते हैं।' },
      { start: 4.5, end: 9.5, text: 'डाउनलोड बटन से आप प्रोजेक्ट की बैकअप .rcut.json फाइल भी रख सकते हैं।' },
      { start: 9.5, end: 14, text: 'Open Editor या Import Project से कोई भी पुराना एडिट तुरंत दोबारा खोलें।' },
    ],
    practiceTarget: {
      screen: 'library',
      labelHi: 'Project Library खोलें',
    },
    videoUrl: '/tutorials/24-save-reopen-project.mp4',
    posterUrl: '/tutorials/24-save-reopen-project.jpg',
    vttUrl: '/tutorials/24-save-reopen-project.vtt',
  },
];

function formatVttTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `00:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function cuesToWebVtt(cues: TutorialSubtitleCue[]): string {
  const lines = ['WEBVTT', ''];
  cues.forEach((cue, idx) => {
    lines.push(String(idx + 1));
    lines.push(`${formatVttTimestamp(cue.start)} --> ${formatVttTimestamp(cue.end)}`);
    lines.push(cue.text);
    lines.push('');
  });
  return lines.join('\n');
}

export function getActiveCueText(cues: TutorialSubtitleCue[], currentTime: number): string {
  const found = cues.find((c) => currentTime >= c.start && currentTime <= c.end);
  return found ? found.text : '';
}

export function toggleTutorialCompleted(completedIds: string[], lessonId: string): string[] {
  if (completedIds.includes(lessonId)) {
    return completedIds.filter((id) => id !== lessonId);
  }
  return [...completedIds, lessonId];
}

export function markTutorialCompleted(completedIds: string[], lessonId: string): string[] {
  if (completedIds.includes(lessonId)) return completedIds;
  return [...completedIds, lessonId];
}

export function formatTutorialProgress(
  completedIds: string[],
  lessons: TutorialLesson[] = HINDI_TUTORIALS,
): { completedCount: number; total: number; percent: number } {
  const validSet = new Set(lessons.map((l) => l.id));
  const completedCount = new Set(completedIds.filter((id) => validSet.has(id))).size;
  const total = lessons.length;
  const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0;
  return { completedCount, total, percent };
}

export function getAdjacentTutorials(
  lessonId: string,
  lessons: TutorialLesson[] = HINDI_TUTORIALS,
): { prev: TutorialLesson | null; next: TutorialLesson | null } {
  const idx = lessons.findIndex((l) => l.id === lessonId);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? lessons[idx - 1] : null,
    next: idx < lessons.length - 1 ? lessons[idx + 1] : null,
  };
}

export interface MasterTutorialChapter {
  id: string;
  number: number;
  startSec: number;
  endSec: number;
  title: string;
  titleHi: string;
  summaryHi: string;
  targetScreen: 'home' | 'ai-studio' | 'editor' | 'motion' | 'documentary' | 'typography' | 'chat' | 'audio' | 'media' | 'library' | 'export';
}

export const MASTER_TUTORIAL_CHAPTERS: MasterTutorialChapter[] = [
  { id: 'ch-01', number: 1, startSec: 0, endSec: 6, title: 'App Overview & Dual Theme', titleHi: 'ऐप का परिचय और डार्क/लाइट थीम', summaryHi: 'ReferenceCut AI का पूरा इंटरफेस और आसान स्टूडियो नेविगेशन।', targetScreen: 'home' },
  { id: 'ch-02', number: 2, startSec: 6, endSec: 12, title: 'Uploading Reference Videos', titleHi: 'रेफरेंस वीडियो अपलोड करना', summaryHi: 'एक या कई रेफरेंस वीडियो जोड़ें और सैंपल क्लिप्स आज़माएं।', targetScreen: 'ai-studio' },
  { id: 'ch-03', number: 3, startSec: 12, endSec: 18, title: 'AI Style & Reference Copying', titleHi: 'AI रेफरेंस कॉपी और ब्लूप्रिंट', summaryHi: 'कट्स, ज़ूम, बीट और कलर ग्रेड निकालकर अपनी फुटेज पर लागू करें।', targetScreen: 'ai-studio' },
  { id: 'ch-04', number: 4, startSec: 18, endSec: 24, title: 'Resumable Chunked Upload', titleHi: 'बड़ी फाइलों का पॉज़/रिज़्यूम अपलोड', summaryHi: 'बिना क्रैश हुए बड़ी वीडियो और मल्टी-फाइल अपलोड करें।', targetScreen: 'media' },
  { id: 'ch-05', number: 5, startSec: 24, endSec: 30, title: 'Multi-Track Timeline Editor', titleHi: 'मल्टी-ट्रैक टाइमलाइन एडिटर', summaryHi: 'V1, V2 B-Roll, Text, Voice और Music ट्रैक्स पर काम करें।', targetScreen: 'editor' },
  { id: 'ch-06', number: 6, startSec: 30, endSec: 36, title: 'Cut, Split, Trim & Reorder', titleHi: 'कट, स्प्लिट, ट्रिम और क्लिप ड्रैग', summaryHi: 'प्लेहेड पर क्लिप काटें, ट्रिम करें और ट्रैक के बीच मूव करें।', targetScreen: 'editor' },
  { id: 'ch-07', number: 7, startSec: 36, endSec: 42, title: 'Crop, Rotate, Flip & Speed', titleHi: 'क्रॉप, रोटेट, फ्लिप, स्पीड व फ्रीज़', summaryHi: 'स्लो/फास्ट मोशन, रिवर्स और फ्रीज़ फ्रेम टूल्स।', targetScreen: 'editor' },
  { id: 'ch-08', number: 8, startSec: 42, endSec: 48, title: 'Effects & Chroma Key', titleHi: 'ब्लर, ग्लो, ग्रेन और ग्रीन स्क्रीन', summaryHi: 'Chroma Key से बैकग्राउंड हटाएं और Blur/Glow/Shake लगाएं।', targetScreen: 'editor' },
  { id: 'ch-09', number: 9, startSec: 48, endSec: 54, title: 'Color Grading & LUTs', titleHi: 'सिनेमैटिक कलर ग्रेडिंग और शार्पनिंग', summaryHi: 'Film LUTs, Contrast, Exposure, Temperature और Sharpen।', targetScreen: 'editor' },
  { id: 'ch-10', number: 10, startSec: 54, endSec: 60, title: 'Motion Graphics Studio', titleHi: 'मोशन ग्राफिक्स और इंट्रो/आउट्रो', summaryHi: 'एनिमेटेड टाइटल, लोअर थर्ड, चार्ट और लोगो रिवील।', targetScreen: 'motion' },
  { id: 'ch-11', number: 11, startSec: 60, endSec: 66, title: 'Documentary Maker', titleHi: 'डॉक्यूमेंट्री मेकर और टाइमलाइन', summaryHi: 'AI स्क्रिप्ट, हिस्टोरिकल टाइमलाइन और डॉक्यूमेंट्री असेंबली।', targetScreen: 'documentary' },
  { id: 'ch-12', number: 12, startSec: 66, endSec: 72, title: 'Typography & Hindi Fonts', titleHi: 'टाइपोग्राफी स्टूडियो और हिंदी फॉन्ट्स', summaryHi: 'हिंदी व कस्टम TTF/OTF फॉन्ट्स, ग्रेडिएंट और काइनेटिक टेक्स्ट।', targetScreen: 'typography' },
  { id: 'ch-13', number: 13, startSec: 72, endSec: 78, title: 'Voice, STT & AI TTS', titleHi: 'आवाज़ रिकॉर्डिंग, ट्रांसक्रिप्शन व AI वॉयस', summaryHi: 'माइक रिकॉर्डिंग, स्क्रिप्ट कन्वर्जन और AI नैरेशन।', targetScreen: 'audio' },
  { id: 'ch-14', number: 14, startSec: 78, endSec: 84, title: 'Audio Cleanup & Beat Sync', titleHi: 'नॉइज़ रिडक्शन और म्यूज़िक बीट सिंक', summaryHi: 'बैकग्राउंड शोर हटाएं और बीट पर क्लिप्स सिंक करें।', targetScreen: 'audio' },
  { id: 'ch-15', number: 15, startSec: 84, endSec: 90, title: 'Subtitles & .SRT Export', titleHi: 'ऑटो सबटाइटल्स और .SRT एक्सपोर्ट', summaryHi: 'एनिमेटेड कैप्शन जोड़ें और SRT फाइल सेव करें।', targetScreen: 'editor' },
  { id: 'ch-16', number: 16, startSec: 90, endSec: 96, title: 'AI Chat Video Creator', titleHi: 'AI चैट से पूरा वीडियो एडिट करें', summaryHi: 'चैट में कमांड दें, प्रीव्यू देखें और एक क्लिक में लागू करें।', targetScreen: 'chat' },
  { id: 'ch-17', number: 17, startSec: 96, endSec: 102, title: 'Media Library & Storage', titleHi: 'मीडिया लाइब्रेरी और स्टोरेज कोटा', summaryHi: 'सभी अपलोडेड क्लिप्स, फॉन्ट्स और डिस्क स्पेस मैनेज करें।', targetScreen: 'media' },
  { id: 'ch-18', number: 18, startSec: 102, endSec: 108, title: '480p–4K MP4 & MOV Export', titleHi: '4K तक MP4 और MOV एक्सपोर्ट', summaryHi: '480p, 720p, 1080p, 2K या 4K में बिना वॉटरमार्क एक्सपोर्ट करें।', targetScreen: 'export' },
];

export const MASTER_TUTORIAL_META = {
  id: 'master-studio-guide',
  slug: 'master_studio_guide',
  title: 'ReferenceCut AI Complete Studio Masterclass (All 18 Workflows)',
  titleHi: 'ReferenceCut AI कम्प्लीट स्टूडियो मास्टरक्लास (18 अध्याय एक वीडियो में)',
  videoUrl: '/tutorials/master_studio_guide.mp4',
  posterUrl: '/tutorials/master_studio_guide.jpg',
  vttUrl: '/tutorials/master_studio_guide.vtt',
  durationSec: 108,
};

