import { NavTab } from '../types';

export interface InstitutePortalItem {
  id: string;
  name: string;
  shortName: string;
  category: string;
  tagline: string;
  logoUrl: string;
  internalTab?: NavTab;
  actionLabel?: string;
  isExternal?: boolean;
}

// External coaching portal URLs are intentionally kept server-side behind password auth.
export const INSTITUTE_PORTALS: InstitutePortalItem[] = [
  {
    id: 'next-toppers',
    name: 'Next Toppers',
    shortName: 'Next Toppers',
    category: 'Class 9-12 Branch',
    tagline: 'Separate Class 9-12 Aarambh, Abhay, Nirbhay batches, Next Toppers AI & downloads',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
    internalTab: 'next-toppers',
    actionLabel: 'Open Next Toppers',
  },
  {
    id: 'selection-way',
    name: 'Selection Bee (Selection Way)',
    shortName: 'Selection Bee',
    category: 'SSC / Railway / Govt',
    tagline: 'Selection Bee batches & dedicated Selection Way AI mentor inside Study Cloud',
    logoUrl: 'https://i.ibb.co/F4yHhxyF/IMG-4135.png',
    internalTab: 'inst-selection-way',
    actionLabel: 'Open Selection Bee',
  },
  {
    id: 'pw-mirror',
    name: 'PW Mirror Portal',
    shortName: 'PW Backup',
    category: 'PW Backup',
    tagline: 'Watch PW Backup & mirror batches, lectures & PDFs inside Study Cloud',
    logoUrl: 'https://i.ibb.co/h1YdY795/IMG-4134.png',
    internalTab: 'pw-mirror',
    actionLabel: 'Open PW Backup',
  },
  {
    id: 'bee-books',
    name: 'Free Books & Modules',
    shortName: 'Free Books',
    category: 'E-Books',
    tagline: '4,760+ NCERT, PW Modules, PYQs & Formula PDFs inside Study Cloud',
    logoUrl: 'https://i.ibb.co/S4NNmf24/IMG-4274.png',
    internalTab: 'books',
    actionLabel: 'Open Books Library',
  },
  {
    id: 'rwa',
    name: 'Rojgar With Ankit',
    shortName: 'Rojgar With Ankit',
    category: 'Govt & SSC',
    tagline: 'SSC, Police, Defence, Teaching & State Exams batches inside Study Cloud',
    logoUrl: 'https://i.ibb.co/rPSSc1D/IMG-4132.png',
    internalTab: 'inst-rwa',
    actionLabel: 'Open RWA Batches',
  },
  {
    id: 'mission-jeet',
    name: 'Mission Jeet',
    shortName: 'Mission Jeet',
    category: 'JEE / NEET / Boards',
    tagline: 'Focused Drona JEE, NEET & AITS lectures and PDFs inside Study Cloud',
    logoUrl: 'https://i.ibb.co/R4gdNrGJ/IMG-4136.png',
    internalTab: 'inst-mission-jeet',
    actionLabel: 'Open Mission Jeet',
  },
  {
    id: 'yes-officer',
    name: 'Yes Officer',
    shortName: 'Yes Officer',
    category: 'Banking',
    tagline: 'Banking, PO, Clerk & Perfection preparation inside Study Cloud',
    logoUrl: 'https://i.ibb.co/8gVcx0RF/IMG-5939.webp',
    internalTab: 'inst-yes-officer',
    actionLabel: 'Open Yes Officer',
  },
  {
    id: 'study-fun',
    name: 'Science & Fun',
    shortName: 'Science & Fun',
    category: 'Boards 9-12',
    tagline: '45 Science, CUET & Class 9-12 batches, lectures & notes inside Study Cloud',
    logoUrl: 'https://i.ibb.co/Hf3Q02xR/IMG-5991.jpg',
    internalTab: 'inst-study-fun',
    actionLabel: 'Open Science & Fun',
  },
  {
    id: 'futurekul',
    name: 'Futurekul',
    shortName: 'Futurekul',
    category: 'Govt Exams',
    tagline: 'General Studies, Science & State PCS batches inside Study Cloud',
    logoUrl: 'https://i.ibb.co/676BfqX6/IMG-4571.jpg',
    internalTab: 'inst-futurekul',
    actionLabel: 'Open Futurekul',
  },
  {
    id: 'master-sahab',
    name: 'Master Sahab',
    shortName: 'Master Sahab',
    category: 'Boards',
    tagline: 'Sanskrit, Manika, Shemushi & Class 10 batches inside Study Cloud',
    logoUrl: 'https://i.ibb.co/JRNh3xd3/IMG-4611.webp',
    internalTab: 'inst-master-sahab',
    actionLabel: 'Open Master Sahab',
  },
  {
    id: 'vibrant',
    name: 'Vibrant Academy',
    shortName: 'Vibrant Academy',
    category: 'IIT-JEE',
    tagline: 'Kota JEE Main & Advanced archive batches inside Study Cloud',
    logoUrl: 'https://i.ibb.co/LdRFR4WG/IMG-4218.png',
    internalTab: 'inst-vibrant',
    actionLabel: 'Open Vibrant Academy',
  },
  {
    id: 'sachin-academy',
    name: 'Sachin Academy',
    shortName: 'Sachin Academy',
    category: 'CTET / TET',
    tagline: 'CTET, UPTET, KVS & Teaching exam batches inside Study Cloud',
    logoUrl: 'https://i.ibb.co/Lzkbgnhz/IMG-4138.png',
    internalTab: 'inst-sachin-academy',
    actionLabel: 'Open Sachin Academy',
  },
  {
    id: 'unacademy-offline',
    name: 'Unacademy Offline',
    shortName: 'Unacademy Offline',
    category: 'JEE / NEET',
    tagline: 'Classroom JEE & NEET lectures, QBank & slides inside Study Cloud',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
    internalTab: 'inst-unacademy',
    actionLabel: 'Open Unacademy',
  },
  {
    id: 'unacademy-online',
    name: 'Unacademy Plus',
    shortName: 'Unacademy Plus',
    category: 'Multi Exam',
    tagline: 'JEE, NEET, UPSC & SSC educator playlists & PYQ QBank inside Study Cloud',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
    internalTab: 'inst-unacademy',
    actionLabel: 'Open Unacademy',
  },
];
