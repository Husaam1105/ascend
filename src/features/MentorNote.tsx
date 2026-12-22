import { X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IconButton } from '../components/ui';
import { useData } from '../lib/hooks';
import { getPref, setPref } from '../lib/prefs';

/** Last week's priorities, repeated where the student will see them this week. */
export function MentorNote({ week, dismissible }: { week: number; dismissible?: boolean }) {
  const s = useData();
  const [hidden, setHidden] = useState(() => getPref('mentor-note'));
  const r = [...s.reviews].reverse().find((x) => x.weekNumber === week - 1 && (x.priorities.trim() || x.feedback.trim()));
  if (!r || (dismissible && hidden === r.id)) return null;
  const who = s.profile.mentorName || 'your mentor';
  return (
    <section aria-label={`From ${who}`} className="rounded-lg border border-line bg-surface px-5 pb-2 pt-4">
      <div className="flex items-start justify-between gap-4"><h2 className="mb-2 rounded-sm bg-accent-soft px-2 py-0.5 text-sm font-semibold">From {who}</h2>{dismissible && <IconButton label="Hide this note" className="-mr-2 -mt-1.5" onClick={() => { setPref('mentor-note', r.id); setHidden(r.id); }}><X className="size-4" /></IconButton>}</div>
      <p className="max-w-prose whitespace-pre-line">{r.priorities.trim() || r.feedback.trim()}</p>
      <Link className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent sm:min-h-9" to={`/progress/reviews?week=${r.weekNumber}`}>Open the week {r.weekNumber} review</Link>
    </section>
  );
}
