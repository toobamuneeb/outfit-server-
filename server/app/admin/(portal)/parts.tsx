import Link from 'next/link';
import type { ReactNode } from 'react';
import { type AiUsage, PAGE_SIZE, type UserRow } from '@/lib/admin/data';

const number = new Intl.NumberFormat('en');
export const count = (value: number) => number.format(value);

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
});
export const date = (value: string | null) => (value ? dateFormat.format(new Date(value)) : '–');
export const dateTime = (value: string | null) => (value ? timeFormat.format(new Date(value)) : '–');

export const pageNumber = (value?: string) => Math.min(Math.max(Math.trunc(Number(value)) || 1, 1), 100_000);

export function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>{count(value)}</dd>
      {note && <dd className="note">{note}</dd>}
    </div>
  );
}

export function Plan({ user }: { user: Pick<UserRow, 'premium' | 'blocked'> }) {
  return (
    <>
      <span className={user.premium ? 'tag solid' : 'tag'}>{user.premium ? 'Premium' : 'Free'}</span>
      {user.blocked && <span className="tag bad">Blocked</span>}
    </>
  );
}

// The first, last and nearby pages, with null where pages are skipped: 1 … 4 5 6 … 12
function pageList(page: number, pages: number): (number | null)[] {
  const wanted = new Set([1, pages, page - 1, page, page + 1].filter(n => n >= 1 && n <= pages));
  // Fill a gap of one page instead of showing "…" for it.
  if (wanted.has(3)) wanted.add(2);
  if (wanted.has(pages - 2)) wanted.add(pages - 1);
  const sorted = [...wanted].sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i > 0 && n - sorted[i - 1] > 1 ? [null, n] : [n]));
}

export function Pager({ page, total, href }: { page: number; total: number; href: (page: number) => string }) {
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  if (pages === 1 && page === 1) return null;
  const first = Math.min((page - 1) * PAGE_SIZE + 1, total);
  const last = Math.min(page * PAGE_SIZE, total);
  return (
    <nav className="pager" aria-label="Pages">
      <span className="muted">
        {page > pages ? 'Past the last page' : `Showing ${count(first)}–${count(last)} of ${count(total)}`}
      </span>
      <div className="pages">
        {page > 1
          ? <Link href={href(Math.min(page - 1, pages))} aria-label="Previous page">‹ Prev</Link>
          : <span className="off">‹ Prev</span>}
        {pageList(Math.min(page, pages), pages).map((n, i) => n === null
          ? <span key={`gap${i}`} className="gap">…</span>
          : <Link key={n} href={href(n)} aria-current={n === page ? 'page' : undefined}>{count(n)}</Link>)}
        {page < pages
          ? <Link href={href(page + 1)} aria-label="Next page">Next ›</Link>
          : <span className="off">Next ›</span>}
      </div>
    </nav>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="table">{children}</div>;
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** One bar per day. Values show on hover or focus, and in the table below. */
export function DailyChart({ daily }: { daily: AiUsage['daily'] }) {
  const max = Math.max(...daily.map(day => day.count));
  if (!max) return <p className="empty">No AI requests in this period.</p>;
  const label = (day: string) => dayFormat.format(new Date(day));
  return (
    <figure className="chart">
      <div className="plot">
        <span className="max">{count(max)}</span>
        {daily.map((day, index) => (
          <div
            key={day.day}
            className={index > daily.length / 2 ? 'column late' : 'column'}
            tabIndex={0}
            role="img"
            aria-label={`${label(day.day)}: ${count(day.count)} AI requests`}
          >
            <i style={{ height: `${(day.count / max) * 100}%` }} />
            <b>{label(day.day)}<br />{count(day.count)} requests</b>
          </div>
        ))}
      </div>
      <div className="axis">
        <span>{label(daily[0].day)}</span>
        <span>{label(daily[daily.length - 1].day)}</span>
      </div>
      <details>
        <summary>Show as table</summary>
        <TableWrap>
          <table>
            <thead><tr><th>Day</th><th className="num">AI requests</th></tr></thead>
            <tbody>
              {[...daily].reverse().map(day => (
                <tr key={day.day}><td>{date(day.day)}</td><td className="num">{count(day.count)}</td></tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </details>
    </figure>
  );
}

const FEATURES: Record<string, string> = {
  getTodaysEdit: 'Today’s Edit',
  generateOutfit: 'I need an outfit',
  generateModelShot: 'See it on a model',
  generateTravelCapsule: 'Travel Capsule',
  recreateLook: 'Recreate a Look',
  analyzeStyleDNA: 'Style DNA',
  analyzeWardrobeGaps: 'Wardrobe gaps',
  analyzeWardrobePhoto: 'Single photo upload',
  scanWardrobePhoto: 'Rack photo scan',
  scanWardrobeVideo: 'Closet video scan',
  searchWardrobeItem: 'Web search for a piece',
  lookupProductByUrl: 'Add from a link',
  evaluatePotentialPurchase: 'Test before you buy',
  suggestDeclutter: 'Declutter',
  transcribeAudio: 'Voice input',
};

export function FeatureTable({ features }: { features: AiUsage['features'] }) {
  if (!features.length) return <p className="empty">No feature counts yet. They start once this server version is live.</p>;
  return (
    <TableWrap>
      <table>
        <thead><tr><th>Feature</th><th className="num">Requests</th></tr></thead>
        <tbody>
          {features.map(feature => (
            <tr key={feature.name}>
              <td>{FEATURES[feature.name] ?? feature.name}</td>
              <td className="num">{count(feature.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}
