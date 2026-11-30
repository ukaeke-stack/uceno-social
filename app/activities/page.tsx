'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarDays, Coins, RefreshCw, Users } from 'lucide-react';

type EventItem = {
  id: string;
  title: string;
  description?: string;
  startsAt: string;
  endsAt: string;
  activityType: string;
  locationLabel: string;
  goingCount: number;
  myAttendance?: 'going' | 'interested' | 'cancelled' | null;
};

type Wallet = { earnedBalance: number | string; purchasedBalance: number | string };
type World = { id: string; slug: string; name: string; description: string; visibility: string; region: string; maxPlayers: number; membershipRole: string; isOwner: boolean };

const panel: React.CSSProperties = { background: '#fff', border: '1px solid #e7eaf0', borderRadius: 18, padding: 18 };
const muted: React.CSSProperties = { color: '#667085' };
const button: React.CSSProperties = { border: 0, borderRadius: 10, padding: '10px 13px', background: '#242a43', color: '#fff', fontWeight: 650, cursor: 'pointer' };

export default function ActivitiesPage() {
  const [worldId, setWorldId] = useState('');
  const [events, setEvents] = useState<EventItem[]>([]);
  const [worlds, setWorlds] = useState<World[]>([]);
  const [worldsLoading, setWorldsLoading] = useState(true);
  const [worldsError, setWorldsError] = useState('');
  const [canHost, setCanHost] = useState(false);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventStartsAt, setEventStartsAt] = useState('');
  const [eventEndsAt, setEventEndsAt] = useState('');
  const [eventCapacity, setEventCapacity] = useState('');
  const [eventType, setEventType] = useState('social');
  const [eventLocation, setEventLocation] = useState('Main Plaza');
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(false);
  const [walletLoading, setWalletLoading] = useState(true);
  const [error, setError] = useState('');
  const [walletError, setWalletError] = useState('');
  const [notice, setNotice] = useState('');

  const loadWallet = useCallback(async () => {
    setWalletLoading(true);
    setWalletError('');
    try {
      const response = await fetch('/api/credits', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Wallet could not be loaded.');
      setWallet(data.wallet || null);
    } catch (e) {
      setWalletError(e instanceof Error ? e.message : 'Wallet could not be loaded.');
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const loadEvents = useCallback(async (id: string) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      setError('Enter a valid world ID to load its published events.');
      setEvents([]);
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/world-events?worldId=' + encodeURIComponent(id), { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Events could not be loaded.');
      setEvents(Array.isArray(data.events) ? data.events : []);
      setCanHost(data.canHost === true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Events could not be loaded.');
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallet();
    let active = true;
    async function discoverWorlds() {
      setWorldsLoading(true);
      setWorldsError('');
      try {
        const response = await fetch('/api/worlds', { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Worlds could not be loaded.');
        const available: World[] = Array.isArray(data.worlds) ? data.worlds : [];
        if (!active) return;
        setWorlds(available);
        const requested = new URLSearchParams(window.location.search).get('worldId') || '';
        const selected = available.find(world => world.id === requested) || available[0];
        if (selected) {
          setWorldId(selected.id);
          void loadEvents(selected.id);
        } else {
          setWorldId('');
          setEvents([]);
        }
      } catch (e) {
        if (active) setWorldsError(e instanceof Error ? e.message : 'Worlds could not be loaded.');
      } finally {
        if (active) setWorldsLoading(false);
      }
    }
    void discoverWorlds();
    return () => { active = false; };
  }, [loadWallet, loadEvents]);

  async function createEvent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!worldId) return;
    setCreatingEvent(true);
    setNotice('');
    try {
      const response = await fetch('/api/world-events', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          worldId,
          title: eventTitle.trim(),
          description: eventDescription.trim(),
          startsAt: new Date(eventStartsAt).toISOString(),
          endsAt: new Date(eventEndsAt).toISOString(),
          capacity: eventCapacity ? Number(eventCapacity) : null,
          activityType: eventType,
          locationLabel: eventLocation.trim()
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Event could not be published.');
      setEventTitle('');
      setEventDescription('');
      setEventCapacity('');
      setNotice('Event published.');
      await loadEvents(worldId);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Event could not be published.');
    } finally {
      setCreatingEvent(false);
    }
  }

  async function updateAttendance(eventId: string, attendanceStatus: 'going' | 'interested' | 'cancelled') {
    setNotice('');
    try {
      const response = await fetch('/api/world-events/' + encodeURIComponent(eventId) + '/attendance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ attendanceStatus })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Your RSVP could not be saved.');
      setEvents(current => current.map(event => event.id === eventId
        ? { ...event, myAttendance: data.attendance?.attendanceStatus || attendanceStatus,
            goingCount: Math.max(0, event.goingCount + (attendanceStatus === 'going' && event.myAttendance !== 'going' ? 1 : attendanceStatus !== 'going' && event.myAttendance === 'going' ? -1 : 0)) }
        : event));
      setNotice(attendanceStatus === 'cancelled' ? 'Your RSVP was cancelled.' : 'Your RSVP was saved.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Your RSVP could not be saved.');
    }
  }

  return (
    <main style={{ minHeight: '100dvh', background: '#f5f6fa', color: '#182033', padding: '24px 16px 48px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#4f46e5', textDecoration: 'none', fontWeight: 650 }}><ArrowLeft size={17}/> Back to UCENO</Link>
        <header style={{ margin: '22px 0 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: '#6658d3', fontWeight: 700, fontSize: 13, letterSpacing: '.08em', textTransform: 'uppercase' }}><CalendarDays size={17}/> UCENO activities</div>
          <h1 style={{ fontSize: 'clamp(30px, 6vw, 42px)', letterSpacing: '-.04em', margin: '9px 0' }}>Meet, participate, earn.</h1>
          <p style={{ ...muted, lineHeight: 1.6, maxWidth: 650, margin: 0 }}>One place for virtual-world events and your UCENO credit balances. Treasure hunts and in-world missions run through the connected Unity world client.</p>
        </header>

        <section style={{ ...panel, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 700 }}><Coins size={18}/> Your credits</div>
          {walletLoading ? <p style={muted}>Loading wallet…</p> : walletError ? <p role="alert" style={{ color: '#b42318' }}>{walletError}</p> : wallet ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12, marginTop: 14 }}>
              <div style={{ background: '#f5f3ff', borderRadius: 13, padding: 15 }}><span style={muted}>Earned Credits</span><div style={{ fontSize: 27, fontWeight: 750 }}>{Number(wallet.earnedBalance || 0).toLocaleString()}</div></div>
              <div style={{ background: '#f8fafc', borderRadius: 13, padding: 15 }}><span style={muted}>Purchased Credits</span><div style={{ fontSize: 27, fontWeight: 750 }}>{Number(wallet.purchasedBalance || 0).toLocaleString()}</div></div>
            </div>
          ) : <p style={muted}>No wallet data is available.</p>}
          <button onClick={() => void loadWallet()} disabled={walletLoading} style={{ ...button, marginTop: 13, background: '#eef0f7', color: '#343b53' }}><RefreshCw size={14} style={{ verticalAlign: 'middle', marginRight: 6 }}/>Refresh wallet</button>
        </section>

        <section style={panel}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 700, marginBottom: 8 }}><Users size={18}/> World events</div>
          <p style={{ ...muted, lineHeight: 1.55, marginTop: 0 }}>Choose one of your published worlds. UCENO only lists public worlds and private or unlisted worlds you own or are authorized to enter.</p>
          {worldsLoading ? <p style={muted}>Finding worlds you can access…</p> : worldsError ? <p role="alert" style={{ color: '#b42318' }}>{worldsError}</p> : worlds.length ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <label htmlFor="activity-world" style={{ fontSize: 13, fontWeight: 650 }}>Your world</label>
              <select id="activity-world" value={worldId} onChange={e => { setWorldId(e.target.value); void loadEvents(e.target.value); }} style={{ width: '100%', minWidth: 0, border: '1px solid #d0d5dd', borderRadius: 10, padding: '11px 12px', font: 'inherit', background: '#fff' }}>
                {worlds.map(world => <option key={world.id} value={world.id}>{world.name}{world.isOwner ? ' · Owner' : ''}</option>)}
              </select>
              {worlds.find(world => world.id === worldId)?.description ? <p style={{ ...muted, margin: 0, fontSize: 13 }}>{worlds.find(world => world.id === worldId)?.description}</p> : null}
            </div>
          ) : <p style={muted}>No published worlds are currently available to this account.</p>}
          {canHost && worldId ? (
            <details style={{ border: '1px solid #e7eaf0', borderRadius: 14, padding: 14, marginTop: 16 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Host an event in this world</summary>
              <form onSubmit={createEvent} style={{ display: 'grid', gap: 10, marginTop: 14 }}>
                <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 650 }}>Event title
                  <input required minLength={3} maxLength={140} value={eventTitle} onChange={e => setEventTitle(e.target.value)} style={{ border: '1px solid #d0d5dd', borderRadius: 9, padding: 10, font: 'inherit' }}/>
                </label>
                <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 650 }}>Description
                  <textarea maxLength={4000} value={eventDescription} onChange={e => setEventDescription(e.target.value)} rows={3} style={{ border: '1px solid #d0d5dd', borderRadius: 9, padding: 10, font: 'inherit', resize: 'vertical' }}/>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 10 }}>
                  <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 650 }}>Starts
                    <input required type="datetime-local" value={eventStartsAt} onChange={e => setEventStartsAt(e.target.value)} style={{ minWidth: 0, border: '1px solid #d0d5dd', borderRadius: 9, padding: 10, font: 'inherit' }}/>
                  </label>
                  <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 650 }}>Ends
                    <input required type="datetime-local" value={eventEndsAt} onChange={e => setEventEndsAt(e.target.value)} style={{ minWidth: 0, border: '1px solid #d0d5dd', borderRadius: 9, padding: 10, font: 'inherit' }}/>
                  </label>
                  <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 650 }}>Activity
                    <select value={eventType} onChange={e => setEventType(e.target.value)} style={{ border: '1px solid #d0d5dd', borderRadius: 9, padding: 10, font: 'inherit', background: '#fff' }}>
                      {['social','dance','sports','racing','adventure','concert','education','cinema','workshop','community'].map(type => <option key={type} value={type}>{type[0].toUpperCase()+type.slice(1)}</option>)}
                    </select>
                  </label>
                  <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 650 }}>Capacity (optional)
                    <input type="number" min={1} max={5000} value={eventCapacity} onChange={e => setEventCapacity(e.target.value)} placeholder="Unlimited" style={{ border: '1px solid #d0d5dd', borderRadius: 9, padding: 10, font: 'inherit' }}/>
                  </label>
                </div>
                <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 650 }}>In-world location
                  <input required minLength={2} maxLength={120} value={eventLocation} onChange={e => setEventLocation(e.target.value)} style={{ border: '1px solid #d0d5dd', borderRadius: 9, padding: 10, font: 'inherit' }}/>
                </label>
                <button type="submit" disabled={creatingEvent} style={{ ...button, justifySelf: 'start' }}>{creatingEvent ? 'Publishing…' : 'Publish event'}</button>
                <p style={{ ...muted, fontSize: 12, margin: 0 }}>Only world owners and active world admins can publish. Events must start at least one minute ahead and last no more than 24 hours.</p>
              </form>
            </details>
          ) : null}
          {error ? <p role="alert" style={{ color: '#b42318' }}>{error}</p> : null}
          {notice ? <p role="status" style={{ color: '#475467' }}>{notice}</p> : null}
          {loading ? <p style={muted}>Loading published events…</p> : worldId && !error && events.length === 0 ? <p style={muted}>No upcoming published events were found for this world.</p> : null}
          <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
            {events.map(event => (
              <article key={event.id} style={{ border: '1px solid #e7eaf0', borderRadius: 14, padding: 15 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                  <div><span style={{ color: '#6658d3', fontSize: 12, fontWeight: 750, textTransform: 'uppercase' }}>{event.activityType}</span><h2 style={{ fontSize: 19, margin: '5px 0' }}>{event.title}</h2></div>
                  <span style={{ ...muted, fontSize: 13 }}>{event.goingCount} going</span>
                </div>
                {event.description ? <p style={{ ...muted, lineHeight: 1.5 }}>{event.description}</p> : null}
                <p style={{ ...muted, fontSize: 13 }}>{new Date(event.startsAt).toLocaleString()} · {event.locationLabel}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button onClick={() => void updateAttendance(event.id, 'going')} style={{ ...button, background: event.myAttendance === 'going' ? '#176b4b' : '#242a43' }}>{event.myAttendance === 'going' ? 'Going' : 'Attend'}</button>
                  <button onClick={() => void updateAttendance(event.id, 'interested')} style={{ ...button, background: '#eef0f7', color: '#343b53' }}>{event.myAttendance === 'interested' ? 'Interested' : 'Interested'}</button>
                  {event.myAttendance && event.myAttendance !== 'cancelled' ? <button onClick={() => void updateAttendance(event.id, 'cancelled')} style={{ ...button, background: '#fff', color: '#667085', border: '1px solid #d0d5dd' }}>Cancel RSVP</button> : null}
                </div>
              </article>
            ))}
          </div>
        </section>
        <p style={{ ...muted, fontSize: 12, lineHeight: 1.6, marginTop: 16 }}>Wallet balances are read-only here. Event attendance is saved through UCENO's authenticated API. No credits are purchased, transferred or spent on this page.</p>
      </div>
    </main>
  );
}
