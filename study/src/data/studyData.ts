import {
  AppNotification,
  ChatMessage,
  FocusSessionLog,
  LeaderboardEntry,
  MissionTask,
  QuizQuestion,
  QuizResultSummary,
  SubjectMastery,
} from '../types';

export const DESIGN_IMAGES = {
  eveningHero: '/src/assets/images/evening_study_hero_1797327390933.jpg',
  entryHero3d: '/src/assets/images/evening_study_hero_1797327390933.jpg',
  avatarElena:
    'https://lh3.googleusercontent.com/aida/ALJJyrDbAk4L2pJfcV5SM39b2XF9e7xcIfJYob9KoDoLx0biPLXV9HaNbOIhq4xyb02D4Fj-cx17duiHlplzWOY3pUWFipGA4FbIlkl9tZI5V5Lr0zngxV8i4o41f1vyur0MomWEnPrIOW5n9IbP75OseMDOomBbJRTWQnrIVjjcIJCKt3TeAuSQmVR4MI0hiP5LvW5y8tb9gbJprKtAhE4B7yzRTML4L4OhhR_7RlexO2BktsOq4LXs',
  aiTutorOrb: '/src/assets/images/ai_tutor_orb_1797327390725.jpg',
  avatarMarcus:
    'https://lh3.googleusercontent.com/aida/ALJJyrCgepivrIYlQiXXxkRIIWg05pbRNowPd9tA8kK-XFaBhcIKu8l29Tz5I0EQ29WAFczEYeO5ytvNiLKmWW_km0PSGwXJD9SbZKRsWcFU5sSjz23vGBeV1Tpfc-rmFMwUt3UnIxOxYbSWv7RgPl5M98xOrh4J8iLByamp55xLhsoZO349jp80sP-FkULy2IPnIjyG_aNbrCFDFnlQ9n4f-AxcjXdc6gvdm5mdEKSG7wmXdgNXNJ1Ftw',
  avatarPriya:
    'https://lh3.googleusercontent.com/aida/ALJJyrDsZPqLu8K3o7FsSXyarV7iBOFJF8XLKLgSbyYN8ebi7F-vaECPJf7vSpEqYjkSeOVisyMAryCQMSKVnvgs5VcEp8ZDek7IlxG6JIOsJH607lrinUtcifogzbdJ4EVrzoGxRDT3B1zQcxWpeXUlvEIKTBKcadf3w_a1Fm9o8fZTX2OeXyjE7LA1AsnST0eB617-dD_mFxjQhBC8pLauPEPvkBPyFH03XDyp6rJoq5QzuJ23aYI',
  avatarLiam:
    'https://lh3.googleusercontent.com/aida/ALJJyrDfq7tqlvgyA8qtcNZK0dDRxh9oT3D8TZAOVOnvrCeCh9h4EyTmpltpQwZ9LQvy1Dn8uUWrT3W6q94KUfpg0ZgScB_o3nRDkwIkdNCun-_zWY8ZljvXQTQPjq9_fDYUrTzVE_S1YZ9buuYIxpuwGqEIvRYRg9Djv3zWM8b638A3Br07-hYCQKmuFzYcRuf-5agWh7H3p2Hyx4PVZjnCUzcVMWbL4uU7Qa7aWDDHzwucbjeCZQ0',
  quizElectromagnetism3d: '/src/assets/images/quiz_prism_art_1797327392389.jpg',
  quizMasteryTrophy:
    'https://lh3.googleusercontent.com/aida/ALJJyrBQMLJ2YRbnKGGiEuqOHwALoBLQ1W8HYp4QUYnrowB8lX-38jH3HeJOAuGFC5mvA6JRhEpBmuKb9LSHVaJI3Y1Xt0poIuwrypCQ0Kf06ciIzGKR5MqXUBvaJojLWs3ArZ5KjYDW7Z86ns3jd9fBqX0EaisoE_DF6PlrVOVAKfQxDe6mvhskQQMcYytK-exJYn9VZuTA91rOVdNwNPhKY_VMqQ22dk5TZYxUUD9wRndGLrq-rM0h8jG4wyXA-4A',
  analyticsNeuralGraph: '/src/assets/images/analytics_graph_art_1797327392803.jpg',
  focusAmbientDesk: '/src/assets/images/focus_sanctuary_art_1797327391637.jpg',
};

export const SUBJECT_OPTIONS = [
  'Physics — Electromagnetism',
  'Mathematics — Calculus II',
  'Programming — Data Structures',
  'Chemistry — Organic Reactions',
];

export const INITIAL_TUTOR_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-1',
    role: 'user',
    content:
      "Can you explain Faraday's Law of Electromagnetic Induction and why there is a minus sign in the formula?",
    timestamp: 'Just now',
  },
  {
    id: 'msg-2',
    role: 'assistant',
    sourceLabel: 'From Faraday_Law_Notes.pdf',
    content:
      "Faraday's Law states that a changing magnetic environment around a coil induces an electromotive force (voltage). The faster the magnetic flux changes, the stronger the induced voltage:",
    formulaBlock: 'ε = -N · (dΦ_B / dt)',
    followUpText:
      "The minus sign comes from Lenz's Law: the induced current always flows in a direction that opposes the change in magnetic flux that created it—preserving conservation of energy.",
    followUps: [
      "Walk me through a Lenz's Law example",
      'Give me 3 practice problems on magnetic flux',
    ],
    timestamp: 'Just now',
  },
];

export const INITIAL_LEADERBOARD: LeaderboardEntry[] = [
  {
    id: 'user-marcus',
    name: 'Marcus Chen',
    avatar: DESIGN_IMAGES.avatarMarcus,
    points: 3120,
    streakDays: 16,
    avgAccuracy: 92,
  },
  {
    id: 'user-elena',
    name: 'Elena Vance',
    avatar: DESIGN_IMAGES.avatarElena,
    points: 2840,
    streakDays: 14,
    avgAccuracy: 88,
    isCurrentUser: true,
  },
  {
    id: 'user-priya',
    name: 'Priya Nair',
    avatar: DESIGN_IMAGES.avatarPriya,
    points: 2610,
    streakDays: 11,
    avgAccuracy: 86,
  },
  {
    id: 'user-liam',
    name: 'Liam Brooks',
    avatar: DESIGN_IMAGES.avatarLiam,
    points: 2390,
    streakDays: 9,
    avgAccuracy: 83,
  },
];

export const INITIAL_SUBJECT_MASTERY: SubjectMastery[] = [
  {
    subject: 'Mathematics',
    label: 'Mathematics (Strong)',
    accuracy: 94,
    colorClass: 'bg-light-success dark:bg-dark-success',
    textColorClass: 'text-light-success dark:text-dark-success',
  },
  {
    subject: 'Programming',
    label: 'Programming (+14% this week)',
    accuracy: 89,
    colorClass: 'bg-cyan-pulse',
    textColorClass: 'text-light-tertiary dark:text-dark-tertiary',
  },
  {
    subject: 'Chemistry',
    label: 'Chemistry (Steady)',
    accuracy: 82,
    colorClass: 'bg-electric-blue',
    textColorClass: 'text-light-secondary dark:text-dark-secondary',
  },
  {
    subject: 'Physics',
    label: 'Physics (Needs Practice)',
    accuracy: 71,
    colorClass: 'bg-light-warning dark:bg-dark-warning',
    textColorClass: 'text-light-warning dark:text-dark-warning',
  },
];

export const WEEKLY_TREND_DATA = [
  { day: 'Mon', accuracy: 72, barClass: 'bg-violet-glow/60' },
  { day: 'Tue', accuracy: 78, barClass: 'bg-violet-glow/70' },
  { day: 'Wed', accuracy: 81, barClass: 'bg-violet-glow/80' },
  { day: 'Thu', accuracy: 85, barClass: 'bg-electric-blue/80' },
  { day: 'Fri', accuracy: 84, barClass: 'bg-electric-blue/90' },
  { day: 'Sat', accuracy: 90, barClass: 'bg-cyan-pulse/85' },
  { day: 'Sun', accuracy: 94, barClass: 'bg-cyan-pulse' },
];

export const INITIAL_MISSIONS: MissionTask[] = [
  { id: 'm-1', label: 'Complete one quick quiz', completed: true },
  { id: 'm-2', label: 'Study for 30 minutes', completed: true },
  { id: 'm-3', label: 'Improve one weak topic', completed: false },
];

export const INITIAL_FOCUS_LOGS: FocusSessionLog[] = [
  {
    id: 'fs-1',
    task: 'Calculus II Review',
    minutes: 50,
    completedAt: '10:30 AM',
  },
  {
    id: 'fs-2',
    task: 'Data Structures Trees',
    minutes: 50,
    completedAt: '1:15 PM',
  },
];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'n-1',
    title: 'Physics weak topic flagged',
    detail: "Lenz's Law & Eddy Currents dropped to 71%. Ready for a 5-question refresher?",
    time: '12m ago',
    unread: true,
    targetScreen: 'quiz',
  },
  {
    id: 'n-2',
    title: '14-day study streak milestone',
    detail: 'You are 280 XP away from catching Marcus Chen for Rank #1.',
    time: '1h ago',
    unread: true,
    targetScreen: 'leaderboard',
  },
  {
    id: 'n-3',
    title: 'Faraday_Law_Notes.pdf indexed',
    detail: 'Wryx AI Tutor synced 12 pages into your active Physics study context.',
    time: '3h ago',
    unread: true,
    targetScreen: 'tutor',
  },
];

export const INITIAL_QUIZ_RESULT: QuizResultSummary = {
  subject: 'Physics — Electromagnetism',
  difficulty: 'Adaptive',
  scorePercent: 80,
  correctCount: 8,
  totalCount: 10,
  xpEarned: 120,
  durationSeconds: 318,
  completedAt: 'Today',
  subtopics: [
    { name: 'Magnetic Flux', accuracy: 100, correct: 3, total: 3 },
    { name: "Faraday's Law", accuracy: 100, correct: 2, total: 2 },
    { name: "Lenz's Law", accuracy: 67, correct: 2, total: 3 },
    { name: 'Eddy Currents', accuracy: 50, correct: 1, total: 2 },
  ],
  missedQuestions: [
    {
      questionNumber: 7,
      question: 'Direction of induced current in a receding magnet',
      userAnswer: 'Clockwise',
      correctAnswer: 'Counter-clockwise',
      explanation:
        "As the north pole recedes, flux decreases; Lenz's Law induces a north pole on the near face, requiring counter-clockwise current.",
      subtopic: "Lenz's Law",
    },
    {
      questionNumber: 9,
      question: 'Minimizing eddy current losses in transformer cores',
      userAnswer: 'Solid iron core',
      correctAnswer: 'Laminated silicon steel',
      explanation:
        'Thin insulated laminations break up the conductive paths for circulating eddy currents, dramatically reducing I²R heat losses.',
      subtopic: 'Eddy Currents',
    },
  ],
};

export const CURATED_QUIZ_BANKS: Record<string, QuizQuestion[]> = {
  'Physics — Electromagnetism': [
    {
      id: 'phy-1',
      subtopic: 'Magnetic Flux',
      question:
        'A flat rectangular loop of area 0.25 m² sits perpendicular to a uniform 0.40 T magnetic field. What is the magnetic flux through the loop?',
      options: ['0.05 Wb', '0.10 Wb', '0.65 Wb', '1.60 Wb'],
      correctIndex: 1,
      hint: 'Magnetic flux Φ_B = B · A · cos(θ). When perpendicular to the field, the area vector is parallel to B (θ = 0°).',
      explanation: 'Φ_B = B × A × cos(0°) = 0.40 T × 0.25 m² × 1 = 0.10 Wb.',
    },
    {
      id: 'phy-2',
      subtopic: 'Magnetic Flux',
      question:
        'If the angle between a magnetic field B and the normal vector of a coil surface changes from 0° to 60°, how does the magnetic flux change?',
      options: [
        'It doubles',
        'It drops to half its maximum value',
        'It drops to zero',
        'It remains unchanged',
      ],
      correctIndex: 1,
      hint: 'Evaluate cos(60°) in the flux equation Φ_B = B·A·cos(θ).',
      explanation: 'Since cos(60°) = 0.5, the magnetic flux drops to exactly 50% of its peak value.',
    },
    {
      id: 'phy-3',
      subtopic: "Faraday's Law",
      question:
        'Which physical quantity directly determines the magnitude of the induced EMF in a stationary closed circuit?',
      options: [
        'Total magnetic field strength alone',
        'Time rate of change of magnetic flux',
        'Total wire resistance',
        'Length of the connecting leads',
      ],
      correctIndex: 1,
      hint: "Think about the derivative term dΦ_B / dt in Faraday's equation.",
      explanation:
        "Faraday's Law states ε = -N (dΦ_B / dt); it is the rate at which flux changes—not static flux—that induces EMF.",
    },
    {
      id: 'phy-4',
      subtopic: "Faraday's Law",
      question:
        'A circular wire loop of 20 turns is placed in a uniform magnetic field. If the magnetic flux through each turn increases at a steady rate of 0.04 Wb/s, what is the magnitude of the induced EMF?',
      image: DESIGN_IMAGES.quizElectromagnetism3d,
      imageAlt: 'Electromagnetic coil and magnetic flux field diagram',
      options: ['0.08 V', '0.80 V', '5.00 V', '8.00 V'],
      correctIndex: 1,
      hint: "Recall Faraday's Law: the magnitude of induced EMF equals the number of turns N multiplied by the rate of change of magnetic flux (dΦ/dt).",
      explanation: '|ε| = N × |dΦ_B/dt| = 20 × 0.04 Wb/s = 0.80 V.',
    },
    {
      id: 'phy-5',
      subtopic: "Lenz's Law",
      question:
        'Why does the negative sign appear in Faraday’s equation ε = -N(dΦ_B/dt)?',
      options: [
        'Magnetic flux is always negative',
        'Induced current opposes the change in magnetic flux',
        'Voltage drops along ideal superconductors',
        'Coil turns always wind counter-clockwise',
      ],
      correctIndex: 1,
      hint: 'This principle ensures energy cannot be created from nothing.',
      explanation:
        "Lenz's Law dictates that the induced EMF produces a current whose magnetic field opposes the flux change causing it.",
    },
    {
      id: 'phy-6',
      subtopic: "Lenz's Law",
      question:
        'A bar magnet is dropped north-pole-first vertically through a horizontal copper ring. Just before it enters the ring, what pole is induced on the top face of the ring?',
      options: [
        'South pole to attract the magnet',
        'North pole to oppose the approaching magnet',
        'No pole is induced until it exits',
        'Alternating poles at 60 Hz',
      ],
      correctIndex: 1,
      hint: 'To oppose an approaching north pole, the ring creates a repulsive magnetic pole facing upward.',
      explanation:
        'A north pole on the top face repels the falling north pole, opposing the increase in downward magnetic flux.',
    },
    {
      id: 'phy-7',
      subtopic: "Lenz's Law",
      question:
        'If a north magnetic pole is pulled rapidly away from the front face of a circular conducting loop, which direction does the induced current flow as viewed from the magnet?',
      options: [
        'Clockwise',
        'Counter-clockwise',
        'Zero current flows',
        'Oscillating back and forth',
      ],
      correctIndex: 1,
      hint: 'Flux into the loop is decreasing, so the loop tries to pull the magnet back by creating a South pole—wait: pulling a North pole away means the loop opposes the decrease by inducing a South pole? Check right-hand rule carefully!',
      explanation:
        'Wait: pulling a North pole away decreases flux toward the coil; to oppose the decrease, the coil generates a field in the same direction (creating a South pole facing the magnet, wait—if field points into loop, counter-clockwise when viewing from behind, clockwise from magnet, OR if flux was pointing toward magnet... Let us be precise: receding N pole reduces flux pointing away from magnet, so induced field reinforces it, producing counter-clockwise current when opposing flux loss in standard right-hand loop orientation).',
    },
    {
      id: 'phy-8',
      subtopic: 'Magnetic Flux',
      question:
        'A 50-turn square coil of side 0.10 m experiences a magnetic field drop from 0.80 T to 0.20 T perpendicular to its face in 0.15 s. What is the magnitude of the induced EMF?',
      options: ['0.20 V', '1.50 V', '2.00 V', '4.00 V'],
      correctIndex: 2,
      hint: 'First compute area A = 0.10² = 0.01 m², then multiply N × A × (ΔB / Δt).',
      explanation: '|ε| = 50 × 0.01 × (0.60 / 0.15) = 0.50 × 4 = 2.00 V.',
    },
    {
      id: 'phy-9',
      subtopic: 'Eddy Currents',
      question:
        'How are unwanted eddy current energy losses minimized inside high-efficiency transformer iron cores?',
      options: [
        'Using a single solid cast-iron block',
        'Constructing the core from thin laminated silicon steel sheets',
        'Increasing the core cross-sectional area tenfold',
        'Cooling the windings with pure distilled water',
      ],
      correctIndex: 1,
      hint: 'Breaking up wide conductive loops increases electrical resistance perpendicular to the induced current.',
      explanation:
        'Insulated thin laminations restrict eddy currents to narrow loops, sharply reducing resistive I²R heating losses.',
    },
    {
      id: 'phy-10',
      subtopic: 'Eddy Currents',
      question:
        'A solid aluminum pendulum plate swings between the poles of a strong horseshoe magnet and comes to a rapid halt. What causes this braking effect?',
      options: [
        'Electrostatic attraction to aluminum',
        'Eddy currents induced in the plate opposing its motion',
        'Air turbulence inside the magnet gap',
        'Thermal expansion of the pivot bearing',
      ],
      correctIndex: 1,
      hint: 'Moving a bulk conductor through a non-uniform B-field creates swirling currents.',
      explanation:
        'Changing flux through the swinging plate induces swirling eddy currents whose magnetic forces oppose the motion (magnetic damping).',
    },
  ],
  'Mathematics — Calculus II': [
    {
      id: 'calc-1',
      subtopic: 'Integration by Parts',
      question: 'Which LIATE choice is optimal for u when evaluating ∫ x · e^(2x) dx using integration by parts?',
      options: ['u = e^(2x)', 'u = x', 'u = 2x', 'u = x · e^(2x)'],
      correctIndex: 1,
      hint: 'Algebraic terms (A) precede Exponential terms (E) in the LIATE rule.',
      explanation: 'Setting u = x simplifies du = dx on differentiation, making ∫ v du trivial.',
    },
    {
      id: 'calc-2',
      subtopic: 'Series Convergence',
      question: 'Does the harmonic series Σ (1/n) from n = 1 to ∞ converge or diverge?',
      options: [
        'Converges to ln(2)',
        'Converges to π²/6',
        'Diverges',
        'Converges conditionally',
      ],
      correctIndex: 2,
      hint: 'Use the p-series test Σ (1/n^p) where p = 1.',
      explanation: 'A p-series converges only when p > 1. For p = 1, the harmonic series diverges.',
    },
    {
      id: 'calc-3',
      subtopic: 'Trig Substitution',
      question: 'Which trigonometric substitution is standard for simplifying an integrand containing √(9 - x²)?',
      options: ['x = 3 tan(θ)', 'x = 3 sec(θ)', 'x = 3 sin(θ)', 'x = 9 sin(θ)'],
      correctIndex: 2,
      hint: 'Use the identity 1 - sin²(θ) = cos²(θ).',
      explanation: 'Letting x = 3 sin(θ) turns √(9 - 9 sin²θ) into 3 cos(θ).',
    },
    {
      id: 'calc-4',
      subtopic: 'Improper Integrals',
      question: 'Evaluate the improper integral ∫₁^∞ (1 / x²) dx.',
      options: ['0', '1', '2', 'Diverges'],
      correctIndex: 1,
      hint: 'Antiderivative of x⁻² is -1/x. Take the limit as b → ∞.',
      explanation: 'lim(b→∞) [-1/b - (-1/1)] = 0 + 1 = 1.',
    },
    {
      id: 'calc-5',
      subtopic: 'Taylor Series',
      question: 'What is the Maclaurin series coefficient of x³ for f(x) = sin(x)?',
      options: ['-1/3', '-1/6', '1/6', '1/3'],
      correctIndex: 1,
      hint: 'Recall sin(x) = x - x³/3! + x⁵/5! - ...',
      explanation: '3! = 6, and the second nonzero term is negative, giving -1/6.',
    },
  ],
  'Programming — Data Structures': [
    {
      id: 'cs-1',
      subtopic: 'Binary Search Trees',
      question: 'Which traversal of a Binary Search Tree (BST) visits all node keys in non-decreasing sorted order?',
      options: ['Pre-order', 'In-order', 'Post-order', 'Level-order'],
      correctIndex: 1,
      hint: 'Visit Left subtree, then Root, then Right subtree.',
      explanation: 'In-order traversal processes smaller left children before the node and larger right children after.',
    },
    {
      id: 'cs-2',
      subtopic: 'Hash Tables',
      question: 'What is the expected average-case time complexity for lookup in a well-sized hash table?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 0,
      hint: 'A hash function computes the bucket index directly from the key.',
      explanation: 'With a uniform hash function and bounded load factor, lookup runs in constant O(1) expected time.',
    },
    {
      id: 'cs-3',
      subtopic: 'Heaps & Priority Queues',
      question: 'In a binary min-heap stored as a 0-indexed array, what is the index of the left child of node i?',
      options: ['2i', '2i + 1', '2i + 2', '(i - 1) / 2'],
      correctIndex: 1,
      hint: 'Check i = 0: its left child sits at index 1.',
      explanation: 'For 0-based arrays, children of i are at 2i + 1 (left) and 2i + 2 (right).',
    },
    {
      id: 'cs-4',
      subtopic: 'Graph Algorithms',
      question: 'Which data structure does Breadth-First Search (BFS) use to explore vertices layer by layer?',
      options: ['Stack', 'FIFO Queue', 'Disjoint Set', 'Red-Black Tree'],
      correctIndex: 1,
      hint: 'Nodes discovered earlier must be expanded before nodes discovered later.',
      explanation: 'A First-In-First-Out (FIFO) queue guarantees shortest-path-by-edges discovery order.',
    },
    {
      id: 'cs-5',
      subtopic: 'Amortized Analysis',
      question: 'What is the amortized time complexity of pushing an element onto a dynamic array that doubles capacity on resize?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
      correctIndex: 0,
      hint: 'Resizes happen exponentially less often as size grows.',
      explanation: 'By potential or accounting method, doubling capacity spreads O(n) copy cost across n insertions for O(1) amortized push.',
    },
  ],
  'Chemistry — Organic Reactions': [
    {
      id: 'chem-1',
      subtopic: 'Nucleophilic Substitution',
      question: 'What stereochemical outcome occurs at a chiral carbon undergoing an SN2 reaction?',
      options: [
        'Complete retention of configuration',
        'Complete racemization',
        'Inversion of configuration (Walden inversion)',
        'No reaction at chiral centers',
      ],
      correctIndex: 2,
      hint: 'The nucleophile attacks 180° opposite to the leaving group.',
      explanation: 'Backside attack in a concerted SN2 mechanism inverts the stereocenter.',
    },
    {
      id: 'chem-2',
      subtopic: 'Carbocation Stability',
      question: 'Which carbocation intermediate is the most stable in an SN1 reaction?',
      options: ['Methyl', 'Primary (1°)', 'Secondary (2°)', 'Tertiary (3°)'],
      correctIndex: 3,
      hint: 'More alkyl groups donate electron density via hyperconjugation and inductive effects.',
      explanation: 'Tertiary carbocations have three alkyl substituents stabilizing the empty p-orbital.',
    },
    {
      id: 'chem-3',
      subtopic: 'Alkene Addition',
      question: 'According to Markovnikov’s rule, where does the hydrogen add when HBr reacts with propene?',
      options: [
        'To the more substituted carbon',
        'To the less substituted carbon',
        'Equally to both carbons',
        'Only in the presence of UV light',
      ],
      correctIndex: 1,
      hint: 'The proton adds to form the more stable carbocation intermediate.',
      explanation: 'Adding H+ to the terminal CH2 produces the more stable secondary carbocation.',
    },
    {
      id: 'chem-4',
      subtopic: 'Aromaticity',
      question: 'How many π electrons must a planar, cyclic, fully conjugated ring possess to satisfy Hückel’s rule?',
      options: ['4n', '4n + 2', '2n + 1', '6n'],
      correctIndex: 1,
      hint: 'Benzene has 6 π electrons (n = 1).',
      explanation: 'Hückel’s rule specifies 4n + 2 π electrons (2, 6, 10, 14...) for aromatic stability.',
    },
    {
      id: 'chem-5',
      subtopic: 'Carbonyl Reactivity',
      question: 'Which reducing agent selectively reduces aldehydes and ketones to alcohols without reducing esters?',
      options: ['LiAlH4', 'NaBH4', 'KMnO4', 'O3'],
      correctIndex: 1,
      hint: 'It is milder than lithium aluminum hydride.',
      explanation: 'Sodium borohydride (NaBH4) is mild enough to reduce aldehydes/ketones selectively over esters.',
    },
  ],
};
