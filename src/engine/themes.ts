import type { ThemeId } from '../types/lesson'

export interface AcademicTheme {
  id: ThemeId
  name: string
  tagline: string
  isDark: boolean
  bg: string
  surface: string
  surfaceAlt: string
  surfaceMuted: string
  primary: string
  primarySoft: string
  primaryText: string
  accent: string
  accentSoft: string
  warning: string
  warningSoft: string
  warningText: string
  text: string
  textSecondary: string
  textMuted: string
  border: string
  borderStrong: string
  connector: string
  maskBg: string
  maskBorder: string
  maskText: string
  swatches: [string, string, string, string]
}

export const ACADEMIC_THEMES: Record<ThemeId, AcademicTheme> = {
  swiss_editorial: {
    id: 'swiss_editorial',
    name: '新瑞士编排',
    tagline: '暖纸白 + 陶土红 · 优雅克制',
    isDark: false,
    bg: '#FAF8F4',
    surface: '#FFFFFF',
    surfaceAlt: '#F3EFE7',
    surfaceMuted: '#EFEAE0',
    primary: '#1C1917',
    primarySoft: '#ECE7DF',
    primaryText: '#FFFFFF',
    accent: '#C44D34',
    accentSoft: '#FBECE8',
    warning: '#B45309',
    warningSoft: '#FEF3E2',
    warningText: '#92400E',
    text: '#1C1917',
    textSecondary: '#44403C',
    textMuted: '#78716C',
    border: '#DFD9CE',
    borderStrong: '#B9B0A2',
    connector: '#78716C',
    maskBg: '#F2ECE4',
    maskBorder: '#C44D34',
    maskText: '#A63A24',
    swatches: ['#FAF8F4', '#1C1917', '#C44D34', '#E5DFD5'],
  },
  oxford_academic: {
    id: 'oxford_academic',
    name: '牛津学术蓝',
    tagline: '纯白 + 深海蓝 · 大学讲义首选',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#F8FAFC',
    surfaceAlt: '#EFF4FA',
    surfaceMuted: '#E6EEF8',
    primary: '#1B365D',
    primarySoft: '#E7EEF7',
    primaryText: '#FFFFFF',
    accent: '#2563EB',
    accentSoft: '#EBF2FE',
    warning: '#B45309',
    warningSoft: '#FEF6E7',
    warningText: '#92400E',
    text: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    border: '#CBD5E1',
    borderStrong: '#94A3B8',
    connector: '#475569',
    maskBg: '#EDF3FA',
    maskBorder: '#1B365D',
    maskText: '#1B365D',
    swatches: ['#FFFFFF', '#1B365D', '#2563EB', '#B45309'],
  },
  obsidian_board: {
    id: 'obsidian_board',
    name: '暗夜黑板大屏',
    tagline: '深石板 + 柔白粉笔 · 教室关灯护眼',
    isDark: true,
    bg: '#111820',
    surface: '#1A232E',
    surfaceAlt: '#212D3B',
    surfaceMuted: '#263445',
    primary: '#38BDF8',
    primarySoft: '#163247',
    primaryText: '#0B1219',
    accent: '#F59E0B',
    accentSoft: '#3A2B14',
    warning: '#FB7185',
    warningSoft: '#3B1D26',
    warningText: '#FDA4AF',
    text: '#F1F5F9',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    border: '#304054',
    borderStrong: '#4A607A',
    connector: '#64748B',
    maskBg: '#1F2C3B',
    maskBorder: '#38BDF8',
    maskText: '#7DD3FC',
    swatches: ['#111820', '#1A232E', '#38BDF8', '#F59E0B'],
  },
  sage_science: {
    id: 'sage_science',
    name: '松石理科研学',
    tagline: '淡青灰 + 松石绿 · 理化生/社科',
    isDark: false,
    bg: '#F4F7F5',
    surface: '#FFFFFF',
    surfaceAlt: '#EBF2EE',
    surfaceMuted: '#E1ECE6',
    primary: '#1D5B4C',
    primarySoft: '#E3F0EC',
    primaryText: '#FFFFFF',
    accent: '#C25E36',
    accentSoft: '#FAECE6',
    warning: '#B45309',
    warningSoft: '#FEF3E2',
    warningText: '#92400E',
    text: '#172622',
    textSecondary: '#384D47',
    textMuted: '#637872',
    border: '#CFE0D8',
    borderStrong: '#9AB8AC',
    connector: '#527368',
    maskBg: '#E8F2ED',
    maskBorder: '#1D5B4C',
    maskText: '#1D5B4C',
    swatches: ['#F4F7F5', '#1D5B4C', '#C25E36', '#CFE0D8'],
  },
  mono_print: {
    id: 'mono_print',
    name: '极简黑白讲义',
    tagline: '高对比线框 · 打印学案零失真',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceAlt: '#F4F4F5',
    surfaceMuted: '#EAEAEA',
    primary: '#111111',
    primarySoft: '#EFEFEF',
    primaryText: '#FFFFFF',
    accent: '#262626',
    accentSoft: '#F2F2F2',
    warning: '#404040',
    warningSoft: '#EDEDED',
    warningText: '#171717',
    text: '#111111',
    textSecondary: '#3F3F46',
    textMuted: '#71717A',
    border: '#A1A1AA',
    borderStrong: '#27272A',
    connector: '#27272A',
    maskBg: '#F4F4F5',
    maskBorder: '#111111',
    maskText: '#18181B',
    swatches: ['#FFFFFF', '#111111', '#52525B', '#E4E4E7'],
  },
}

export const THEME_LIST: AcademicTheme[] = Object.values(ACADEMIC_THEMES)
