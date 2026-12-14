import type { ChatMessage } from '../types';
import { IMAGES } from './mockData';

/**
 * Bump this when you want existing browsers to receive a new starter thread.
 * The version is stored with the workspace, so the thread is added only once.
 */
export const STUDY_STARTER_SEED_VERSION = 1;

const ALEX_QUESTION = 'Hey everyone! Anyone preparing for Data Structures this week?';

/**
 * Starter conversation for the Study zone. These messages go into the normal
 * message list, so the existing chat component renders them like any other
 * message. The seed code only appends, and only when the ids are missing.
 */
export const STUDY_STARTER_MESSAGES: ChatMessage[] = [
  {
    id: 'study-starter-alex-1',
    zoneId: 'study',
    channelId: 'general',
    authorName: 'Alex Chen',
    authorInitials: 'AC',
    authorRingClass: 'ring-dark-primary/50',
    timestamp: '9:02 AM',
    text: ALEX_QUESTION,
    reactions: [
      {
        id: 'study-starter-alex-1-school',
        icon: 'school',
        iconColorClass: 'text-dark-secondary',
        count: 5,
        reacted: false,
      },
      {
        id: 'study-starter-alex-1-book',
        icon: 'menu_book',
        iconColorClass: 'text-online',
        count: 3,
        reacted: false,
      },
    ],
  },
  {
    id: 'study-starter-sarah-1',
    zoneId: 'study',
    channelId: 'general',
    authorName: 'Sarah Miller',
    authorInitials: 'SM',
    authorRingClass: 'ring-dark-secondary/50',
    timestamp: '9:04 AM',
    text: "Yes! I'm currently revising linked lists and binary trees. The recursion problems are finally clicking.",
    reactions: [
      {
        id: 'study-starter-sarah-1-heart',
        icon: 'favorite',
        iconColorClass: 'text-dark-primary',
        count: 4,
        reacted: false,
      },
    ],
    replyTo: {
      messageId: 'study-starter-alex-1',
      authorName: 'Alex Chen',
      text: ALEX_QUESTION,
    },
  },
  {
    id: 'study-starter-aarav-1',
    zoneId: 'study',
    channelId: 'general',
    authorName: 'Aarav',
    authorAvatar: IMAGES.avatarAarav,
    authorRingClass: 'ring-dark-tertiary/50',
    timestamp: '9:08 AM',
    text: "Anyone have good resources for understanding dynamic programming? I'm struggling with the concepts.",
    reactions: [
      {
        id: 'study-starter-aarav-1-rocket',
        icon: 'rocket_launch',
        iconColorClass: 'text-dark-secondary',
        count: 3,
        reacted: false,
      },
    ],
  },
  {
    id: 'study-starter-meera-1',
    zoneId: 'study',
    channelId: 'general',
    authorName: 'Meera Nair',
    authorAvatar: IMAGES.avatarMeera,
    authorRingClass: 'ring-dark-primary/50',
    timestamp: '9:12 AM',
    text: "I recommend starting with memoization and then moving to tabulation. I'll share my notes here!",
    reactions: [
      {
        id: 'study-starter-meera-1-books',
        icon: 'auto_stories',
        iconColorClass: 'text-dark-tertiary',
        count: 6,
        reacted: false,
      },
    ],
  },
  {
    id: 'study-starter-alex-2',
    zoneId: 'study',
    channelId: 'general',
    authorName: 'Alex Chen',
    authorInitials: 'AC',
    authorRingClass: 'ring-dark-primary/50',
    timestamp: '9:15 AM',
    text: 'That would be really helpful! We should organize a group study session this weekend.',
    reactions: [
      {
        id: 'study-starter-alex-2-thumb',
        icon: 'thumb_up',
        iconColorClass: 'text-online',
        count: 3,
        reacted: false,
      },
    ],
  },
];
