export interface BrickTheme {
  id: string;
  stripBg: string;
  studBg: string;
  badgeBg: string;
  badgeText: string;
  borderHover: string;
  headerGradient: string;
  progressBar: string;
}

const PALETTE: BrickTheme[] = [
  {
    id: 'blue',
    stripBg: 'bg-[#006cb7]',
    studBg: 'bg-[#38a3f1]',
    badgeBg: 'bg-[#e0f0fb]',
    badgeText: 'text-[#00528c]',
    borderHover: 'hover:border-[#006cb7]',
    headerGradient: 'from-[#00589b] via-[#006cb7] to-[#0ea5e9]',
    progressBar: 'from-[#006cb7] to-[#0ea5e9]',
  },
  {
    id: 'amber',
    stripBg: 'bg-[#d97706]',
    studBg: 'bg-[#fbbf24]',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-900',
    borderHover: 'hover:border-[#d97706]',
    headerGradient: 'from-[#b45309] via-[#d97706] to-[#f59e0b]',
    progressBar: 'from-[#d97706] to-[#fbbf24]',
  },
  {
    id: 'emerald',
    stripBg: 'bg-[#16a34a]',
    studBg: 'bg-[#4ade80]',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-900',
    borderHover: 'hover:border-[#16a34a]',
    headerGradient: 'from-[#15803d] via-[#16a34a] to-[#22c55e]',
    progressBar: 'from-[#16a34a] to-[#4ade80]',
  },
  {
    id: 'violet',
    stripBg: 'bg-[#7c3aed]',
    studBg: 'bg-[#a78bfa]',
    badgeBg: 'bg-violet-100',
    badgeText: 'text-violet-900',
    borderHover: 'hover:border-[#7c3aed]',
    headerGradient: 'from-[#5b21b6] via-[#7c3aed] to-[#8b5cf6]',
    progressBar: 'from-[#7c3aed] to-[#a78bfa]',
  },
  {
    id: 'rose',
    stripBg: 'bg-[#e11d48]',
    studBg: 'bg-[#fb7185]',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-900',
    borderHover: 'hover:border-[#e11d48]',
    headerGradient: 'from-[#be123c] via-[#e11d48] to-[#f43f5e]',
    progressBar: 'from-[#e11d48] to-[#fb7185]',
  },
  {
    id: 'teal',
    stripBg: 'bg-[#0d9488]',
    studBg: 'bg-[#2dd4bf]',
    badgeBg: 'bg-teal-100',
    badgeText: 'text-teal-900',
    borderHover: 'hover:border-[#0d9488]',
    headerGradient: 'from-[#0f766e] via-[#0d9488] to-[#14b8a6]',
    progressBar: 'from-[#0d9488] to-[#2dd4bf]',
  },
];

export function getCourseTheme(courseId: string, indexHint = 0): BrickTheme {
  let hash = indexHint;
  for (let i = 0; i < courseId.length; i += 1) {
    hash = (hash * 31 + courseId.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}
