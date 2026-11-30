import { z } from 'zod';

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Debe ser un color hexadecimal válido (#RRGGBB)');

export const themeModeSchema = z.enum(['LIGHT', 'DARK', 'SYSTEM']);

export const toastStyleSchema = z.enum([
  'MINIMAL',
  'FILLED',
  'GLASS',
  'BORDERED',
  'PILL_FLOATING',
  'ACCENT_BAR',
]);

export const toastPositionSchema = z.enum([
  'TOP_RIGHT',
  'TOP_CENTER',
  'BOTTOM_RIGHT',
  'BOTTOM_CENTER',
]);

export const modalStyleSchema = z.enum([
  'CLEAN',
  'CENTERED_ICON',
  'DESTRUCTIVE_BANNER',
  'GLASS',
  'MINIMAL_BORDER',
  'SPLIT_ACTION',
]);

export const tableStyleSchema = z.enum([
  'MINIMAL_CLEAN',
  'STRIPED_SOFT',
  'BORDERED_GRID',
  'CARD_ROWS',
  'COMPACT_DENSE',
  'ELEVATED_MODERN',
]);

export const systemAppearanceSchema = z.object({
  presetName: z.string().default('minimal'),
  defaultThemeMode: themeModeSchema.default('SYSTEM'),
  allowUserThemeToggle: z.boolean().default(true),

  // Light Mode Palette & Backgrounds
  lightPrimaryColor: hexColorSchema.default('#2563EB'),
  lightPrimaryForeground: hexColorSchema.default('#FFFFFF'),
  lightSecondaryColor: hexColorSchema.default('#0F172A'),
  lightAccentColor: hexColorSchema.default('#10B981'),
  lightDangerColor: hexColorSchema.default('#EF4444'),
  lightBackgroundColor: hexColorSchema.default('#F8FAFC'),
  lightSurfaceColor: hexColorSchema.default('#FFFFFF'),

  // Dark Mode Palette & Backgrounds
  darkPrimaryColor: hexColorSchema.default('#6366F1'),
  darkPrimaryForeground: hexColorSchema.default('#FFFFFF'),
  darkSecondaryColor: hexColorSchema.default('#E2E8F0'),
  darkAccentColor: hexColorSchema.default('#34D399'),
  darkDangerColor: hexColorSchema.default('#F87171'),
  darkBackgroundColor: hexColorSchema.default('#09090B'),
  darkSurfaceColor: hexColorSchema.default('#111215'),

  borderRadius: z.string().default('0.75rem'),
  fontFamily: z.string().default('Inter'),
  fontScale: z.enum(['compact', 'normal', 'comfortable']).default('normal'),

  // Global Toast Settings
  toastStyle: toastStyleSchema.default('MINIMAL'),
  toastPosition: toastPositionSchema.default('TOP_RIGHT'),
  toastDurationMs: z.number().int().min(1500).max(15000).default(4000),
  toastShowProgress: z.boolean().default(true),

  // Global Confirmation Modal Settings
  modalStyle: modalStyleSchema.default('CENTERED_ICON'),
  modalBackdrop: z.enum(['blur', 'dim']).default('blur'),
  modalAnimation: z.enum(['scale', 'slide-up', 'fade']).default('scale'),

  // Global Responsive Table Settings
  tableStyle: tableStyleSchema.default('MINIMAL_CLEAN'),
  tableMobileLayout: z.enum(['stacked-cards', 'collapsible-rows']).default('stacked-cards'),
});

export type SystemAppearanceConfig = z.infer<typeof systemAppearanceSchema>;

export const DEFAULT_SYSTEM_APPEARANCE: SystemAppearanceConfig =
  systemAppearanceSchema.parse({});
