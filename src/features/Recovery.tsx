import { useState } from 'react';
import { Button, Confirm } from '../components/ui';
import { fmtFull, localDate } from '../lib/dates';
import { downloadText } from '../store/persistence';
import { recoverWith, useStore } from '../store/store';
import { ImportBackup } from './ImportBackup';

export function Recovery() {
  const r = useStore((s) => s.recovery);
  const [fresh, setFresh] = useState(false);
  if (!r) return null;
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <h1 className="text-2xl font-semibold">Your saved data could not be opened</h1>
      <p className="mt-3 text-muted">{r.message} Nothing has been deleted or overwritten. Download the original first, then choose how to continue.</p>
      <div className="mt-8 space-y-6">
        <section><h2 className="text-lg font-semibold">1. Keep a copy of the original</h2><p className="mb-3 mt-1 text-sm text-muted">It may still be repairable.</p><Button onClick={() => downloadText('ascend-damaged-data.json', r.raw)}>Download original data</Button></section>
        <section><h2 className="text-lg font-semibold">2. Choose how to continue</h2>
          {r.snapshot && <div className="mt-3"><Button variant="primary" onClick={() => recoverWith(r.snapshot)}>Restore the last good copy</Button><p className="mt-1.5 text-sm text-muted">Saved {fmtFull(localDate(new Date(r.snapshot.updatedAt)))}. Later changes are not included.</p></div>}
          <div className="mt-4"><ImportBackup onApply={recoverWith} /></div>
          <div className="mt-4"><Button variant="danger" onClick={() => setFresh(true)}>Start with empty data</Button></div>
        </section>
      </div>
      <Confirm open={fresh} onClose={() => setFresh(false)} onConfirm={() => recoverWith(null)} title="Start with empty data?" confirmLabel="Start empty" danger><p>Ascend will open with no progress. The damaged data is set aside in this browser, but download it first if you have not.</p></Confirm>
    </main>
  );
}
