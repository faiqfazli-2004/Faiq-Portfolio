import type { Section } from './machine';

export const sections: Section[] = ['WORK', 'ABOUT', 'SKILLS', 'JOURNEY', 'CONTACT'];
export const repository = 'https://github.com/faiqfazli-2004/DeenStrive-Application';
export const reviewedRevision = 'ca16309874bc89abcdc51505948cf518788668cd';
export type ContentBlock = { title: string; label?: string; paragraphs?: string[]; items?: string[] };
export type ContentLink = { label: string; href: string; download?: string; external?: boolean; featured?: boolean };
export type PortfolioContent = {
  subtitle: string; title: string; paragraphs: string[]; tracks: string[];
  blocks: ContentBlock[]; links?: ContentLink[];
};
export const content: Record<Section, PortfolioContent> = {
  WORK: {
    subtitle: 'FAIQ—001 / Featured project', title: 'DeenStrive',
    paragraphs: ['A gamified smart mosque attendance and engagement system, built as a solo mobile project with Flutter, Dart and Firebase.'],
    tracks: ['Solo project', 'Complete', 'Flutter / Dart / Firebase'],
    links: [
      { label: 'Visit Live Project', href: 'https://deenstrive.web.app/', external: true, featured: true },
      { label: 'View mobile source on GitHub', href: repository },
    ],
    blocks: [
      { title: 'Problem & objectives', label: '01 / CONTEXT', paragraphs: ['Manual attendance and disconnected records can make mosque participation harder to organise. DeenStrive explores a mobile approach for attendance, student profiles and participation.', 'The project context includes PSMZA Pusat Islam. Institutional adoption or wider deployment is not claimed.'], items: ['Provide NFC and geolocation attendance flows.', 'Connect attendance with student profiles and participation points.', 'Present attendance history, leaderboards and rewards in the app.'] },
      { title: 'Mobile features', label: '02 / USER FLOWS', items: ['Attendance through NFC or GPS, with device, permission and location-accuracy checks.', 'Email/password and Google sign-in with student profile completion.', 'Attendance history, points, filtered leaderboards and reward requests.', 'Profile-photo selection and upload flows, announcements and event screens.'] },
      { title: 'My role & architecture', label: '03 / SOLO DEVELOPMENT', paragraphs: ['I built the mobile application independently with Flutter and Dart, integrating Firebase services and device capabilities.', 'The client separates authentication, attendance, Firestore, image and notification work into services. Provider exposes authentication state to screens; Firestore streams supply profile, history and leaderboard data.'], items: ['Firebase Authentication, Cloud Firestore, Storage and Cloud Messaging.', 'NFC and geolocation integrations; Cloud Functions are used by the attendance client.'] },
      { title: 'Technical decisions', label: '04 / CHALLENGES', paragraphs: ['NFC scanning is asynchronous: the app waits for a tag after starting a session and ends an unsuccessful wait after 15 seconds. The GPS flow checks accuracy, accepts readings at or under 35 metres, retries readings above 35 through 50 metres, and rejects less accurate readings. That threshold is not a geofence radius.', 'Both attendance paths submit through the same callable client endpoint. The mobile payload does not select prayer type or award points; the server implementation is outside the reviewed repository, so its rules are not asserted here.'] },
      { title: 'Status & reflection', label: '05 / PROJECT NOTES', paragraphs: ['DeenStrive is complete as a solo project. Reviewing the mobile code shows the implemented client flows, but does not demonstrate live-device behavior, production deployment, institutional adoption or measured outcomes.', 'Working across asynchronous device permissions, account state and Firebase integrations gave me practical experience connecting mobile screens with services.'] },
    ],
  },
  ABOUT: {
    subtitle: 'FAIQ—002 / Behind the records', title: 'FAIQ',
    paragraphs: ["I’m FAIQ, a student developer at Politeknik Sultan Mizan Zainal Abidin in Malaysia. I completed Semester 5 in 2026 and am preparing for an internship.", 'I enjoy building practical software and learning how thoughtful technology can make everyday experiences more organised and accessible. DeenStrive gave me hands-on experience with Flutter and Firebase; I’m now exploring web development and interactive 3D.'],
    tracks: ['PSMZA / Malaysia', 'Semester 5 completed', 'Preparing for internship'],
    blocks: [
      { title: 'The connection to music', paragraphs: ['Music is part of how I think about rhythm, atmosphere and creative expression. The Vinyl Archive brings that interest into my portfolio: choose a record, settle into a story, and explore the work behind it.'] },
      { title: 'Learning by building', paragraphs: ['I like learning through projects, from mobile development with Flutter and Firebase to web development and interactive 3D. I’m interested in practical functionality, clear interfaces and visual craft.'] },
    ],
  },
  SKILLS: {
    subtitle: 'FAIQ—003 / The tracklist', title: 'Tools & techniques',
    paragraphs: ['A project-based snapshot of tools used in DeenStrive and this portfolio. No proficiency scores; experience varies by technology.'], tracks: [],
    blocks: [
      { title: 'Mobile development', label: 'SIDE A / DEENSTRIVE', items: ['Flutter & Dart — mobile UI and client workflows.', 'Provider — authentication state.', 'Firebase Authentication, Cloud Firestore, Storage and Cloud Messaging.', 'NFC, geolocation, image selection and permissions.', 'Cloud Functions — client-side callable integration; server rules are not part of this portfolio evidence.'] },
      { title: 'Web & interactive 3D', label: 'SIDE B / THIS PORTFOLIO', items: ['TypeScript, React and Next.js.', 'Three.js and React Three Fiber.', 'HTML, CSS, responsive interfaces and accessible interaction.'] },
      { title: 'Creative tools', label: 'SIDE C / EXPLORING', items: ['Blender and 3D asset workflows.', 'Interactive web development, animation and interaction design.'] },
    ],
  },
  JOURNEY: {
    subtitle: 'FAIQ—004 / The archive', title: 'Learning, one record at a time.',
    paragraphs: ['A few verified milestones in my education, projects and current learning.'], tracks: [],
    blocks: [
      { title: 'Semester 5 completed', label: '2026 / EDUCATION', paragraphs: ['Completed Semester 5 at Politeknik Sultan Mizan Zainal Abidin and began preparing for the next stage: internship.'] },
      { title: 'DeenStrive', label: 'COMPLETED / SOLO MOBILE PROJECT', paragraphs: ['Built a Flutter and Firebase mobile application for mosque attendance and student engagement.'] },
      { title: 'The Vinyl Archive', label: 'ONGOING / WEB DEVELOPMENT', paragraphs: ['Building a portfolio that brings together web development, interactive 3D, vinyl records and music.'] },
      { title: 'Internship preparation', label: 'CURRENT NEXT STEP', paragraphs: ['Preparing for internship opportunities while continuing to develop my software skills.'] },
    ],
  },
  CONTACT: {
    subtitle: 'FAIQ—005 / Keep in touch', title: 'Let’s connect.',
    paragraphs: ['Have an opportunity, a project, or an idea worth exploring?', "I’m preparing for the next stage of my development journey and am open to connecting with people who value thoughtful software, creative problem-solving and meaningful digital experiences."],
    tracks: ['Internship opportunities', 'Projects & collaboration'],
    blocks: [{ title: 'Find a way to connect', paragraphs: ['Reach me by email or GitHub, or download my CV below.'] }],
  },
};

export const portrait = { src: '/media/faiq.jpg', alt: 'FAIQ performing with a guitar on stage', width: 6720, height: 4480 } as const;
export const projectImages: { src: string; alt: string; caption: string }[] = [];
export const contactLinks: ContentLink[] = [
  { label: 'Email me', href: 'mailto:faiqfazli2004@gmail.com' },
  { label: 'GitHub', href: 'https://github.com/faiqfazli-2004' },
  { label: 'Download my CV (PDF)', href: '/media/CV_FAIQ.pdf', download: 'FAIQ-CV.pdf' },
];
export type AudioTrack = { title: string; src: string };
export const audioTracks: Record<Section, AudioTrack> = {
  WORK: { title: 'WORK', src: '/audio/WORK.mp3' },
  ABOUT: { title: 'ABOUT', src: '/audio/ABOUT.mp3' },
  SKILLS: { title: 'SKILLS', src: '/audio/SKILLS.mp3' },
  JOURNEY: { title: 'JOURNEY', src: '/audio/JOURNEY.mp3' },
  CONTACT: { title: 'CONTACT', src: '/audio/CONTACT.mp3' },
};
