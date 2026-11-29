import React, { useEffect, useState } from 'react';
import { Mail, Users } from 'lucide-react';
import { subscriberService } from '../../services/subscriberService';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/ui';
import { useTheme } from '../../context/ThemeContext';

export default function OrganizerSubscribers() {
  const { formatDateTime: format } = useTheme();
  const [subscribers, setSubscribers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setSubscribers(await subscriberService.list());
    } catch (issue) {
      setError(issue.message || 'Subscribers could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  return <main className="page-shell organizer-page">
    <section className="organizer-content">
      <header className="dash-head"><div><div className="eyebrow dark-eyebrow">EVENT ALERT AUDIENCE</div><h1>Event <em>subscribers.</em></h1><p>People who opted in to new event alerts.</p></div></header>
      {error && <ErrorState message={error} onRetry={load}/>}
      {loading ? <LoadingState label="Loading subscribers…"/> : subscribers.length ? (
        <section className="dashboard-panel subscriber-panel">
          <div className="panel-heading"><div><span className="eyebrow dark-eyebrow">SUBSCRIBERS</span><h2>{subscribers.length} subscribed</h2></div><Users size={18}/></div>
          <div className="subscriber-list">
            {subscribers.map((subscriber) => <div className="subscriber-row" key={subscriber.userId}>
              <span className="recent-avatar"><Users size={16}/></span>
              <div><strong>{subscriber.name}</strong><small><Mail size={12}/> {subscriber.email || 'No email on file'}</small></div>
              <small>Subscribed {format(subscriber.subscribedAt)}</small>
            </div>)}
          </div>
        </section>
      ) : <EmptyState icon={Users} title="No subscribers yet." body="When participants subscribe to new event alerts, they will appear here."/>}
    </section>
  </main>;
}
