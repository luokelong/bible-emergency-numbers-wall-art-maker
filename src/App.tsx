import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { THEME_OPTIONS, WallArtCanvas } from './components/WallArtCanvas';
import {
  MAX_FOOTER_LENGTH,
  MAX_HEADLINE_LENGTH,
  MAX_REFERENCE_LENGTH,
  MAX_SCRIPTURE_ENTRIES,
  MAX_SITUATION_LENGTH,
  MAX_SUBHEADLINE_LENGTH,
  MIN_SCRIPTURE_ENTRIES,
  SCRIPTURE_PRESETS,
  buildPresetEntries,
  type PresetId,
  type ScriptureEntry,
} from './data/presets';
import type { HostContext, HostTier, PaperSize, ThemeId, ToastNotice } from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';

const TOOL_SLUG = 'bible-emergency-numbers-wall-art-maker';
const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);
const SHEET_PAGE_COUNT = 1;

interface WallArtFormState extends Record<string, unknown> {
  headline: string;
  subheadline: string;
  footerText: string;
  entries: ScriptureEntry[];
  activePresetId: PresetId;
  showFrameBorder: boolean;
  showLeaders: boolean;
  showCropMarks: boolean;
  paperSize: PaperSize;
  themeId: ThemeId;
}

const DEFAULT_FORM_STATE: WallArtFormState = {
  headline: 'BIBLE',
  subheadline: 'EMERGENCY NUMBERS',
  footerText: 'TOLL-FREE ACCESS 24/7',
  entries: buildPresetEntries('classic'),
  activePresetId: 'classic',
  showFrameBorder: false,
  showLeaders: false,
  showCropMarks: false,
  paperSize: 'letter',
  themeId: 'ink-saver',
};

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));
const VALID_PRESET_IDS = new Set<PresetId>(['classic', 'family', 'peace', 'custom']);

function sanitizeEntries(
  rawEntries: unknown,
  fallback: ScriptureEntry[]
): ScriptureEntry[] {
  if (!Array.isArray(rawEntries)) {
    return fallback.map((item) => ({ ...item }));
  }

  const seenIds = new Set<string>();
  const cleaned: ScriptureEntry[] = [];

  for (let i = 0; i < rawEntries.length && cleaned.length < MAX_SCRIPTURE_ENTRIES; i += 1) {
    const item = rawEntries[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const rawId =
      typeof record.id === 'string' && record.id.trim().length > 0
        ? record.id.trim().slice(0, 48)
        : `entry-${i + 1}`;
    const id = seenIds.has(rawId) ? `${rawId}-${i + 1}` : rawId;
    seenIds.add(id);

    const situation =
      typeof record.situation === 'string'
        ? record.situation.slice(0, MAX_SITUATION_LENGTH)
        : '';
    const reference =
      typeof record.reference === 'string'
        ? record.reference.slice(0, MAX_REFERENCE_LENGTH)
        : '';

    cleaned.push({ id, situation, reference });
  }

  if (cleaned.length < MIN_SCRIPTURE_ENTRIES) {
    return fallback.map((item) => ({ ...item }));
  }

  return cleaned;
}

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: WallArtFormState
): WallArtFormState {
  const headline =
    typeof raw.headline === 'string'
      ? raw.headline.slice(0, MAX_HEADLINE_LENGTH)
      : defaults.headline;
  const subheadline =
    typeof raw.subheadline === 'string'
      ? raw.subheadline.slice(0, MAX_SUBHEADLINE_LENGTH)
      : defaults.subheadline;
  const footerText =
    typeof raw.footerText === 'string'
      ? raw.footerText.slice(0, MAX_FOOTER_LENGTH)
      : defaults.footerText;
  const entries = sanitizeEntries(raw.entries, defaults.entries);
  const activePresetId: PresetId =
    typeof raw.activePresetId === 'string' &&
    VALID_PRESET_IDS.has(raw.activePresetId as PresetId)
      ? (raw.activePresetId as PresetId)
      : defaults.activePresetId;
  const showFrameBorder =
    typeof raw.showFrameBorder === 'boolean'
      ? raw.showFrameBorder
      : defaults.showFrameBorder;
  const showLeaders =
    typeof raw.showLeaders === 'boolean' ? raw.showLeaders : defaults.showLeaders;
  const showCropMarks =
    typeof raw.showCropMarks === 'boolean' ? raw.showCropMarks : defaults.showCropMarks;
  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;
  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  return {
    headline,
    subheadline,
    footerText,
    entries,
    activePresetId,
    showFrameBorder,
    showLeaders,
    showCropMarks,
    paperSize,
    themeId,
  };
}

function toSafeFilename(headline: string, subheadline: string): string {
  const combined = `${headline.trim()} ${subheadline.trim()}`.trim();
  const slug = combined
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || TOOL_SLUG}.pdf`;
}

interface LayoutToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

function LayoutToggleRow({
  id,
  label,
  description,
  checked,
  onToggle,
}: LayoutToggleRowProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="w-full py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
    >
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-slate-900 leading-snug">
          {label}
        </span>
        <span className="block text-[11px] text-slate-500 leading-snug mt-0.5">
          {description}
        </span>
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-slate-900' : 'bg-slate-200'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
          }`}
        />
      </span>
    </button>
  );
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );
  const {
    headline,
    subheadline,
    footerText,
    entries,
    activePresetId,
    showFrameBorder,
    showLeaders,
    showCropMarks,
    paperSize,
    themeId,
  } = formState;
  const pageCount = SHEET_PAGE_COUNT;

  const updateFormField = useCallback(
    <K extends keyof WallArtFormState>(field: K, value: WallArtFormState[K]) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const newEntryFocusIdRef = useRef<string | null>(null);
  const situationInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    if (!newEntryFocusIdRef.current) {
      return;
    }
    const targetId = newEntryFocusIdRef.current;
    newEntryFocusIdRef.current = null;
    const inputEl = situationInputRefs.current[targetId];
    if (inputEl) {
      inputEl.focus();
    }
  }, [entries]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const handleReset = useCallback(() => {
    setFormState({
      ...DEFAULT_FORM_STATE,
      entries: buildPresetEntries('classic'),
    });
    showToast({
      tone: 'info',
      title: 'Workspace reset',
      detail: 'Restored the Classic 17 wall art, US Letter paper size, and Ink Saver theme.',
    });
  }, [setFormState, showToast]);

  const handleSelectPreset = useCallback(
    (presetId: Exclude<PresetId, 'custom'>) => {
      const preset = SCRIPTURE_PRESETS.find((item) => item.id === presetId);
      if (!preset) {
        return;
      }
      setFormState((prev) => ({
        ...prev,
        activePresetId: presetId,
        entries: buildPresetEntries(presetId),
      }));
      showToast({
        tone: 'info',
        title: `${preset.name} preset loaded`,
        detail: `${preset.entries.length} scripture entries applied to your wall art.`,
      });
    },
    [setFormState, showToast]
  );

  const handleUpdateEntry = useCallback(
    (id: string, field: 'situation' | 'reference', value: string) => {
      const maxLen = field === 'situation' ? MAX_SITUATION_LENGTH : MAX_REFERENCE_LENGTH;
      const clamped = value.slice(0, maxLen);
      setFormState((prev) => ({
        ...prev,
        activePresetId: 'custom',
        entries: prev.entries.map((entry) =>
          entry.id === id ? { ...entry, [field]: clamped } : entry
        ),
      }));
    },
    [setFormState]
  );

  const handleMoveEntry = useCallback(
    (index: number, direction: -1 | 1) => {
      setFormState((prev) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= prev.entries.length) {
          return prev;
        }
        const nextEntries = [...prev.entries];
        const [moved] = nextEntries.splice(index, 1);
        nextEntries.splice(targetIndex, 0, moved);
        return {
          ...prev,
          activePresetId: 'custom',
          entries: nextEntries,
        };
      });
    },
    [setFormState]
  );

  const handleRemoveEntry = useCallback(
    (id: string) => {
      setFormState((prev) => {
        if (prev.entries.length <= MIN_SCRIPTURE_ENTRIES) {
          return prev;
        }
        return {
          ...prev,
          activePresetId: 'custom',
          entries: prev.entries.filter((entry) => entry.id !== id),
        };
      });
    },
    [setFormState]
  );

  const handleAddEntry = useCallback(() => {
    const newId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let added = false;
    setFormState((prev) => {
      if (prev.entries.length >= MAX_SCRIPTURE_ENTRIES) {
        return prev;
      }
      added = true;
      return {
        ...prev,
        activePresetId: 'custom',
        entries: [...prev.entries, { id: newId, situation: '', reference: '' }],
      };
    });
    if (added) {
      newEntryFocusIdRef.current = newId;
    }
  }, [setFormState]);

  const paper = PAPER_CONFIGS[paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(headline, subheadline);
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector sheets for export. Please try again.',
          });
          return;
        }

        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector sheets found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Paper Size Selector */}
        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('paperSize', sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const controls = (
    <>
      {/* 1. Poster Text */}
      <section aria-labelledby="section-poster-text" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-poster-text" className="text-xs font-semibold text-slate-900">
            1. Poster Text
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="poster-headline" className="text-xs font-medium text-slate-700">
              Main Headline
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {headline.length}/{MAX_HEADLINE_LENGTH}
            </span>
          </div>
          <input
            id="poster-headline"
            type="text"
            value={headline}
            maxLength={MAX_HEADLINE_LENGTH}
            onChange={(e) => updateFormField('headline', e.target.value)}
            placeholder="BIBLE"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="poster-subheadline" className="text-xs font-medium text-slate-700">
              Subheadline
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {subheadline.length}/{MAX_SUBHEADLINE_LENGTH}
            </span>
          </div>
          <input
            id="poster-subheadline"
            type="text"
            value={subheadline}
            maxLength={MAX_SUBHEADLINE_LENGTH}
            onChange={(e) => updateFormField('subheadline', e.target.value)}
            placeholder="EMERGENCY NUMBERS"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="poster-footer" className="text-xs font-medium text-slate-700">
              Footer Line
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {footerText.length}/{MAX_FOOTER_LENGTH}
            </span>
          </div>
          <input
            id="poster-footer"
            type="text"
            value={footerText}
            maxLength={MAX_FOOTER_LENGTH}
            onChange={(e) => updateFormField('footerText', e.target.value)}
            placeholder="TOLL-FREE ACCESS 24/7"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 2. Scripture Directory */}
      <section aria-labelledby="section-directory" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-directory" className="text-xs font-semibold text-slate-900">
            2. Scripture Directory
          </h2>
          <span className="text-[11px] text-slate-500 font-mono font-tabular whitespace-nowrap">
            {entries.length}/{MAX_SCRIPTURE_ENTRIES} rows
          </span>
        </div>

        {/* Preset Switcher */}
        <div
          role="group"
          aria-label="Scripture presets"
          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
        >
          {SCRIPTURE_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectPreset(preset.id)}
                className={`min-h-[32px] px-2 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap truncate transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Column Header Hints */}
        <div className="grid grid-cols-[18px_1fr_1fr_auto] items-center gap-1.5 px-0.5 text-[11px] font-medium text-slate-500">
          <span className="sr-only">Row</span>
          <span aria-hidden="true" />
          <span>Situation</span>
          <span>Scripture</span>
          <span className="sr-only">Actions</span>
        </div>

        {/* Editable Rows */}
        <div className="space-y-2">
          {entries.map((entry, index) => {
            const isFirst = index === 0;
            const isLast = index === entries.length - 1;
            const canRemove = entries.length > MIN_SCRIPTURE_ENTRIES;

            return (
              <div
                key={entry.id}
                className="grid grid-cols-[18px_1fr_1fr_auto] items-center gap-1.5"
              >
                <span className="text-[11px] text-slate-400 font-mono font-tabular text-right select-none">
                  {String(index + 1).padStart(2, '0')}
                </span>

                <input
                  ref={(el) => {
                    situationInputRefs.current[entry.id] = el;
                  }}
                  type="text"
                  aria-label={`Row ${index + 1} situation`}
                  value={entry.situation}
                  maxLength={MAX_SITUATION_LENGTH}
                  onChange={(e) => handleUpdateEntry(entry.id, 'situation', e.target.value)}
                  placeholder="STRESSED"
                  className="w-full min-w-0 min-h-[38px] px-2.5 py-1.5 text-base lg:text-xs text-slate-900 bg-slate-50/70 border border-slate-300 rounded-lg placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                />

                <input
                  type="text"
                  aria-label={`Row ${index + 1} scripture reference`}
                  value={entry.reference}
                  maxLength={MAX_REFERENCE_LENGTH}
                  onChange={(e) => handleUpdateEntry(entry.id, 'reference', e.target.value)}
                  placeholder="PSALM 23"
                  className="w-full min-w-0 min-h-[38px] px-2.5 py-1.5 text-base lg:text-xs text-slate-900 bg-slate-50/70 border border-slate-300 rounded-lg placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                />

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => handleMoveEntry(index, -1)}
                    aria-label={`Move row ${index + 1} up`}
                    className="w-7 h-8 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
                  >
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => handleMoveEntry(index, 1)}
                    aria-label={`Move row ${index + 1} down`}
                    className="w-7 h-8 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
                  >
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={!canRemove}
                    onClick={() => handleRemoveEntry(entry.id)}
                    aria-label={`Remove row ${index + 1}`}
                    className="w-7 h-8 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleAddEntry}
          disabled={entries.length >= MAX_SCRIPTURE_ENTRIES}
          className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 text-xs font-semibold text-slate-700 hover:border-slate-400 hover:bg-slate-100/70 hover:text-slate-900 disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {entries.length >= MAX_SCRIPTURE_ENTRIES
              ? `Maximum ${MAX_SCRIPTURE_ENTRIES} Entries Reached`
              : 'Add Entry'}
          </span>
        </button>
      </section>

      <div className="border-t border-slate-100" />

      {/* 3. Framing & Layout */}
      <section aria-labelledby="section-layout" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-layout" className="text-xs font-semibold text-slate-900">
            3. Framing &amp; Layout
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Optional guides
          </span>
        </div>

        <div className="space-y-2">
          <LayoutToggleRow
            id="toggle-frame-border"
            label="Frame Border"
            description="Clean hairline border inset inside the safe margin"
            checked={showFrameBorder}
            onToggle={() => updateFormField('showFrameBorder', !showFrameBorder)}
          />
          <LayoutToggleRow
            id="toggle-dotted-leaders"
            label="Dotted Leaders"
            description="Connect each situation to its scripture reference"
            checked={showLeaders}
            onToggle={() => updateFormField('showLeaders', !showLeaders)}
          />
          <LayoutToggleRow
            id="toggle-crop-marks"
            label="8×10 Trim Marks"
            description="Centered corner cut ticks for standard 8×10 in frames"
            checked={showCropMarks}
            onToggle={() => updateFormField('showCropMarks', !showCropMarks)}
          />
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 4. Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            4. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/10 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Framing Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 65–110 lb (176–300 gsm) matte cardstock
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% / Actual Size
          </strong>
          Disable &ldquo;Fit to Page&rdquo; or &ldquo;Shrink to Fit&rdquo; so the typography
          proportions and centered 8×10 trim marks stay exact.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Standard 8×10 in Framing
          </strong>
          Turn on <strong>8×10 Trim Marks</strong> to trim either US Letter or A4 prints cleanly
          for an 8×10 frame, or frame full-size in an 8.5×11 or A4 frame.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Gallery-Crisp Vector Ink
          </strong>
          Every letter, border, and dotted leader exports as pure scalable vector geometry so
          prints look sharp on home inkjet or local print-shop presses.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle="Bible Emergency Numbers Wall Art Maker"
      toolSubtitle="Customizable 100% vector scripture poster"
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <WallArtCanvas
          headline={headline}
          subheadline={subheadline}
          footerText={footerText}
          entries={entries}
          showFrameBorder={showFrameBorder}
          showLeaders={showLeaders}
          showCropMarks={showCropMarks}
          paper={paper}
          themeId={themeId}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
