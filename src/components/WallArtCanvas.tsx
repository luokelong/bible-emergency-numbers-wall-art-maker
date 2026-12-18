import React from 'react';
import type { HostTier, PaperConfig, ThemeId, ThemeOption } from '../types/print';
import type { ScriptureEntry } from '../data/presets';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp black & white gallery poster style',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#737373]'],
  },
  {
    id: 'warm-linen',
    name: 'Warm Linen',
    description: 'Soft alabaster ground with espresso ink',
    isPro: true,
    swatchClasses: ['bg-[#F8F4EC]', 'bg-[#2C221C]', 'bg-[#9A8571]'],
  },
  {
    id: 'botanical-sage',
    name: 'Botanical Sage',
    description: 'Sage-tinted ivory with deep pine lettering',
    isPro: true,
    swatchClasses: ['bg-[#F3F7F2]', 'bg-[#22382C]', 'bg-[#6D8677]'],
  },
  {
    id: 'classic-navy-gold',
    name: 'Classic Navy Gold',
    description: 'Heritage navy serif with antique gold accents',
    isPro: true,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#182D4D]', 'bg-[#A6864B]'],
  },
];

interface ThemeVectorPalette {
  pageFill: string;
  headlineFill: string;
  subheadlineFill: string;
  situationFill: string;
  referenceFill: string;
  footerFill: string;
  accentStroke: string;
  frameStroke: string;
  frameWidth: number;
  innerFrameStroke: string | null;
  leaderStroke: string;
  cropStroke: string;
  displayFont: string;
  listFont: string;
  referenceWeight: number;
}

const THEME_PALETTES: Record<ThemeId, ThemeVectorPalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    headlineFill: '#111111',
    subheadlineFill: '#111111',
    situationFill: '#1A1A1A',
    referenceFill: '#111111',
    footerFill: '#111111',
    accentStroke: '#111111',
    frameStroke: '#1A1A1A',
    frameWidth: 1,
    innerFrameStroke: null,
    leaderStroke: '#8A8A8A',
    cropStroke: '#8C8C8C',
    displayFont: '"Times", Georgia, serif',
    listFont: '"Helvetica", Arial, sans-serif',
    referenceWeight: 400,
  },
  'warm-linen': {
    pageFill: '#F8F4EC',
    headlineFill: '#2C221C',
    subheadlineFill: '#4A392E',
    situationFill: '#3D3027',
    referenceFill: '#2C221C',
    footerFill: '#2C221C',
    accentStroke: '#9A8571',
    frameStroke: '#9A8571',
    frameWidth: 1,
    innerFrameStroke: '#C8B9A6',
    leaderStroke: '#A99684',
    cropStroke: '#9A8571',
    displayFont: '"Times", Georgia, serif',
    listFont: '"Helvetica", Arial, sans-serif',
    referenceWeight: 400,
  },
  'botanical-sage': {
    pageFill: '#F3F7F2',
    headlineFill: '#22382C',
    subheadlineFill: '#335040',
    situationFill: '#2E4739',
    referenceFill: '#22382C',
    footerFill: '#22382C',
    accentStroke: '#6D8677',
    frameStroke: '#6D8677',
    frameWidth: 1,
    innerFrameStroke: null,
    leaderStroke: '#8BA194',
    cropStroke: '#7A9284',
    displayFont: '"Times", Georgia, serif',
    listFont: '"Helvetica", Arial, sans-serif',
    referenceWeight: 400,
  },
  'classic-navy-gold': {
    pageFill: '#FFFFFF',
    headlineFill: '#182D4D',
    subheadlineFill: '#182D4D',
    situationFill: '#283C5C',
    referenceFill: '#182D4D',
    footerFill: '#182D4D',
    accentStroke: '#A6864B',
    frameStroke: '#182D4D',
    frameWidth: 1.25,
    innerFrameStroke: '#A6864B',
    leaderStroke: '#B89E6B',
    cropStroke: '#7D8DA6',
    displayFont: '"Times", Georgia, serif',
    listFont: '"Times", Georgia, serif',
    referenceWeight: 700,
  },
};

function normalizePosterText(text: string, maxChars: number): string {
  const cleaned = text.trim().replace(/\s+/g, ' ').toUpperCase();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return cleaned.slice(0, maxChars).trimEnd();
}

function estimateTextWidth(text: string, fontSize: number, letterSpacing: number, isSerif: boolean): number {
  if (!text.length) {
    return 0;
  }
  const factor = isSerif ? 0.66 : 0.61;
  return text.length * fontSize * factor + Math.max(0, text.length - 1) * letterSpacing;
}

export interface WallArtCanvasProps {
  headline: string;
  subheadline: string;
  footerText: string;
  entries: ScriptureEntry[];
  showFrameBorder: boolean;
  showLeaders: boolean;
  showCropMarks: boolean;
  paper: PaperConfig;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

export function WallArtCanvas({
  headline,
  subheadline,
  footerText,
  entries,
  showFrameBorder,
  showLeaders,
  showCropMarks,
  paper,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: WallArtCanvasProps) {
  const palette = THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const { widthPt, heightPt, marginPt } = paper;
  const centerX = widthPt / 2;

  // True-to-scale 8 x 10 in (576 x 720 pt) centered trim box — fits inside both US Letter & A4
  const trimW = 576;
  const trimH = 720;
  const trimX = (widthPt - trimW) / 2;
  const trimY = (heightPt - trimH) / 2;

  // Frame border sits cleanly inside both the 36 pt safe margin and 8x10 trim box
  const frameX = Math.max(marginPt, trimX + 22);
  const frameY = Math.max(marginPt, trimY + 20);
  const frameW = widthPt - frameX * 2;
  const frameH = trimH - 40;

  // Gallery content columns remain stable whether Frame Border is toggled on or off
  const contentX = Math.max(marginPt + 26, trimX + 46);
  const contentW = widthPt - contentX * 2;
  const rightX = contentX + contentW;

  const displayHeadline = normalizePosterText(headline || 'BIBLE', 24);
  const displaySubheadline = normalizePosterText(subheadline, 40);
  const displayFooter = normalizePosterText(footerText, 44);

  // Adaptive headline sizing so "BIBLE" looks monumental while longer custom titles fit safely
  const headlineLen = Math.max(1, displayHeadline.length);
  const headlineTracking =
    headlineLen <= 5 ? 16 : headlineLen <= 8 ? 10 : headlineLen <= 14 ? 4.5 : 2;
  const headlineComputed =
    (contentW * 0.96 - Math.max(0, headlineLen - 1) * headlineTracking) /
    (headlineLen * 0.68);
  const headlineFontSize = Math.max(
    26,
    Math.min(headlineLen <= 5 ? 92 : 76, Math.floor(headlineComputed))
  );

  // Adaptive subheadline sizing
  const subLen = Math.max(1, displaySubheadline.length);
  const subTracking = subLen <= 20 ? 3.2 : subLen <= 28 ? 1.8 : 0.8;
  const subComputed =
    (contentW * 0.96 - Math.max(0, subLen - 1) * subTracking) / (subLen * 0.68);
  const subFontSize = Math.max(11.5, Math.min(22.5, Math.floor(subComputed)));

  // Adaptive footer sizing
  const footerLen = Math.max(1, displayFooter.length);
  const footerTracking = footerLen <= 24 ? 2.5 : footerLen <= 32 ? 1.4 : 0.6;
  const footerComputed =
    (contentW * 0.96 - Math.max(0, footerLen - 1) * footerTracking) /
    (footerLen * 0.68);
  const footerFontSize = Math.max(11, Math.min(20.5, Math.floor(footerComputed)));

  const headlineY = frameY + 82;
  const subheadlineY = headlineY + 34;
  const footerY = frameY + frameH - 18;

  const hasThemeRule = themeId !== 'ink-saver' && displaySubheadline.length > 0;
  const listAreaTop = subheadlineY + (displaySubheadline ? (hasThemeRule ? 36 : 30) : 14);
  const hasBotanicalMotif = themeId === 'botanical-sage' && displayFooter.length > 0;
  const listAreaBottom = footerY - (displayFooter ? (hasBotanicalMotif ? 44 : 34) : 14);
  const listAreaHeight = Math.max(120, listAreaBottom - listAreaTop);

  const safeEntries =
    entries.length > 0
      ? entries
      : [{ id: 'fallback-1', situation: 'STRESSED', reference: 'MATTHEW 11:25-30' }];

  const rowCount = safeEntries.length;
  const rowPitch = Math.min(34, listAreaHeight / rowCount);
  const rowFontSize =
    rowCount <= 14 ? 14.2 : rowCount <= 17 ? 13.6 : rowCount <= 19 ? 12.6 : 11.6;
  const isSerifList = palette.listFont.includes('Times');
  const blockHeight = (rowCount - 1) * rowPitch;
  const firstRowBaselineY =
    listAreaTop + (listAreaHeight - blockHeight) / 2 + rowFontSize * 0.34;

  // Crop mark tick bounds (strictly outside the 8x10 rectangle so cut prints stay spotless)
  const cropGap = 3;
  const hTickLen = Math.min(10, Math.max(4, trimX - cropGap - 2));
  const vTickLen = Math.min(12, Math.max(6, trimY - cropGap - 2));

  const watermarkY = Math.min(heightPt - 20, frameY + frameH + 14);
  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  return (
    <div
      className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
    >
      <svg
        ref={(el) => onRegisterSvg(0, el)}
        xmlns="http://www.w3.org/2000/svg"
        width={widthPt}
        height={heightPt}
        viewBox={`0 0 ${widthPt} ${heightPt}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto block"
        role="img"
        aria-label={`${displayHeadline} ${displaySubheadline} printable wall art`}
      >
        {/* Full-bleed flat paper background */}
        <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

        {/* Optional 8 x 10 in centered trim crop marks */}
        {showCropMarks ? (
          <g
            stroke={palette.cropStroke}
            strokeWidth={0.7}
            strokeLinecap="square"
            fill="none"
          >
            {/* Top-left corner */}
            <line
              x1={trimX - cropGap - hTickLen}
              y1={trimY}
              x2={trimX - cropGap}
              y2={trimY}
            />
            <line
              x1={trimX}
              y1={trimY - cropGap - vTickLen}
              x2={trimX}
              y2={trimY - cropGap}
            />

            {/* Top-right corner */}
            <line
              x1={trimX + trimW + cropGap}
              y1={trimY}
              x2={trimX + trimW + cropGap + hTickLen}
              y2={trimY}
            />
            <line
              x1={trimX + trimW}
              y1={trimY - cropGap - vTickLen}
              x2={trimX + trimW}
              y2={trimY - cropGap}
            />

            {/* Bottom-left corner */}
            <line
              x1={trimX - cropGap - hTickLen}
              y1={trimY + trimH}
              x2={trimX - cropGap}
              y2={trimY + trimH}
            />
            <line
              x1={trimX}
              y1={trimY + trimH + cropGap}
              x2={trimX}
              y2={trimY + trimH + cropGap + vTickLen}
            />

            {/* Bottom-right corner */}
            <line
              x1={trimX + trimW + cropGap}
              y1={trimY + trimH}
              x2={trimX + trimW + cropGap + hTickLen}
              y2={trimY + trimH}
            />
            <line
              x1={trimX + trimW}
              y1={trimY + trimH + cropGap}
              x2={trimX + trimW}
              y2={trimY + trimH + cropGap + vTickLen}
            />
          </g>
        ) : null}

        {/* Optional minimalist wall art frame border */}
        {showFrameBorder ? (
          <g fill="none">
            <rect
              x={frameX}
              y={frameY}
              width={frameW}
              height={frameH}
              stroke={palette.frameStroke}
              strokeWidth={palette.frameWidth}
            />
            {palette.innerFrameStroke ? (
              <rect
                x={frameX + 4.5}
                y={frameY + 4.5}
                width={frameW - 9}
                height={frameH - 9}
                stroke={palette.innerFrameStroke}
                strokeWidth={0.6}
              />
            ) : null}
          </g>
        ) : null}

        {/* Monumental Main Headline */}
        <text
          x={centerX}
          y={headlineY}
          fill={palette.headlineFill}
          fontFamily={palette.displayFont}
          fontSize={headlineFontSize}
          fontWeight={700}
          letterSpacing={headlineTracking}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          {displayHeadline}
        </text>

        {/* Subheadline */}
        {displaySubheadline ? (
          <text
            x={centerX}
            y={subheadlineY}
            fill={palette.subheadlineFill}
            fontFamily={palette.displayFont}
            fontSize={subFontSize}
            fontWeight={700}
            letterSpacing={subTracking}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            {displaySubheadline}
          </text>
        ) : null}

        {/* Restrained Pro-theme header hairline accent */}
        {hasThemeRule ? (
          <line
            x1={centerX - 64}
            y1={subheadlineY + 14}
            x2={centerX + 64}
            y2={subheadlineY + 14}
            stroke={palette.accentStroke}
            strokeWidth={0.75}
          />
        ) : null}

        {/* Two-Column Scripture Emergency Directory */}
        <g>
          {safeEntries.map((entry, index) => {
            const rowY = firstRowBaselineY + index * rowPitch;
            const leftLabel = normalizePosterText(entry.situation, 32);
            const rightRef = normalizePosterText(entry.reference, 28);

            const estLeftW = estimateTextWidth(leftLabel, rowFontSize, 0.7, isSerifList);
            const estRightW = estimateTextWidth(rightRef, rowFontSize, 0.55, isSerifList);
            const leaderX1 = contentX + estLeftW + 12;
            const leaderX2 = rightX - estRightW - 12;
            const canDrawLeader =
              showLeaders &&
              leftLabel.length > 0 &&
              rightRef.length > 0 &&
              leaderX2 - leaderX1 >= 18;

            return (
              <g key={entry.id}>
                {leftLabel ? (
                  <text
                    x={contentX}
                    y={rowY}
                    fill={palette.situationFill}
                    fontFamily={palette.listFont}
                    fontSize={rowFontSize}
                    fontWeight={400}
                    letterSpacing={0.7}
                    textAnchor="start"
                    dominantBaseline="alphabetic"
                  >
                    {leftLabel}
                  </text>
                ) : null}

                {canDrawLeader ? (
                  <line
                    x1={leaderX1}
                    y1={rowY - 2.5}
                    x2={leaderX2}
                    y2={rowY - 2.5}
                    stroke={palette.leaderStroke}
                    strokeWidth={0.85}
                    strokeDasharray="1.2 4.2"
                    strokeLinecap="round"
                  />
                ) : null}

                {rightRef ? (
                  <text
                    x={rightX}
                    y={rowY}
                    fill={palette.referenceFill}
                    fontFamily={palette.listFont}
                    fontSize={rowFontSize}
                    fontWeight={palette.referenceWeight}
                    letterSpacing={0.55}
                    textAnchor="end"
                    dominantBaseline="alphabetic"
                  >
                    {rightRef}
                  </text>
                ) : null}
              </g>
            );
          })}
        </g>

        {/* Botanical Sage delicate flat-vector leaf accent above footer */}
        {hasBotanicalMotif ? (
          <g
            transform={`translate(${centerX}, ${footerY - 24})`}
            fill="none"
            stroke={palette.accentStroke}
            strokeWidth={0.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1={-46} y1={0} x2={-12} y2={0} />
            <line x1={12} y1={0} x2={46} y2={0} />
            <path d="M -6 0 C -3 -4.5, 3 -4.5, 6 0 C 3 4.5, -3 4.5, -6 0 Z" />
            <line x1={-5} y1={0} x2={5} y2={0} />
          </g>
        ) : null}

        {/* Footer Anchor */}
        {displayFooter ? (
          <text
            x={centerX}
            y={footerY}
            fill={palette.footerFill}
            fontFamily={palette.displayFont}
            fontSize={footerFontSize}
            fontWeight={700}
            letterSpacing={footerTracking}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            {displayFooter}
          </text>
        ) : null}

        {/* Conditional Free-Tier Centered Watermark (Free Ink Saver theme only) */}
        {showFreeWatermark ? (
          <text
            x={centerX}
            y={watermarkY}
            fill="#9A9A9A"
            fontFamily={palette.listFont}
            fontSize={7.5}
            fontWeight={400}
            letterSpacing={0.4}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            PrintReadyTool.com
          </text>
        ) : null}
      </svg>
    </div>
  );
}
