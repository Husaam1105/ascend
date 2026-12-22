import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, Overlay } from '../components/ui';
import { backupName, countRecords, DataError, downloadText, makeBackup, parseBackup } from '../store/persistence';
import { getData, useStore } from '../store/store';
import type { AppState } from '../types/domain';

/** Validates and previews a backup. Nothing changes until the person confirms. */
export function ImportBackup({ onApply }: { onApply: (s: AppState) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [found, setFound] = useState<{ state: AppState; exportedAt: string } | null>(null);
  const recovering = useStore((s) => !!s.recovery);
  const read = async (f: File | undefined) => {
    setError('');
    if (!f) return;
    try { setFound(parseBackup(await f.text())); } catch (e) { setError(`${e instanceof DataError ? e.message : 'The file could not be read.'} Your current data has not changed.`); }
    if (input.current) input.current.value = '';
  };
  const current = countRecords(getData());
  return (
    <div>
      <input ref={input} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Backup file" onChange={(e) => void read(e.target.files?.[0])} />
      <Button onClick={() => input.current?.click()}><Upload aria-hidden className="size-4" />Restore from a backup file</Button>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <Overlay open={!!found} onClose={() => setFound(null)} title="Replace your data with this backup?" description={found?.exportedAt ? `Exported ${new Date(found.exportedAt).toLocaleString()}` : undefined}
        footer={<><Button onClick={() => setFound(null)}>Cancel</Button>{!recovering && <Button onClick={() => downloadText(backupName(), makeBackup(getData()))}>Back up current data</Button>}<Button variant="primary" onClick={() => { if (found) onApply(found.state); setFound(null); }}>Replace data</Button></>}>
        {found && (
          <table className="w-full text-left text-sm tabular-nums">
            <thead><tr><th className="py-1.5 font-medium">Records</th>{!recovering && <th className="py-1.5 text-right font-medium">Now</th>}<th className="py-1.5 text-right font-medium">In backup</th></tr></thead>
            <tbody>{countRecords(found.state).map(([k, n], i) => <tr key={k} className="border-t border-line"><td className="py-1.5">{k}</td>{!recovering && <td className="text-right text-muted">{current[i][1]}</td>}<td className="text-right font-medium">{n}</td></tr>)}</tbody>
          </table>
        )}
      </Overlay>
    </div>
  );
}
