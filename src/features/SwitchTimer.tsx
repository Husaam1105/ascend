import { useNavigate } from 'react-router-dom';
import { Button, Overlay } from '../components/ui';
import { useData, useNow } from '../lib/hooks';
import { fmtMinutes } from '../lib/dates';
import { remaining } from '../lib/timer';
import { switchTimer } from '../store/actions';
import { selectTaskMap } from '../store/selectors';
import { useStore } from '../store/store';

/** Shown when a task is started while the timer is running for something else. */
export function SwitchTimer() {
  const id = useStore((x) => x.pendingStart);
  const s = useData();
  const now = useNow(!!id);
  const nav = useNavigate();
  const t = s.timer, next = selectTaskMap(s).get(id ?? '');
  const close = () => useStore.setState({ pendingStart: null });
  if (!id || !t || !next) return null;
  const spent = Math.max(0, t.durationSeconds - remaining(t, now));
  const old = t.track === 'sat' ? 'SAT practice' : (selectTaskMap(s).get(t.taskId ?? '')?.title ?? 'Technical study');
  return (
    <Overlay open onClose={close} title="The timer is already running" footer={<><Button onClick={() => { close(); nav('/?timer=1'); }}>Keep the current timer</Button><Button variant="primary" onClick={() => { switchTimer(next); close(); nav('/?timer=1'); }}>Log it and switch</Button></>}>
      <p>You have spent {spent < 60 ? 'less than a minute' : fmtMinutes(Math.floor(spent / 60))} on <strong className="font-semibold">{old}</strong>.</p>
      <p className="mt-2">Switching logs that time there, then starts a new session for <strong className="font-semibold">{next.title}</strong>.</p>
    </Overlay>
  );
}
