'use client';

import React from 'react';
import { Calendar } from 'lucide-react';

export type PeriodPreset =
  | 'ALL'
  | 'TODAY'
  | 'YESTERDAY'
  | 'DAYS_7'
  | 'DAYS_30'
  | 'THIS_WEEK'
  | 'WEEKS_4'
  | 'WEEKS_12'
  | 'THIS_MONTH'
  | 'MONTHS_3'
  | 'MONTHS_6'
  | 'THIS_YEAR'
  | 'CUSTOM';

export type PeriodGroup = 'ALL' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'CUSTOM';

const PERIOD_OPTIONS: Record<'DAYS' | 'WEEKS' | 'MONTHS', Array<{ id: PeriodPreset; label: string }>> = {
  DAYS: [
    { id: 'TODAY', label: 'Today' },
    { id: 'YESTERDAY', label: 'Yesterday' },
    { id: 'DAYS_7', label: 'Last 7 Days' },
    { id: 'DAYS_30', label: 'Last 30 Days' },
  ],
  WEEKS: [
    { id: 'THIS_WEEK', label: 'This Week' },
    { id: 'WEEKS_4', label: 'Last 4 Weeks' },
    { id: 'WEEKS_12', label: 'Last 12 Weeks' },
  ],
  MONTHS: [
    { id: 'THIS_MONTH', label: 'This Month' },
    { id: 'MONTHS_3', label: 'Last 3 Months' },
    { id: 'MONTHS_6', label: 'Last 6 Months' },
    { id: 'THIS_YEAR', label: 'This Year' },
  ],
};

export function getPeriodGroup(preset: PeriodPreset): PeriodGroup {
  if (preset === 'ALL') return 'ALL';
  if (preset === 'CUSTOM') return 'CUSTOM';
  if (['TODAY', 'YESTERDAY', 'DAYS_7', 'DAYS_30'].includes(preset)) return 'DAYS';
  if (['THIS_WEEK', 'WEEKS_4', 'WEEKS_12'].includes(preset)) return 'WEEKS';
  return 'MONTHS';
}

export function computePresetDateRange(preset: PeriodPreset): { startDate: string; endDate: string } {
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().split('T')[0];
  const todayStr = fmt(now);

  if (preset === 'ALL' || preset === 'CUSTOM') {
    return { startDate: '', endDate: '' };
  }

  const start = new Date(now);
  const end = new Date(now);

  switch (preset) {
    case 'TODAY':
      return { startDate: todayStr, endDate: todayStr };
    case 'YESTERDAY':
      start.setDate(start.getDate() - 1);
      return { startDate: fmt(start), endDate: fmt(start) };
    case 'DAYS_7':
      start.setDate(start.getDate() - 6);
      return { startDate: fmt(start), endDate: todayStr };
    case 'DAYS_30':
      start.setDate(start.getDate() - 29);
      return { startDate: fmt(start), endDate: todayStr };
    case 'THIS_WEEK': {
      const day = start.getDay();
      start.setDate(start.getDate() - day + (day === 0 ? -6 : 1));
      return { startDate: fmt(start), endDate: todayStr };
    }
    case 'WEEKS_4':
      start.setDate(start.getDate() - 27);
      return { startDate: fmt(start), endDate: todayStr };
    case 'WEEKS_12':
      start.setDate(start.getDate() - 83);
      return { startDate: fmt(start), endDate: todayStr };
    case 'THIS_MONTH':
      start.setDate(1);
      return { startDate: fmt(start), endDate: todayStr };
    case 'MONTHS_3':
      start.setMonth(start.getMonth() - 3);
      return { startDate: fmt(start), endDate: todayStr };
    case 'MONTHS_6':
      start.setMonth(start.getMonth() - 6);
      return { startDate: fmt(start), endDate: todayStr };
    case 'THIS_YEAR':
      start.setMonth(0, 1);
      return { startDate: fmt(start), endDate: todayStr };
  }
  return { startDate: '', endDate: fmt(end) };
}

interface PeriodFilterBarProps {
  period: PeriodPreset;
  startDate: string;
  endDate: string;
  onChange: (next: { period: PeriodPreset; startDate: string; endDate: string }) => void;
  allowAll?: boolean;
  allowCustom?: boolean;
}

export function PeriodFilterBar({
  period,
  startDate,
  endDate,
  onChange,
  allowAll = true,
  allowCustom = true,
}: PeriodFilterBarProps) {
  const activeGroup = getPeriodGroup(period);

  const handleGroupClick = (group: PeriodGroup) => {
    if (group === 'ALL') {
      onChange({ period: 'ALL', startDate: '', endDate: '' });
      return;
    }
    if (group === 'CUSTOM') {
      const fallback = computePresetDateRange('THIS_MONTH');
      onChange({
        period: 'CUSTOM',
        startDate: startDate || fallback.startDate,
        endDate: endDate || fallback.endDate,
      });
      return;
    }
    const defaultPreset = PERIOD_OPTIONS[group][0].id;
    const range = computePresetDateRange(defaultPreset);
    onChange({ period: defaultPreset, startDate: range.startDate, endDate: range.endDate });
  };

  const handlePresetClick = (preset: PeriodPreset) => {
    const range = computePresetDateRange(preset);
    onChange({ period: preset, startDate: range.startDate, endDate: range.endDate });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center mr-1">
        <Calendar className="w-3.5 h-3.5 mr-1 text-emerald-400" />
        Period:
      </span>

      {/* Primary Period Category Selector: All / Days / Weeks / Months / Custom */}
      <div className="inline-flex bg-slate-950 border border-slate-800 rounded-xl p-0.5">
        {allowAll && (
          <button
            type="button"
            onClick={() => handleGroupClick('ALL')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
              activeGroup === 'ALL' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            All
          </button>
        )}
        {(['DAYS', 'WEEKS', 'MONTHS', ...(allowCustom ? (['CUSTOM'] as const) : [])] as const).map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => handleGroupClick(g)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition capitalize ${
              activeGroup === g ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {g.toLowerCase()}
          </button>
        ))}
      </div>

      {/* Sub-presets for Days / Weeks / Months */}
      {(activeGroup === 'DAYS' || activeGroup === 'WEEKS' || activeGroup === 'MONTHS') && (
        <div className="flex flex-wrap items-center gap-1">
          {PERIOD_OPTIONS[activeGroup].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handlePresetClick(opt.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                period === opt.id
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Custom Date Inputs */}
      {activeGroup === 'CUSTOM' && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => onChange({ period: 'CUSTOM', startDate: e.target.value, endDate })}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-emerald-500"
          />
          <span className="text-slate-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onChange({ period: 'CUSTOM', startDate, endDate: e.target.value })}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
      )}
    </div>
  );
}
