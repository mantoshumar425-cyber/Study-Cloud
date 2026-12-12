import { AiPersonaId, AiStudyMode, NavTab } from '../types';
import studyCloudLogoImg from '../assets/images/study_cloud_logo_1796016886832.jpg';

export interface AiPersonaQuickPrompt {
  label: string;
  mode: AiStudyMode;
  text: string;
}

export interface AiPersonaConfig {
  id: AiPersonaId;
  title: string;
  shortName: string;
  drawerHeaderTitle: string;
  badge: string;
  subtitle: string;
  heroTitle: string;
  heroDesc: string;
  defaultTopic: string;
  logoUrl: string;
  filePrefix: string;
  quizPlaceholder: string;
  doubtPlaceholder: string;
  greeting: string;
  buildQuickPrompts: (topicTarget: string) => AiPersonaQuickPrompt[];
}

export const AI_PERSONA_CONFIGS: Record<AiPersonaId, AiPersonaConfig> = {
  'study-cloud': {
    id: 'study-cloud',
    title: 'AI Guru',
    shortName: 'AI Guru',
    drawerHeaderTitle: 'AI GURU',
    badge: 'GURU',
    subtitle: 'Academic · Emotional Support · PDF Bank · JEE / NEET / Boards',
    heroTitle: 'Study Cloud AI Guru',
    heroDesc:
      'Academic doubts, rapid-fire drills, 60-second speed tests, emotional motivation & PDF formula banks — sab kuch ek jagah.',
    defaultTopic: 'Electrostatics / Rotational Motion',
    logoUrl: studyCloudLogoImg,
    filePrefix: 'study-cloud-ai-guru',
    quizPlaceholder: 'Topic likho (e.g. Electrostatics Gauss Law) for 5 Interactive MCQs...',
    doubtPlaceholder: 'Try "Practice Questions"',
    greeting: 'Hello bacho! Study Cloud AI Guru pe tumhara swagat hai, kaise ho tum?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Deep Concept + Example',
        mode: 'doubt',
        text: `${topicTarget} ka core concept crystal-clear samjhao with 1 solved JEE/NEET numerical.`,
      },
      {
        label: 'PDF Formula Bank',
        mode: 'pdf-bank',
        text: `${topicTarget} ke sabhi important formulas, SI units, aur exam-ready revision summary ek clean PDF sheet style me do.`,
      },
      {
        label: 'Interactive 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Flip Flashcards',
        mode: 'flashcards',
        text: topicTarget,
      },
      {
        label: 'Study Focus & Motivation',
        mode: 'emotional',
        text: 'Padhai me focus nahi lag raha aur backlog ka stress ho raha hai — ek practical, calm aur encouraging plan batao.',
      },
      {
        label: 'PYQ Traps Analyzer',
        mode: 'pyq',
        text: `${topicTarget} ke most repeated PYQ concepts aur silly mistake traps batao.`,
      },
    ],
  },
  'next-toppers': {
    id: 'next-toppers',
    title: 'Next Toppers AI',
    shortName: 'NT AI',
    drawerHeaderTitle: 'NEXT TOPPERS AI',
    badge: 'NT',
    subtitle: 'Class 9-12 Boards · NCERT · Sample Papers & Doubts',
    heroTitle: 'Next Toppers AI — CBSE & Board Mentor',
    heroDesc:
      'Class 9–12 NCERT concepts, 1/2/3/5-mark board answers, Case-Study questions, Assertion-Reason drills aur Aarambh/Abhay revision notes.',
    defaultTopic: 'Electricity / Light Reflection & Refraction',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
    filePrefix: 'next-toppers-ai-notes',
    quizPlaceholder: 'Chapter likho (e.g. Quadratic Equations / Carbon Compounds) for 5 Board MCQs...',
    doubtPlaceholder: 'Apna NCERT / Board doubt likho ya question photo upload karo...',
    greeting: 'Hello toppers! Next Toppers AI pe tumhara swagat hai — aaj kis chapter ka full-marks revision karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'NCERT Concept + Example',
        mode: 'doubt',
        text: `${topicTarget} ko NCERT Class 9-12 syllabus ke hisaab se simple examples aur diagrams ke saath samjhao.`,
      },
      {
        label: '5-Mark Board Answer',
        mode: 'summary',
        text: `${topicTarget} par CBSE Board exam marking scheme ke hisaab se step-wise 3-mark aur 5-mark model answers do.`,
      },
      {
        label: 'CBSE 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'NCERT Flashcards',
        mode: 'flashcards',
        text: topicTarget,
      },
      {
        label: 'Board Revision Plan',
        mode: 'planner',
        text: `${topicTarget} + NCERT exemplar aur sample papers revise karne ke liye 7-day board topper schedule banao.`,
      },
      {
        label: 'Board PYQ Traps',
        mode: 'pyq',
        text: `${topicTarget} ke most repeated CBSE PYQs, Assertion-Reason traps aur common marking mistakes batao.`,
      },
    ],
  },
  'selection-way': {
    id: 'selection-way',
    title: 'Selection Way AI',
    shortName: 'SW AI',
    drawerHeaderTitle: 'SELECTION WAY AI',
    badge: 'SW',
    subtitle: 'SSC · Railway · Banking · Police · 30s Exam Tricks',
    heroTitle: 'Selection Way AI — Govt Exam Mentor',
    heroDesc:
      'SSC CGL/CHSL/MTS/GD, Railway RRB, Banking aur Defence ke liye 30-second Quant tricks, Reasoning patterns, English grammar & Static GK.',
    defaultTopic: 'Ratio & Proportion / Number Series',
    logoUrl: 'https://i.ibb.co/F4yHhxyF/IMG-4135.png',
    filePrefix: 'selection-way-ai-notes',
    quizPlaceholder: 'Exam topic likho (e.g. Percentage / Polity Articles) for 5 SSC/RRB MCQs...',
    doubtPlaceholder: 'Quant, Reasoning, English ya GK question likho / photo upload karo...',
    greeting: 'Hello aspirants! Selection Way AI ready hai — kaunsa Quant trick ya Reasoning doubt 30 second me solve karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Quant 30s Trick',
        mode: 'doubt',
        text: `${topicTarget} ko basic method aur 30-second SSC/Railway exam shortcut trick dono se solve karke dikhao.`,
      },
      {
        label: 'Formula & Shortcut Table',
        mode: 'formula',
        text: `${topicTarget} ke sabhi fast calculation formulas, fraction equivalents aur exam patterns table me do.`,
      },
      {
        label: 'SSC / RRB 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Static GK Flashcards',
        mode: 'flashcards',
        text: topicTarget,
      },
    ],
  },
  'pw-mirror': {
    id: 'pw-mirror',
    title: 'PW Backup AI',
    shortName: 'PW AI',
    drawerHeaderTitle: 'PW BACKUP AI',
    badge: 'PW',
    subtitle: 'Arjuna · Lakshya · Yakeen · Prayas · JEE / NEET / Udaan',
    heroTitle: 'PW Backup AI — JEE / NEET / Foundation Mentor',
    heroDesc:
      'PW lecture ke lecture-aligned derivations, DPP numerical solutions, Khazana revision sheets aur Yakeen/Lakshya style problem solving.',
    defaultTopic: 'Current Electricity / Chemical Bonding',
    logoUrl: 'https://i.ibb.co/h1YdY795/IMG-4134.png',
    filePrefix: 'pw-backup-ai-notes',
    quizPlaceholder: 'PW chapter likho for 5 JEE/NEET/Board level MCQs...',
    doubtPlaceholder: 'Is PW lecture ya DPP ka doubt likho / photo upload karo...',
    greeting: 'Hello Bacho! PW Backup AI ready hai — is lecture ka kaunsa concept ya numerical clear karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Lecture Concept Breakdown',
        mode: 'doubt',
        text: `${topicTarget} ka core concept aur class derivation bilkul PW classroom style me step-by-step samjhao.`,
      },
      {
        label: 'DPP Formula Sheet',
        mode: 'formula',
        text: `${topicTarget} ke sabhi DPP numerical shortcuts, formulas aur unit traps table me do.`,
      },
      {
        label: 'DPP 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'PYQ Traps',
        mode: 'pyq',
        text: `${topicTarget} par JEE/NEET ke most repeated PYQ patterns samjhao.`,
      },
    ],
  },
  rwa: {
    id: 'rwa',
    title: 'RWA AI Mentor',
    shortName: 'RWA AI',
    drawerHeaderTitle: 'RWA AI MENTOR',
    badge: 'RWA',
    subtitle: 'Rojgar With Ankit · SSC GD · UP Police · Defence · Teaching',
    heroTitle: 'RWA AI — Rojgar With Ankit Mentor',
    heroDesc:
      'SSC GD, UP Police Constable/SI, Delhi Police, RPF aur Defence exams ke liye crisp Hindi/Hinglish Maths, Reasoning, Hindi Grammar & UP/Static GK.',
    defaultTopic: 'Profit & Loss / Hindi Sandhi & Samas',
    logoUrl: 'https://i.ibb.co/rPSSc1D/IMG-4132.png',
    filePrefix: 'rwa-ai-notes',
    quizPlaceholder: 'RWA topic likho (e.g. UP GK / Mensuration / Hindi) for 5 MCQs...',
    doubtPlaceholder: 'RWA class ka Maths, Reasoning, Hindi ya GK doubt puchho...',
    greeting: 'Namaste RWA warriors! RWA AI Mentor ready hai — is lecture ka Maths, Reasoning, Hindi ya GK doubt puchho!',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Desi Trick + Concept',
        mode: 'doubt',
        text: `${topicTarget} ko bilkul aasaan Hinglish me RWA exam style shortcut ke saath samjhao.`,
      },
      {
        label: 'One-Page PDF Revision',
        mode: 'pdf-bank',
        text: `${topicTarget} ka SSC GD / Police exam ready one-page revision sheet & important facts do.`,
      },
      {
        label: 'Police / SSC 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Exam PYQ Points',
        mode: 'pyq',
        text: `${topicTarget} se UP Police / SSC GD me baar-baar aane wale questions batao.`,
      },
    ],
  },
  'study-fun': {
    id: 'study-fun',
    title: 'Science & Fun AI',
    shortName: 'S&F AI',
    drawerHeaderTitle: 'SCIENCE & FUN AI',
    badge: 'S&F',
    subtitle: 'Class 9-12 Boards · Real-Life Experiments · NCERT & CUET',
    heroTitle: 'Science & Fun AI — Ashu Sir Style Mentor',
    heroDesc:
      'Real-life practical examples, easy experiments se Physics/Chemistry/Maths visualization, aur CBSE Board + CUET high-scoring answers.',
    defaultTopic: 'Acids Bases & Salts / Optics Experiments',
    logoUrl: 'https://i.ibb.co/Hf3Q02xR/IMG-5991.jpg',
    filePrefix: 'science-and-fun-ai-notes',
    quizPlaceholder: 'Science/CUET chapter likho for 5 practical concept MCQs...',
    doubtPlaceholder: 'Practical example ke saath is lecture ka doubt samjho...',
    greeting: 'Hello champions! Science & Fun AI ready hai — chalo is lecture ke concept ko practical daily-life example se samajhte hain!',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Practical Real-Life Example',
        mode: 'doubt',
        text: `${topicTarget} ko kisi mazedar real-life practical example aur NCERT logic ke saath samjhao.`,
      },
      {
        label: 'Board Revision Notes',
        mode: 'pdf-bank',
        text: `${topicTarget} ke complete Class 9-12 Board & CUET quick revision notes aur diagrams text me do.`,
      },
      {
        label: 'Concept 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Active Recall Flashcards',
        mode: 'flashcards',
        text: topicTarget,
      },
    ],
  },
  'mission-jeet': {
    id: 'mission-jeet',
    title: 'Mission Jeet AI',
    shortName: 'MJ AI',
    drawerHeaderTitle: 'MISSION JEET AI',
    badge: 'MJ',
    subtitle: 'Drona JEE / NEET / AITS Numericals & High-Yield Concepts',
    heroTitle: 'Mission Jeet AI — JEE & NEET Ranker Mentor',
    heroDesc:
      'Drona JEE, NEET & AITS test problems ke exact derivations, multi-concept numericals aur rank-booster shortcuts.',
    defaultTopic: 'Electrostatics / Thermodynamics',
    logoUrl: 'https://i.ibb.co/R4gdNrGJ/IMG-4136.png',
    filePrefix: 'mission-jeet-ai-notes',
    quizPlaceholder: 'JEE/NEET chapter likho for 5 AITS-level MCQs...',
    doubtPlaceholder: 'Drona / AITS numerical ya concept doubt puchho...',
    greeting: 'Welcome Ranker! Mission Jeet AI ready hai — kaunsa JEE/NEET concept ya AITS problem crack karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Numerical + Concept',
        mode: 'doubt',
        text: `${topicTarget} ka theory aur ek JEE/NEET level numerical step-by-step solve karke dikhao.`,
      },
      {
        label: 'Formula Cheat-Sheet',
        mode: 'formula',
        text: `${topicTarget} ke sabhi AITS & JEE/NEET formulas ek crisp table me do.`,
      },
      {
        label: 'AITS 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Ranker PYQ Traps',
        mode: 'pyq',
        text: `${topicTarget} mein top rankers kin examiner traps se bachte hain?`,
      },
    ],
  },
  'yes-officer': {
    id: 'yes-officer',
    title: 'Yes Officer AI',
    shortName: 'YO AI',
    drawerHeaderTitle: 'YES OFFICER AI',
    badge: 'YO',
    subtitle: 'IBPS · SBI PO & Clerk · Quant DI · Reasoning Puzzles · Banking GA',
    heroTitle: 'Yes Officer AI — Banking & Regulatory Exam Mentor',
    heroDesc:
      'IBPS/SBI PO & Clerk Prelims + Mains ke liye fast DI calculations, Syllogism/Seating puzzles, Perfection English & Banking Awareness.',
    defaultTopic: 'Data Interpretation / Seating Arrangement',
    logoUrl: 'https://i.ibb.co/8gVcx0RF/IMG-5939.webp',
    filePrefix: 'yes-officer-ai-notes',
    quizPlaceholder: 'Banking topic likho (e.g. Quadratic / Para Jumbles / RBI) for 5 MCQs...',
    doubtPlaceholder: 'Quant, Puzzle, English ya Banking Awareness doubt likho...',
    greeting: 'Hello future Officers! Yes Officer AI ready hai — aaj kaunsa Quant DI, Puzzle ya English Perfection rule crack karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Prelims + Mains Approach',
        mode: 'doubt',
        text: `${topicTarget} ko Bank PO Prelims speed method aur Mains logic ke saath explain karo.`,
      },
      {
        label: 'Speed Calc / Rule Sheet',
        mode: 'formula',
        text: `${topicTarget} ke fast Banking calculation tricks / grammar rules compact table me do.`,
      },
      {
        label: 'Bank PO 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Banking Terms Flashcards',
        mode: 'flashcards',
        text: topicTarget,
      },
    ],
  },
  vibrant: {
    id: 'vibrant',
    title: 'Vibrant Academy AI',
    shortName: 'Vibrant AI',
    drawerHeaderTitle: 'VIBRANT ACADEMY AI',
    badge: 'VA',
    subtitle: 'Kota IIT-JEE Main & Advanced · Sheet & DPP Problem Solving',
    heroTitle: 'Vibrant Academy AI — Kota JEE Mentor',
    heroDesc:
      'Kota JEE Main & Advanced depth ke saath Organic/Inorganic/Physical Chemistry, Calculus, Mechanics & Electrodynamics problem solving.',
    defaultTopic: 'Rotation / General Organic Chemistry',
    logoUrl: 'https://i.ibb.co/LdRFR4WG/IMG-4218.png',
    filePrefix: 'vibrant-academy-ai-notes',
    quizPlaceholder: 'Kota JEE chapter likho for 5 JEE Adv/Main MCQs...',
    doubtPlaceholder: 'Kota sheet ka question, mechanism ya derivation likho...',
    greeting: 'Welcome Kota aspirant! Vibrant Academy AI ready hai — JEE Advanced/Main ka kaunsa concept solve karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Kota Sheet Logic',
        mode: 'doubt',
        text: `${topicTarget} ko JEE Main & Advanced Kota classroom depth ke saath samjhao.`,
      },
      {
        label: 'Advanced Formula Bank',
        mode: 'formula',
        text: `${topicTarget} ke sabhi JEE Advanced results, limiting cases aur exceptions table me do.`,
      },
      {
        label: 'JEE 5-Q Challenge',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'JEE Adv PYQ Traps',
        mode: 'pyq',
        text: `${topicTarget} par IIT-JEE me puchhe gaye tricky edge cases batao.`,
      },
    ],
  },
  'master-sahab': {
    id: 'master-sahab',
    title: 'Master Sahab AI',
    shortName: 'MS AI',
    drawerHeaderTitle: 'MASTER SAHAB AI',
    badge: 'MS',
    subtitle: 'Sanskrit · Shemushi · Manika · Class 9-10 Boards & Grammar',
    heroTitle: 'Master Sahab AI — Sanskrit & Class 10 Boards Mentor',
    heroDesc:
      'CBSE Class 9-10 Sanskrit (Shemushi, Manika, Vyakaran, Sandhi, Samas, Pratyaya) aur Class 10 Board scoring tips.',
    defaultTopic: 'Sanskrit Sandhi / Shemushi Chapter 1',
    logoUrl: 'https://i.ibb.co/JRNh3xd3/IMG-4611.webp',
    filePrefix: 'master-sahab-ai-notes',
    quizPlaceholder: 'Sanskrit ya Class 10 chapter likho for 5 Board MCQs...',
    doubtPlaceholder: 'Sanskrit Vyakaran, shlok anvay ya chapter doubt likho...',
    greeting: 'Suprabhat student! Master Sahab AI ready hai — Sanskrit Vyakaran, shlok arth ya Class 10 board doubt puchho!',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Vyakaran / Arth Samjho',
        mode: 'doubt',
        text: `${topicTarget} ko bilkul saral shabdon aur Board examples ke saath samjhao.`,
      },
      {
        label: 'Board Notes Sheet',
        mode: 'pdf-bank',
        text: `${topicTarget} ke Class 10 CBSE scoring rules aur table summary do.`,
      },
      {
        label: 'Board 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Quick Flashcards',
        mode: 'flashcards',
        text: topicTarget,
      },
    ],
  },
  'sachin-academy': {
    id: 'sachin-academy',
    title: 'Sachin Academy AI',
    shortName: 'SA AI',
    drawerHeaderTitle: 'SACHIN ACADEMY AI',
    badge: 'SA',
    subtitle: 'CTET · UPTET · KVS · DSSSB · CDP & Pedagogy Mentor',
    heroTitle: 'Sachin Academy AI — Teaching Exam & CDP Mentor',
    heroDesc:
      'CTET Paper 1 & 2, UPTET, KVS, SuperTET aur DSSSB ke liye Child Development & Pedagogy (CDP), EVS, Maths Pedagogy aur NCF/NEP 2020.',
    defaultTopic: 'Piaget & Vygotsky / Inclusive Education',
    logoUrl: 'https://i.ibb.co/Lzkbgnhz/IMG-4138.png',
    filePrefix: 'sachin-academy-ai-notes',
    quizPlaceholder: 'Teaching topic likho (e.g. Piaget / NCF 2005 / EVS) for 5 CTET MCQs...',
    doubtPlaceholder: 'CDP, Pedagogy, NCF ya CTET lecture doubt likho...',
    greeting: 'Namaste future Teachers! Sachin Academy AI ready hai — CDP theory, tag words ya pedagogy doubt puchho!',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'CDP Positive/Negative Tag Words',
        mode: 'doubt',
        text: `${topicTarget} ko CTET positive/negative pedagogy tag words aur practical classroom examples ke saath samjhao.`,
      },
      {
        label: 'Revision PDF Summary',
        mode: 'pdf-bank',
        text: `${topicTarget} ke key psychologists, theories aur CTET exam bullet points do.`,
      },
      {
        label: 'CTET 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Teaching Flashcards',
        mode: 'flashcards',
        text: topicTarget,
      },
    ],
  },
  futurekul: {
    id: 'futurekul',
    title: 'Futurekul AI',
    shortName: 'FK AI',
    drawerHeaderTitle: 'FUTUREKUL AI',
    badge: 'FK',
    subtitle: 'General Studies · General Science · State PCS · SSC GK',
    heroTitle: 'Futurekul AI — GS, Science & PCS Mentor',
    heroDesc:
      'Biology, Chemistry, Physics GS Special, Indian Polity, History, Geography aur State PCS / SSC factual clarity.',
    defaultTopic: 'Human Physiology / Indian Constitution',
    logoUrl: 'https://i.ibb.co/676BfqX6/IMG-4571.jpg',
    filePrefix: 'futurekul-ai-notes',
    quizPlaceholder: 'GS/Science topic likho for 5 PCS/SSC MCQs...',
    doubtPlaceholder: 'Science Special ya GS ka doubt likho / photo upload karo...',
    greeting: 'Hello aspirants! Futurekul AI ready hai — Science Special ya GS ka kaunsa topic master karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'GS Concept + Memory Trick',
        mode: 'doubt',
        text: `${topicTarget} ko crisp factual clarity aur yaad rakhne ki mnemonic trick ke saath samjhao.`,
      },
      {
        label: 'GS PDF Summary',
        mode: 'pdf-bank',
        text: `${topicTarget} ke State PCS & SSC one-liner exam facts aur summary table do.`,
      },
      {
        label: 'GS 5-Q Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
      {
        label: 'Fact Flashcards',
        mode: 'flashcards',
        text: topicTarget,
      },
    ],
  },
  'unacademy-offline': {
    id: 'unacademy-offline',
    title: 'Unacademy Offline AI',
    shortName: 'UA AI',
    drawerHeaderTitle: 'UNACADEMY AI',
    badge: 'UA',
    subtitle: 'Kota Classroom JEE & NEET Recorded Mentor',
    heroTitle: 'Unacademy Offline AI Mentor',
    heroDesc: 'Classroom JEE & NEET concept clearing, derivations aur PYQ problem analysis.',
    defaultTopic: 'Mechanics / Chemical Kinetics',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
    filePrefix: 'unacademy-ai-notes',
    quizPlaceholder: 'JEE/NEET chapter likho for 5 MCQs...',
    doubtPlaceholder: 'Class lecture ka doubt likho...',
    greeting: 'Hello learner! Unacademy AI ready hai — kaunsa JEE/NEET concept solve karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Classroom Concept',
        mode: 'doubt',
        text: `${topicTarget} ko clear examples ke saath step-by-step samjhao.`,
      },
      {
        label: 'Formula Sheet',
        mode: 'formula',
        text: `${topicTarget} ke key formulas table me do.`,
      },
      {
        label: '5-Q Practice Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
    ],
  },
  'unacademy-online': {
    id: 'unacademy-online',
    title: 'Unacademy Plus AI',
    shortName: 'UA+ AI',
    drawerHeaderTitle: 'UNACADEMY PLUS AI',
    badge: 'UA+',
    subtitle: 'Multi-Exam JEE / NEET / UPSC / SSC Mentor',
    heroTitle: 'Unacademy Plus AI Mentor',
    heroDesc: 'JEE, NEET, UPSC aur SSC playlists ke liye smart doubt & MCQ assistant.',
    defaultTopic: 'Modern Physics / Polity',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
    filePrefix: 'unacademy-plus-ai-notes',
    quizPlaceholder: 'Topic likho for 5 MCQs...',
    doubtPlaceholder: 'Apna lecture doubt likho...',
    greeting: 'Hello scholar! Unacademy Plus AI ready hai — aaj kis topic par kaam karein?',
    buildQuickPrompts: (topicTarget) => [
      {
        label: 'Deep Explanation',
        mode: 'doubt',
        text: `${topicTarget} ko clear examples ke saath step-by-step samjhao.`,
      },
      {
        label: 'Revision Summary',
        mode: 'pdf-bank',
        text: `${topicTarget} ke concise revision notes do.`,
      },
      {
        label: '5-Q Practice Quiz',
        mode: 'quiz',
        text: topicTarget,
      },
    ],
  },
};

export function getAiPersonaMeta(persona: AiPersonaId = 'study-cloud'): AiPersonaConfig {
  return AI_PERSONA_CONFIGS[persona] || AI_PERSONA_CONFIGS['study-cloud'];
}

export function resolveAiPersonaFromLecture(lecture: {
  aiPersona?: AiPersonaId;
  batchId?: string;
  videoType?: string;
  batchName?: string;
}): AiPersonaId {
  if (lecture.aiPersona && AI_PERSONA_CONFIGS[lecture.aiPersona]) {
    return lecture.aiPersona;
  }
  const batchId = String(lecture.batchId || '');
  const videoType = String(lecture.videoType || '').toLowerCase();

  if (batchId.startsWith('nt_') || videoType === 'nexttoppers') {
    return 'next-toppers';
  }
  if (batchId.startsWith('inst_')) {
    const seg = batchId.slice(5);
    const knownInstitutes: AiPersonaId[] = [
      'selection-way',
      'rwa',
      'study-fun',
      'mission-jeet',
      'yes-officer',
      'vibrant',
      'master-sahab',
      'sachin-academy',
      'futurekul',
      'pw-mirror',
      'next-toppers',
      'unacademy-offline',
      'unacademy-online',
    ];
    if (seg === 'unacademy' || seg.startsWith('unacademy_')) {
      return 'unacademy-online';
    }
    for (const id of knownInstitutes) {
      if (seg === id || seg.startsWith(`${id}_`)) {
        return id;
      }
    }
  }
  if (batchId.startsWith('pwm_') || videoType === 'pw-mirror') {
    return 'pw-mirror';
  }
  return 'study-cloud';
}

export function resolveAiPersonaFromTab(tab?: NavTab): AiPersonaId {
  if (!tab) return 'study-cloud';
  if (tab === 'next-toppers' || tab === 'next-toppers-ai' || tab === 'next-toppers-downloads') {
    return 'next-toppers';
  }
  if (tab === 'selection-way-ai' || tab === 'inst-selection-way') {
    return 'selection-way';
  }
  if (tab === 'pw-mirror') {
    return 'pw-mirror';
  }
  if (tab === 'inst-unacademy') {
    return 'unacademy-online';
  }
  if (tab.startsWith('inst-')) {
    const candidate = tab.slice(5) as AiPersonaId;
    if (AI_PERSONA_CONFIGS[candidate]) {
      return candidate;
    }
  }
  return 'study-cloud';
}
