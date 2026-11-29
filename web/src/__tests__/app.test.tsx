// Smoke tests: render the app on generated data and exercise the main interactions.
// Run:  VOL_TEST_DATA=/path/to/json/folder npm test     (folder produced by engine/export_json.py)
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Recharts' ResponsiveContainer needs a layout engine; give it a fixed size under jsdom.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<any>('recharts');
  return { ...actual, ResponsiveContainer: ({ children }: any) => React.cloneElement(children, { width: 800, height: 300 }) };
});

import App from '../App';

const DIR = process.env.VOL_TEST_DATA ?? path.resolve(__dirname, '../../public/data');
let generatedUtc: string | null = null;     // lets a test pretend new data was generated
let surfaceOverride: any = null;

beforeEach(() => {
  generatedUtc = null;
  surfaceOverride = null;
  (globalThis as any).fetch = async (url: string) => {
    const name = String(url).split('/').pop()!.split('?')[0];
    if (name === 'surface.json' && surfaceOverride === 'missing') return { ok: false, status: 404, json: async () => ({}) };
    if (name === 'surface.json' && surfaceOverride) return { ok: true, status: 200, json: async () => surfaceOverride };
    const data = JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8'));
    if (name === 'meta.json' && generatedUtc) data.generatedUtc = generatedUtc;
    return { ok: true, status: 200, json: async () => data };
  };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as any;
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const open = async (hash: string, heading: string) => {
  window.location.hash = hash;
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: heading });
};
const noBrokenText = () => expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined|null|\{low\}|\{high\}|\$\$/);

describe('header and navigation', () => {
  it('title band, analysis tabs, date, window toggle', async () => {
    await open('#/', 'Overview');
    expect(document.querySelector('.brand')?.textContent).toBe('Volatility Dashboard');
    const tabs = Array.from(document.querySelectorAll('.tab')).map((t) => t.textContent);
    expect(tabs).toEqual(['1Overview', '2Key indicators', '3Regime', '4Premium', '5Context', '6Surface', '?Help']);
    expect(document.querySelector('.asof')?.textContent).toMatch(/Data as of \d+ \w+ \d{4}/);
    expect(document.querySelector('.tab.on')?.textContent).toContain('Overview');
  });

  it('next / previous links move through the pages in order', async () => {
    await open('#/indicators', 'Key indicators');
    fireEvent.click(document.querySelector('.pn-next')!);
    await waitFor(() => expect(window.location.hash).toBe('#/regime'));
    await screen.findByRole('heading', { level: 1, name: 'Regime' });
    expect(document.querySelector('.pn-prev')?.getAttribute('href')).toBe('#/indicators');
    expect(document.querySelector('.pn-next')?.getAttribute('href')).toBe('#/premium');
  });

  it('every analysis page opens with a "why" box linking to Help', async () => {
    for (const [hash, h1, why] of [['#/indicators', 'Key indicators', 'Why these four indicators?'], ['#/regime', 'Regime', 'Why know the regime?'],
      ['#/premium', 'Premium', 'Why compare implied and realized volatility?'], ['#/context', 'Context', 'Why rank every metric against its history?']]) {
      cleanup();
      await open(hash, h1);
      expect(screen.getByRole('heading', { level: 2, name: why })).toBeTruthy();
      expect(document.querySelector('.intro-link')?.getAttribute('href')).toMatch(/^#\/help\//);
    }
  });
});

describe('overview page', () => {
  it('summarizes the existing market readings and spot/vol correlations', async () => {
    await open('#/', 'Overview');
    expect(document.querySelectorAll('.overview-card').length).toBe(6);
    expect(document.querySelector('.overview-signals')?.textContent).toMatch(/VIX.*Curve spread.*SKEW.*VVIX.*Premium/);
    expect(document.querySelector('.overview-signals')?.textContent).not.toContain('VRP');
    expect(document.querySelector('.overview-correlation')?.textContent).toMatch(/20d.*60d/);
    expect(document.querySelector('.overview-correlation')?.textContent).toContain('VIX daily percentage changes');
    expect(document.querySelector('a[href="#/indicators"]')).toBeTruthy();
    noBrokenText();
  });
});

describe('surface page', () => {
  it('keeps the rest of the dashboard available when no surface export exists', async () => {
    surfaceOverride = 'missing';
    await open('#/surface', 'Surface');
    expect(screen.getByRole('heading', { name: 'Surface data unavailable' })).toBeTruthy();
    expect(document.body.textContent).toContain('Single-day snapshot only');
  });

  it('renders the stacked surface and smile and syncs tenor selection from the mesh', async () => {
    const grid = [0.94, 0.96, 0.98, 1, 1.02, 1.04, 1.06];
    const calls = [28, 25, 22, 20, 19, 20, 22];
    const puts = [30, 27, 24, 21, 20, 21, 23];
    surfaceOverride = {
      available: true,
      symbol: 'SPY',
      spot: 500,
      snapshotDate: '2026-11-27',
      snapshotTimestamp: '2026-11-27T21:00:00Z',
      moneynessConvention: 'K/S = strike divided by spot; 1.00 is ATM.',
      moneynessGrid: grid,
      tenors: [
        { label: '1w', targetDte: 7, expiration: '2026-12-05', dte: 8 },
        { label: '1m', targetDte: 30, expiration: '2026-12-28', dte: 31 },
      ],
      ivPct: [calls, puts],
      smiles: [
        { label: '1w', targetDte: 7, expiration: '2026-12-05', dte: 8, callIvPct: calls, putIvPct: puts },
        { label: '1m', targetDte: 30, expiration: '2026-12-28', dte: 31, callIvPct: puts, putIvPct: calls },
      ],
    };

    await open('#/surface', 'Surface');

    const cell = document.querySelector('.surface-cell[data-tenor-index="1"]')!;
    expect(cell).toBeTruthy();
    fireEvent.mouseEnter(cell);
    expect(document.querySelector('.surface-hover')?.textContent).toContain('K/S');
    fireEvent.click(cell);
    expect((screen.getByRole('combobox', { name: 'Smile tenor' }) as HTMLSelectElement).value).toBe('1');
    expect(screen.getByRole('heading', { level: 2, name: /Smile.*1m.*31 DTE/ })).toBeTruthy();
    expect(document.querySelectorAll('.recharts-line').length).toBe(2);
    expect(screen.getByText('Call IV')).toBeTruthy();
    expect(screen.getByText('Put IV')).toBeTruthy();
  });
});

describe('key indicators page', () => {
  it('one wide card per indicator: info, neutral verdict, chart, where to read more', async () => {
    await open('#/indicators', 'Key indicators');
    const rows = document.querySelectorAll('.krow');
    expect(rows.length).toBe(4);
    rows.forEach((r) => {
      expect(r.querySelector('.chip')?.textContent).toMatch(/^(High|Normal|Low|Contango|Backwardation)$/);
      expect(r.querySelector('.what')).toBeTruthy();
      expect(r.querySelector('.why')?.textContent).toMatch(/^Why it is here\./);
      expect(r.querySelector('.rowlink')?.getAttribute('href')).toMatch(/^#\//);
      expect(r.querySelector('svg.recharts-surface')).toBeTruthy();
    });
    noBrokenText();
  });

  it('history range and reference window controls work', async () => {
    await open('#/indicators', 'Key indicators');
    const oneMonth = screen.getByRole('button', { name: '1M' });
    fireEvent.click(oneMonth);
    expect(oneMonth.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '5y' }));
    expect(document.querySelector('.krow')?.textContent).toMatch(/5 years/);
  });
});

describe('regime page', () => {
  it('two blocks only (reading + today\'s curve), no spread-over-time chart, four curve points', async () => {
    await open('#/regime', 'Regime');
    expect(document.querySelector('.regime-card')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Spread VIX3M . VIX over time/);
    expect(document.body.textContent).not.toMatch(/VIX1D/);
    const text = document.body.textContent ?? '';
    for (const label of ['VIX9D · 9d', 'VIX · 30d', 'VIX3M · 3m', 'VIX6M · 6m']) expect(text).toContain(label);
    expect(document.querySelector('.regime-card .reading')?.textContent).toMatch(/In plain terms/);
    noBrokenText();
  });

  it('past-inversion comparison is optional and toggles', async () => {
    await open('#/regime', 'Regime');
    const pills = document.querySelectorAll('.pill');
    expect(pills.length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.pill[aria-pressed="true"]').length).toBe(0);
    fireEvent.click(pills[0]);
    expect(pills[0].getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(pills[0]);
    expect(pills[0].getAttribute('aria-pressed')).toBe('false');
  });
});

describe('premium page', () => {
  it('shows the formula with today\'s numbers and links to Help for volatility points', async () => {
    await open('#/premium', 'Premium');
    const vals = Array.from(document.querySelectorAll('.eq-val')).map((v) => v.textContent ?? '');
    expect(vals.length).toBe(3);
    expect(vals[0]).toMatch(/%$/); expect(vals[1]).toMatch(/%$/); expect(vals[2]).toMatch(/pts$/);
    expect(document.querySelector('.formula-card .katex')).toBeTruthy();
    expect(document.querySelector('a[href="#/help/units"]')).toBeTruthy();
    expect(document.querySelector('.verdict-card .chip')?.textContent).toMatch(/Cheap|Normal|Expensive/);
    noBrokenText();
  });

  it('realized premium is optional; range buttons work', async () => {
    await open('#/premium', 'Premium');
    const box = screen.getByRole('checkbox') as HTMLInputElement;
    fireEvent.click(box);
    expect(box.checked).toBe(true);
    const fiveY = screen.getByRole('button', { name: '5Y' });
    fireEvent.click(fiveY);
    expect(fiveY.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('context page', () => {
  it('six rows; a metric in the URL is highlighted and scrolled to', async () => {
    await open('#/context/SKEW', 'Context');
    expect(document.querySelectorAll('tbody tr').length).toBe(6);
    const focused = document.querySelector('tr.focus');
    expect(focused?.textContent).toMatch(/SKEW/);
    expect((focused!.scrollIntoView as any).mock.calls.length).toBeGreaterThan(0);
    expect(document.querySelector('.pn-next')?.getAttribute('href')).toBe('#/surface');
  });
});

describe('help page', () => {
  it('renders every section with formulas and fills the thresholds', async () => {
    await open('#/help/skew', 'Help');
    expect(document.querySelectorAll('.learn-section').length).toBe(15);
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(25);
    expect(document.querySelectorAll('.tex-block').length).toBeGreaterThan(12);
    expect(document.querySelectorAll('.katex-error').length).toBe(0);      // every formula parses
    expect((document.getElementById('help-skew')!.scrollIntoView as any).mock.calls.length).toBeGreaterThan(0);
    expect(document.body.textContent).toMatch(/Below the 20th = low/);
    expect(document.body.textContent).toContain('Spot/vol correlation');
    expect(document.body.textContent).toContain('Single-day volatility surface');
    noBrokenText();
  });
});

describe('"?" popovers', () => {
  it('open on click, link to Help, close on Escape', async () => {
    await open('#/indicators', 'Key indicators');
    const btn = document.querySelector('.krow .info-btn') as HTMLElement;
    fireEvent.click(btn);
    const pop = document.querySelector('.popover.open')!;
    expect(pop.querySelector('a')?.getAttribute('href')).toMatch(/^#\/help\//);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(document.querySelector('.popover.open')).toBeNull());
  });
});

describe('automatic refresh', () => {
  it('reloads the data when meta.json reports a new generation time', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await open('#/indicators', 'Key indicators');
    const before = document.querySelector('.datebar')?.textContent ?? '';
    generatedUtc = '2099-01-01 00:00 UTC';
    await act(async () => { vi.advanceTimersByTime(5 * 60 * 1000 + 10); });
    await waitFor(() => expect(document.querySelector('.datebar')?.textContent).toMatch(/2099-01-01 00:00 UTC/));
    expect(before).not.toMatch(/2099/);
  });
});
