import type { InteractiveHotspot, LandmarkDef, MiniGameSpec } from '../types';

/**
 * Shared spatial layout of Magnus's coastal dune world (in meters).
 * - North Sea shoreline is along -Z (z < -30 is ocean, beach transitions around z = -18..-32).
 * - Spawn / Overlook sits at (0, 26) facing north (-Z) through the giant Red Wool Arch toward the sea.
 * - From the Thread Junction at (0, 5), the giant red wool thread splits into three destinations:
 *   1. Workshop (West Dune Ridge): (-28, -4)
 *   2. Projects / Arcade Monolith (East Dune Basin): (30, -2)
 *   3. The Loom (Central-North Dramatic Amphitheatre near the coast): (2, -14)
 */
export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'overlook',
    label: 'The Thread',
    subtitle: 'Dune Crest Overlook',
    position: [0, 0, 24],
    spawnOffset: [0, 3],
    cameraOffset: [0, 4.4, 8.8]
  },
  {
    id: 'workshop',
    label: 'Workshop',
    subtitle: 'Who I Am · Objects & Story',
    position: [-28, 0, -4],
    spawnOffset: [7.5, 6.5],
    cameraOffset: [8.5, 4.6, 9.5]
  },
  {
    id: 'projects',
    label: 'What I Build',
    subtitle: 'AI Games & Finance Systems',
    position: [30, 0, -2],
    spawnOffset: [-5.6, 5.2],
    cameraOffset: [-7.5, 5.2, 9.2]
  },
  {
    id: 'loom',
    label: 'The Loom',
    subtitle: 'Test Your Boring Process',
    position: [2, 0, -14],
    spawnOffset: [0, 10.5],
    cameraOffset: [0, 6.4, 13.5]
  }
];

export const MAGNUS_PROFILE = {
  name: 'Magnus Rasmussen',
  fullName: 'Magnus Birkkjær Rasmussen',
  role: 'AI Integration & Finance Systems',
  location: 'Aarhus, Denmark · Roots in Aulum & Silicon Valley',
  email: 'Magnusrasmussen2002@gmail.com',
  linkedin: 'https://www.linkedin.com/in/magnus-b-rasmussen/',
  learnUrl: 'https://learn.magnusrasmussen.dk',
  tagline:
    'I bridge messy enterprise data, finance reality, and modern AI agents — turning tedious operational bottlenecks into fast, reliable solutions.',
  noteTitle: 'A note from Magnus',
  noteBody: [
    "I build things I don't know how to build yet.",
    "That's how I learn.",
    'I grew up between West Jutland and Silicon Valley, studied Business Economics & Computer Science, and spent my days inside real SAP ledgers, logistics budgets, and finance operations.',
    'Along the way, I started building AI learning games at learn.magnusrasmussen.dk — and realised the same curiosity and speed could eliminate hours of dull manual work for real companies.',
    'This dune world is one of my experiments. Your worst bottleneck could be the next one.'
  ],
  noteSignoff: '— Magnus (usually either debugging, baking sourdough, or chasing sub-10h Ironman splits)',
  stats: [
    { value: '30+', label: 'SAP Logistics Cost Centers Modeled' },
    { value: '9:56:06', label: 'Ironman Copenhagen (2× Sub-10h)' },
    { value: '2:56', label: 'Marathon PB (Malaga)' },
    { value: '3', label: 'AI Learning Apps Built' }
  ],
  experience: [
    {
      period: 'Present',
      role: 'Finance & AI Enablement',
      company: 'MASCOT International',
      summary:
        'Operating inside corporate finance while shipping practical Microsoft Copilot workflows and building an Xflow bookkeeping automation expert on top of real invoice/posting friction.'
    },
    {
      period: '2025 – 2026',
      role: 'Student Business Analyst',
      company: 'DOVISTA (VELFAC / VELUX Group), Horsens',
      summary:
        'Owned SAP sales & invoice data extraction, built automated Power Query pipelines, modeled budgets across 30+ logistics cost centers, co-designed a Norway delivery pricing model, and shipped leadership KPI dashboards in SAP Web Analytics.'
    },
    {
      period: '2023 – 2024',
      role: 'Certified Ski Instructor',
      company: 'Altitude Ski School, Gstaad, Switzerland',
      summary:
        'Taught skiers of all ages and levels in Danish and English — translating complex technique into immediate action under fast-moving conditions.'
    },
    {
      period: '2022 – 2023',
      role: 'Lead Waiter & Event Coordinator',
      company: 'Søgaarden Sunds',
      summary:
        'Coordinated large banquets as the bridge between kitchen, floor staff, and guests. Calm operational control when everything hits at once.'
    }
  ],
  education: {
    degree: 'BSc in Business Administration (HA) with Computer Science Minor',
    school: 'Aarhus University (2023 – 2026)',
    thesis: 'Bachelor Thesis: Machine Learning Sales Forecasting for DOVISTA.'
  },
  aiStack: [
    'Codex',
    'Claude Code',
    'Gemini Antigravity',
    'Microsoft Copilot',
    'Xflow Automation',
    'SAP & Web Analytics',
    'Power Query & Power BI',
    'Python & Machine Learning',
    'TypeScript & Three.js'
  ]
};

export interface ProjectCase {
  id: string;
  title: string;
  kicker: string;
  status: string;
  color: string;
  summary: string;
  details: string[];
  tags: string[];
  url?: string;
  urlLabel?: string;
  actionId?: InteractiveHotspot['actionId'];
  actionLabel?: string;
  miniGame?: MiniGameSpec;
}

export const PROJECT_CASES: ProjectCase[] = [
  {
    id: 'project-xflow',
    title: 'Xflow Bookkeeping Expert',
    kicker: 'Enterprise Finance Automation · Active Build',
    status: 'Active Build',
    color: '#d83a2e',
    summary:
      'A specialized AI bookkeeping agent engineered to automate supplier invoice coding, VAT validation, and approval routing inside Xflow — separating probabilistic parsing from deterministic accounting rules.',
    details: [
      'Born directly from real enterprise finance bottlenecks — not a generic wrapper demo.',
      'Combines LLM invoice extraction with deterministic GL chart-of-accounts mapping, Danish/EU VAT validation, and explicit confidence gates.',
      'Routes high-confidence postings straight through while surfacing anomalies (IBAN changes, missing POs, VAT edge cases) for 1-click finance review.'
    ],
    tags: ['Xflow', 'Deterministic Rules + LLM', 'GL & VAT Coding', 'Human-in-the-Loop'],
    actionId: 'run-xflow-loom',
    actionLabel: 'Simulate Xflow Live in The Loom →'
  },
  {
    id: 'project-min-praksis',
    title: 'Min Praksis',
    kicker: 'learn.magnusrasmussen.dk · Immunology & Microbiology',
    status: 'Launching Live Soon',
    color: '#e09a4b',
    summary:
      'An interactive immunology & microbiology learning game built on learn.magnusrasmussen.dk — turning pathogen identification, immune pathways, and clinical cases into hands-on practice.',
    details: [
      'Built for medical & health-science learning: deterministic pathogen and immune-response state machines paired with structured AI case guidance so clinical facts never hallucinate.',
      'Drills real diagnostic reasoning across bacteria, viruses, innate & adaptive immunity, and lab findings with instant feedback.',
      'Built end-to-end with multi-agent coding workflows (Codex, Claude Code, Antigravity).'
    ],
    tags: ['Immunology & Microbiology', 'State Machine + LLM', 'learn.magnusrasmussen.dk'],
    url: 'https://learn.magnusrasmussen.dk',
    urlLabel: 'Visit learn.magnusrasmussen.dk',
    miniGame: {
      prompt:
        'A student orders lab cultures in an immunology & microbiology case. How should the game enforce medically accurate pathogen and immune progression?',
      options: [
        {
          label: 'Deterministic pathogen & immune state machine + schema-constrained AI dialogue',
          isOptimal: true,
          feedback:
            'Spot on. Deterministic code owns the microbiology facts, Gram stains, and immune cascades while the AI personalises case explanations — zero hallucinated lab results.'
        },
        {
          label: 'Free-form chat prompt with the full textbook pasted into context',
          isOptimal: false,
          feedback:
            'Risky for medical learning. Free-form prompts drift across turns, invent contradictory lab markers, and blur innate vs. adaptive immune mechanisms.'
        }
      ]
    }
  },
  {
    id: 'project-medicinfirmaet',
    title: 'Medicinfirmaet',
    kicker: 'learn.magnusrasmussen.dk · Pharmacology Learning Game',
    status: 'Launching Live Soon',
    color: '#4f9c92',
    summary:
      'An applied pharmacology learning game built on learn.magnusrasmussen.dk — teaching drug mechanisms, pharmacokinetics, side-effect profiles, and prescribing decisions through interactive scenarios.',
    details: [
      'Architecture focus: deterministic pharmacological model (receptor targets, half-life, interactions) paired with dynamic AI scenario feedback.',
      'Demonstrates the exact separation of concerns needed in high-stakes AI: verified rules own dosing and mechanisms, AI owns the adaptive teaching.',
      'Part of my three-app applied AI learning lab launching soon on learn.magnusrasmussen.dk.'
    ],
    tags: ['Pharmacology', 'Verified Rules + AI', 'learn.magnusrasmussen.dk'],
    url: 'https://learn.magnusrasmussen.dk',
    urlLabel: 'Visit learn.magnusrasmussen.dk',
    miniGame: {
      prompt:
        'A learner pairs a narrow-therapeutic-index drug with a CYP450 inhibitor. Who computes the pharmacokinetic interaction and toxicity risk?',
      options: [
        {
          label: 'Let the LLM estimate plasma concentration and dosing adjustments directly',
          isOptimal: false,
          feedback:
            'Classic high-stakes AI trap. LLMs produce plausible-sounding numbers while quietly miscalculating clearance and interactions — never let probabilistic tokens own pharmacological math.'
        },
        {
          label: 'Deterministic pharmacology engine owns interactions & dosing; AI narrates clinical reasoning',
          isOptimal: true,
          feedback:
            'Exactly right — the same discipline I enforce in corporate finance. Deterministic code guarantees exact PK/PD rules, while AI turns every decision into a crisp learning moment.'
        }
      ]
    }
  },
  {
    id: 'project-astas-orangeri',
    title: 'Astas Orangeri',
    kicker: 'learn.magnusrasmussen.dk · Medical Physiology Game',
    status: 'Launching Live Soon',
    color: '#7da865',
    summary:
      'A tactile medical physiology learning game built on learn.magnusrasmussen.dk — translating homeostasis, organ-system feedback loops, and physiological regulation into a calm, memorable experience.',
    details: [
      'Architecture focus: real-time client-side homeostasis simulation loops paired with lightweight, cached AI coaching at near-zero token cost.',
      'Proves demanding medical subjects — cardiovascular, renal, and endocrine physiology — can feel visual, intuitive, and engaging to master.',
      'One of three flagship learning games launching soon on learn.magnusrasmussen.dk.'
    ],
    tags: ['Medical Physiology', 'Homeostasis Sim + AI', 'learn.magnusrasmussen.dk'],
    url: 'https://learn.magnusrasmussen.dk',
    urlLabel: 'Visit learn.magnusrasmussen.dk',
    miniGame: {
      prompt:
        'Every player adjustment shifts physiological feedback loops (pressure, osmolarity, pH). How do you keep the simulation responsive, accurate, and affordable?',
      options: [
        {
          label: 'Client-side homeostasis simulation loop + cached micro-AI explanations (<$1/mo)',
          isOptimal: true,
          feedback:
            'Nailed it. Local state loops deliver instant 60fps feedback on physiological regulation while tiny cached AI calls explain the underlying mechanisms for pennies.'
        },
        {
          label: 'Stream a heavy frontier model call on every single adjustment',
          isOptimal: false,
          feedback:
            'Latency and token burn break the learning flow. Deterministic equations simulate physiological feedback in 0.1ms without a 2-second spinner or runaway API bill.'
        }
      ]
    }
  }
];

export const PROCESS_PRESETS = [
  {
    label: 'Xflow invoice bookkeeping',
    prompt:
      'Every week our finance team spends hours manually coding supplier invoices in Xflow, checking VAT rules, assigning cost centers, and chasing approvals over email.'
  },
  {
    label: '30 SAP logistics cost centers',
    prompt:
      'Every month I pull raw invoice exports from SAP into Excel, reconcile 30 logistics cost centers with Power Query, hunt down budget variances, and build a leadership summary.'
  },
  {
    label: 'DOVISTA ML sales forecasting',
    prompt:
      'We forecast regional window and door demand across Nordic markets in Excel using lagging spreadsheets instead of automated SAP time-series ML pipelines with anomaly alerts.'
  },
  {
    label: 'Mascot Copilot finance close',
    prompt:
      'At month-end close, finance analysts spend two days pulling ERP trial balances, investigating cost-center variances, and drafting executive commentary manually.'
  },
  {
    label: 'Customer inquiry triage',
    prompt:
      'I spend my entire Monday reading incoming customer emails, looking up order numbers in ERP, deciding who owns each ticket, and writing repetitive replies.'
  },
  {
    label: 'Supplier quote comparison',
    prompt:
      'We receive 3 to 5 messy PDF contractor and supplier quotes with hidden exclusions and different line structures, and have to manually normalize them in spreadsheets.'
  }
];
