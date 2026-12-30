import * as React from 'react'
import type { NoteTable, SectionVisual } from '../lib/types'
import {
  getTopicPenTheme,
  type TopicPenTheme,
} from '../lib/studentHighlight'
import { NotesMathText } from './NotesMathText'

/**
 * Slightly organic hand-drawn pen underline stroke (single or double).
 * Matches Indian topper notebook headings and title highlights.
 */
export function HandUnderlineSvg({
  color = '#1D4ED8',
  double = false,
  className = '',
}: {
  color?: string
  double?: boolean
  className?: string
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 280 12"
      preserveAspectRatio="none"
      className={`block w-full ${double ? 'h-[9px]' : 'h-[6px]'} ${className}`}
      fill="none"
    >
      <path
        d="M2 5.2 C 62 2.4, 134 7.6, 206 3.8 C 236 2.5, 258 5.6, 278 4.4"
        stroke={color}
        strokeWidth={double ? '2.2' : '2'}
        strokeLinecap="round"
      />
      {double && (
        <path
          d="M6 9.2 C 74 7.6, 152 10.6, 224 8.2 C 248 7.5, 264 9.2, 275 8.5"
          stroke={color}
          strokeWidth="1.25"
          strokeLinecap="round"
          opacity="0.72"
        />
      )}
    </svg>
  )
}

/**
 * Organic hand-drawn circle badge used for topic numbers (01, 02) and index markers.
 */
export function HandCircleBadge({
  value,
  color = '#1D4ED8',
  fill = '#EFF6FF',
  size = 'md',
}: {
  value: string
  color?: string
  fill?: string
  size?: 'sm' | 'md'
}) {
  const dim = size === 'sm' ? 'h-[24px] w-[24px] text-[10.5px]' : 'h-[28px] w-[28px] text-[11.5px]'
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${dim}`}>
      <svg
        aria-hidden
        viewBox="0 0 36 36"
        className="absolute inset-0 h-full w-full"
        fill="none"
      >
        <path
          d="M18.6 3 C 28.4 2.2, 33.8 8.8, 33.2 18.2 C 32.5 28.1, 26.5 33.3, 17.2 33 C 7.6 32.6, 2.5 26.2, 3.1 17.4 C 3.8 8.6, 9.8 3.6, 19.6 3.7"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          fill={fill}
        />
      </svg>
      <span
        className="hm-hand relative font-bold leading-none tabular-nums"
        style={{ color }}
      >
        {value}
      </span>
    </span>
  )
}

/**
 * Red gel-pen star doodle placed in margins and on important callout boxes.
 */
export function HandStarMark({
  color = '#DC2626',
  fill = '#FEF08A',
  className = '',
}: {
  color?: string
  fill?: string
  className?: string
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 22 22"
      className={`inline-block h-[14px] w-[14px] shrink-0 ${className}`}
      fill="none"
    >
      <path
        d="M11 2 L13.6 7.8 L20 8.5 L15.2 12.8 L16.6 19.2 L11 15.8 L5.4 19.2 L6.8 12.8 L2 8.5 L8.4 7.8 Z"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        fill={fill}
      />
    </svg>
  )
}

/**
 * Hand-drawn vertical arrow connector for flowcharts/cycles.
 */
export function HandArrowDown({ color = '#DC2626' }: { color?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 18 22"
      className="block h-[18px] w-[14px]"
      fill="none"
    >
      <path
        d="M9 1 C 8.4 6.5, 9.8 12.5, 9 18.5"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M4 13.5 L9 19.5 L14 13.2"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Translucent masking/cello tape strip pasted across top of sticky notes.
 */
export function StickyTapeStrip({ tone = 'yellow' }: { tone?: 'yellow' | 'mint' | 'rose' | 'blue' }) {
  const bgMap = {
    yellow: 'rgba(254, 240, 138, 0.72)',
    mint: 'rgba(187, 247, 208, 0.72)',
    rose: 'rgba(254, 205, 211, 0.72)',
    blue: 'rgba(186, 230, 253, 0.72)',
  }
  return (
    <span
      aria-hidden
      className="hm-tape"
      style={{ backgroundColor: bgMap[tone] }}
    />
  )
}

/**
 * Colourful student-drawn flow/cycle/compare diagram box.
 */
export function HandmadeVisualDiagram({
  visual,
  theme,
  sanitize = (s) => s,
}: {
  visual: SectionVisual
  theme: TopicPenTheme
  sanitize?: (s: string) => string
}) {
  const isFlow = visual.kind === 'flow' || visual.kind === 'cycle'
  return (
    <div
      className="hm-card hm-diagram-box mt-4 rounded-xl border-[1.5px] border-dashed px-3.5 py-3 sm:px-4 sm:py-3.5"
      style={{
        backgroundColor: theme.softBg,
        borderColor: theme.border,
      }}
    >
      {visual.title && (
        <p
          className="hm-hand hm-accent-text mb-2.5 flex items-center gap-1.5 text-[13.5px] font-bold leading-[1.4]"
          style={{ color: theme.inkHex }}
        >
          <span aria-hidden>✦</span>
          <span>{sanitize(visual.title)}</span>
        </p>
      )}

      {isFlow ? (
        <ol className="space-y-0 pl-0">
          {visual.steps.map((step, i) => (
            <li key={i} className="flex flex-col items-stretch">
              <div
                className="hm-diagram-step flex items-start gap-2.5 rounded-lg border-[1.4px] bg-[#FFFFFF] px-3 py-2"
                style={{ borderColor: theme.border }}
              >
                <span
                  className="hm-hand mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold leading-none tabular-nums"
                  style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
                >
                  {i + 1}
                </span>
                <span className="hm-body hm-ink-body min-w-0 flex-1 break-words text-[13.5px] font-medium leading-[1.6] text-[#1E3A8A]">
                  <NotesMathText text={sanitize(step)} highlight={{ maxHighlights: 3 }} />
                </span>
              </div>
              {i < visual.steps.length - 1 && (
                <div className="flex justify-center py-0.5" aria-hidden>
                  <HandArrowDown color={theme.underlineHex} />
                </div>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {visual.steps.map((step, i) => {
            const chipTheme = getTopicPenTheme(i)
            return (
              <div
                key={i}
                className="hm-diagram-step flex items-start gap-2 rounded-lg border-[1.4px] bg-[#FFFFFF] px-3 py-2"
                style={{ borderColor: chipTheme.border }}
              >
                <span
                  aria-hidden
                  className="mt-[2px] shrink-0 font-bold"
                  style={{ color: chipTheme.inkHex }}
                >
                  ▸
                </span>
                <span className="hm-body hm-ink-body min-w-0 flex-1 break-words text-[13.5px] font-medium leading-[1.6] text-[#1E3A8A]">
                  <NotesMathText text={sanitize(step)} highlight={{ maxHighlights: 3 }} />
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/**
 * Ruler-drawn student notebook table with pastel header and crisp grid lines.
 */
export function HandmadeTable({
  table,
  theme,
  sanitize = (s) => s,
}: {
  table: NoteTable
  theme: TopicPenTheme
  sanitize?: (s: string) => string
}) {
  return (
    <div className="hm-card hm-table-wrap mt-4 overflow-hidden rounded-lg border-[1.5px]" style={{ borderColor: theme.border }}>
      {table.title && (
        <div
          className="hm-table-title border-b-[1.5px] px-3.5 py-2"
          style={{
            backgroundColor: theme.softBg,
            borderBottomColor: theme.border,
          }}
        >
          <p
            className="hm-hand hm-accent-text text-[13.5px] font-bold leading-[1.35]"
            style={{ color: theme.inkHex }}
          >
            {sanitize(table.title)}
          </p>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="hm-table w-full border-collapse text-left">
          <thead>
            <tr className="hm-table-head-row" style={{ backgroundColor: theme.tableHeaderBg }}>
              {table.headers.map((h, hi) => (
                <th
                  key={hi}
                  className="hm-hand hm-table-th border-b-[1.6px] border-r px-3 py-2 text-[12.5px] font-bold last:border-r-0"
                  style={{
                    color: theme.tableHeaderText,
                    borderBottomColor: theme.border,
                    borderRightColor: theme.border,
                  }}
                >
                  {sanitize(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, ri) => (
              <tr
                key={ri}
                className={ri % 2 === 1 ? 'hm-table-row-alt' : 'hm-table-row'}
                style={{ backgroundColor: ri % 2 === 1 ? '#F8FAFC' : '#FFFFFF' }}
              >
                {row.map((cell, ci) => (
                  <td
                    key={ci}
                    className={`hm-body hm-table-td border-b border-r px-3 py-2 align-top text-[13px] leading-[1.55] tabular-nums last:border-r-0 ${
                      ci === 0 ? 'hm-ink-strong font-bold text-[#0F172A]' : 'hm-ink-body text-[#1E3A8A]'
                    }`}
                    style={{
                      borderBottomColor: '#CBD5E1',
                      borderRightColor: '#E2E8F0',
                    }}
                  >
                    <NotesMathText
                      text={sanitize(cell)}
                      highlight={{ maxHighlights: 2, includeParen: false }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/**
 * Realistic pasted sticky note card for याद रखो, एग्जाम टिप, सार, and Quick Revision.
 */
export function HandmadeStickyBox({
  tone,
  title,
  icon,
  children,
  tilted = false,
  className = '',
}: {
  tone: 'yellow' | 'mint' | 'rose' | 'blue'
  title?: string
  icon?: React.ReactNode
  children: React.ReactNode
  tilted?: boolean
  className?: string
}) {
  const styles = {
    yellow: {
      bg: '#FEF9C3',
      border: '#EAB308',
      accent: '#CA8A04',
      text: '#713F12',
    },
    mint: {
      bg: '#ECFDF5',
      border: '#22C55E',
      accent: '#15803D',
      text: '#14532D',
    },
    rose: {
      bg: '#FEF2F2',
      border: '#F43F5E',
      accent: '#DC2626',
      text: '#7F1D1D',
    },
    blue: {
      bg: '#EFF6FF',
      border: '#60A5FA',
      accent: '#1D4ED8',
      text: '#1E3A8A',
    },
  }[tone]

  return (
    <div
      className={`hm-sticky hm-sticky-${tone} hm-card relative mt-5 rounded-[6px] border-[1.4px] border-l-[4px] px-4 pb-3.5 pt-4 sm:px-5 ${
        tilted ? 'hm-tilt' : ''
      } ${className}`}
      style={{
        backgroundColor: styles.bg,
        borderColor: styles.border,
        borderLeftColor: styles.accent,
        color: styles.text,
      }}
    >
      <StickyTapeStrip tone={tone} />
      {title && (
        <p
          className="hm-hand hm-sticky-title mb-2 flex items-center gap-1.5 text-[14px] font-bold leading-[1.3]"
          style={{ color: styles.accent }}
        >
          {icon}
          <span>{title}</span>
        </p>
      )}
      {children}
    </div>
  )
}
