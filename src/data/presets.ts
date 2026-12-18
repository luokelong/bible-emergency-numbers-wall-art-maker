export interface ScriptureEntry {
  id: string;
  situation: string;
  reference: string;
}

export type PresetId = 'classic' | 'family' | 'peace' | 'custom';

export interface ScripturePreset {
  id: Exclude<PresetId, 'custom'>;
  name: string;
  shortLabel: string;
  description: string;
  entries: Omit<ScriptureEntry, 'id'>[];
}

export const MAX_SCRIPTURE_ENTRIES = 22;
export const MIN_SCRIPTURE_ENTRIES = 1;
export const MAX_SITUATION_LENGTH = 32;
export const MAX_REFERENCE_LENGTH = 28;
export const MAX_HEADLINE_LENGTH = 24;
export const MAX_SUBHEADLINE_LENGTH = 40;
export const MAX_FOOTER_LENGTH = 44;

export const SCRIPTURE_PRESETS: ScripturePreset[] = [
  {
    id: 'classic',
    name: 'Classic 17',
    shortLabel: 'Classic 17',
    description: 'Traditional 17-entry wall art directory',
    entries: [
      { situation: 'STRESSED', reference: 'MATTHEW 11:25-30' },
      { situation: 'WORRIED', reference: 'MATTHEW 6:19-34' },
      { situation: 'LONELY', reference: 'PSALM 23' },
      { situation: 'DISAPPOINTED', reference: 'PSALM 27' },
      { situation: 'BITTER', reference: '1 CORINTHIANS 13' },
      { situation: 'SINNED', reference: 'PSALM 51' },
      { situation: 'DISCOURAGED', reference: 'PSALM 34' },
      { situation: 'LOSING HOPE', reference: 'PSALM 139' },
      { situation: 'SICK', reference: 'PSALM 41' },
      { situation: 'SAD', reference: 'JOHN 14' },
      { situation: 'IN DANGER', reference: 'PSALM 91' },
      { situation: 'SCARED', reference: 'JOSHUA 1:1-9' },
      { situation: 'LACKING FAITH', reference: 'HEBREWS 11' },
      { situation: 'NEGATIVE', reference: 'COLOSSIANS 3:12-17' },
      { situation: 'BROKE', reference: 'PSALM 37' },
      { situation: 'BETRAYED', reference: 'PSALM 27' },
      { situation: 'HURT', reference: 'JOHN 15' },
    ],
  },
  {
    id: 'family',
    name: 'Family & Home',
    shortLabel: 'Family & Home',
    description: 'Everyday encouragement for parents and kids',
    entries: [
      { situation: 'IMPATIENT', reference: 'GALATIANS 5:22-23' },
      { situation: 'ARGUING', reference: 'PROVERBS 15:1' },
      { situation: 'NEEDING WISDOM', reference: 'JAMES 1:5' },
      { situation: 'EXHAUSTED', reference: 'ISAIAH 40:31' },
      { situation: 'ANXIOUS', reference: 'PHILIPPIANS 4:6-7' },
      { situation: 'NEEDING FORGIVENESS', reference: 'EPHESIANS 4:32' },
      { situation: 'THANKFUL', reference: 'PSALM 107:1' },
      { situation: 'AFRAID AT NIGHT', reference: 'PSALM 4:8' },
      { situation: 'FEELING UNLOVED', reference: 'ROMANS 8:38-39' },
      { situation: 'HARD DECISIONS', reference: 'PROVERBS 3:5-6' },
      { situation: 'OVERWHELMED', reference: 'PSALM 61:2' },
      { situation: 'NEEDING PATIENCE', reference: 'ROMANS 12:12' },
      { situation: 'JEALOUS', reference: 'JAMES 3:16-17' },
      { situation: 'FEELING WEAK', reference: '2 CORINTHIANS 12:9' },
      { situation: 'GRIEVING', reference: 'PSALM 34:18' },
      { situation: 'STARTING FRESH', reference: 'LAMENTATIONS 3:22-23' },
    ],
  },
  {
    id: 'peace',
    name: 'Peace & Anxiety',
    shortLabel: 'Peace & Anxiety',
    description: 'Calming scriptures for anxious moments',
    entries: [
      { situation: 'ANXIOUS', reference: 'PHILIPPIANS 4:6-7' },
      { situation: 'PANICKED', reference: 'ISAIAH 41:10' },
      { situation: 'SLEEPLESS', reference: 'PSALM 4:8' },
      { situation: 'OVERWHELMED', reference: 'MATTHEW 11:28-30' },
      { situation: 'RESTLESS MIND', reference: 'ISAIAH 26:3' },
      { situation: 'FEARFUL', reference: '2 TIMOTHY 1:7' },
      { situation: 'BURDENED', reference: 'PSALM 55:22' },
      { situation: 'WORRIED ABOUT TOMORROW', reference: 'MATTHEW 6:34' },
      { situation: 'DOUBTING', reference: 'MARK 9:23-24' },
      { situation: 'HEARTBROKEN', reference: 'PSALM 147:3' },
      { situation: 'TROUBLED HEART', reference: 'JOHN 14:27' },
      { situation: 'WEARY', reference: 'GALATIANS 6:9' },
      { situation: 'NEEDING STRENGTH', reference: 'PHILIPPIANS 4:13' },
      { situation: 'FEELING ALONE', reference: 'DEUTERONOMY 31:8' },
      { situation: 'SEEKING PEACE', reference: 'PSALM 29:11' },
    ],
  },
];

export function buildPresetEntries(presetId: Exclude<PresetId, 'custom'>): ScriptureEntry[] {
  const preset =
    SCRIPTURE_PRESETS.find((item) => item.id === presetId) ?? SCRIPTURE_PRESETS[0];
  return preset.entries.map((entry, idx) => ({
    id: `${preset.id}-${idx + 1}`,
    situation: entry.situation,
    reference: entry.reference,
  }));
}
