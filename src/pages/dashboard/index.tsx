import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "@/components";
import { getDatabase } from "@/lib/database";
import { useApp } from "@/contexts";
import { providerLabel } from "@/lib/provider-label";
import { getUiLanguage } from "@/lib/i18n";

// Dates follow the interface language; English keeps the Windows format.
const dateLocale = getUiLanguage() === "en" ? undefined : getUiLanguage();
import { Link } from "react-router-dom";
import { Activity, ArrowRight, ArrowUpRight, AudioLines, Circle, MessagesSquare, Mic, Sparkles } from "lucide-react";

type RecentChat = { id: string; title: string; updated_at: number };
type DayCount = { day: string; total: number };

function dayKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export default function Dashboard() {
  const { selectedAIProvider, selectedSttProvider, allAiProviders, allSttProviders } = useApp();
  const [history, setHistory] = useState<{ recent: RecentChat[]; days: DayCount[] }>();
  const [historyError, setHistoryError] = useState(false);
  const [launchError, setLaunchError] = useState(false);

  useEffect(() => {
    let generation = 0;
    async function refresh() {
      const request = ++generation;
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - 6);
      try {
        const db = await getDatabase();
        const [recent, days] = await Promise.all([
          db.select<RecentChat[]>("SELECT id, title, updated_at FROM conversations ORDER BY updated_at DESC LIMIT 3"),
          db.select<DayCount[]>("SELECT date(created_at / 1000, 'unixepoch', 'localtime') AS day, count(*) AS total FROM conversations WHERE created_at >= ? GROUP BY day", [start.getTime()]),
        ]);
        if (request === generation) {
          setHistory({ recent, days });
          setHistoryError(false);
        }
      } catch {
        if (request === generation) setHistoryError(true);
      }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { generation++; window.removeEventListener("focus", refresh); };
  }, []);

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - 6 + index);
    const key = dayKey(date);
    return { key, name: date.toLocaleDateString(dateLocale, { weekday: "short" }), count: history?.days.find(d => d.day === key)?.total ?? 0 };
  });
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const peak = Math.max(1, ...days.map(d => d.count));
  const providers = [
    { label: "AI provider", value: providerLabel(selectedAIProvider.provider, allAiProviders, selectedAIProvider.variables), icon: Sparkles },
    { label: "Speech provider", value: providerLabel(selectedSttProvider.provider, allSttProviders), icon: Mic },
  ];
  async function openOverlay() {
    setLaunchError(false);
    try { await invoke("open_overlay"); } catch { setLaunchError(true); }
  }
  return (
    <div className="home-scroll">
      <div className="workspace-home">
        <h1>Dashboard</h1>
        <div className="home-grid">
          <section className="overlay-launch">
            <div className="overlay-art" aria-hidden="true"><AudioLines /></div>
            <h2>Conversation overlay</h2>
            <p>Ask a question, capture your screen, or use voice input.</p>
            <Button onClick={openOverlay}>Open overlay <ArrowUpRight /></Button>
            {launchError && <p role="alert">Could not open the overlay. Try again.</p>}
          </section>
          <section className="work-panel connections-panel">
            <div className="panel-heading"><h2>Providers</h2><Link to="/dev-space">Configure <ArrowUpRight /></Link></div>
            {providers.map(({ label, value, icon: Icon }) => (
              <Link to="/dev-space" key={label} className="connection-row">
                <Icon aria-hidden="true" /><div><strong>{label}</strong><small>{value || "Choose a provider"}</small></div>
                <Circle className={value ? "configured" : "unconfigured"} aria-label={value ? "Selected" : "Unconfigured"} />
              </Link>
            ))}
          </section>
          <section className="work-panel">
            <div className="panel-heading"><h2>Recent chats</h2><Link to="/chats">View all <ArrowRight /></Link></div>
            {historyError ? <p>Could not load chat history.</p> : !history ? <p>Loading chats…</p> : history.recent.length ? (
              <ul className="recent-items">{history.recent.map(chat => <li key={chat.id}>
                <Link to={"/chats/view/" + encodeURIComponent(chat.id)}><MessagesSquare /><span>{chat.title}</span><time dateTime={new Date(chat.updated_at).toISOString()}>{new Date(chat.updated_at).toLocaleDateString(dateLocale,{month:"short",day:"numeric"})}</time></Link>
              </li>)}</ul>
            ) : <div className="empty-chats"><MessagesSquare aria-hidden="true" /><div><strong>No saved chats yet</strong><p>Your overlay conversations will appear here.</p></div></div>}
          </section>
          <section className="work-panel activity-panel">
            <div className="panel-heading"><h2>Activity</h2><Activity aria-hidden="true" /></div>
            {historyError ? <p>Could not load activity.</p> : !history ? <p>Loading activity…</p> : <>
              <p className="activity-total"><strong>{total}</strong> {total === 1 ? "chat" : "chats"} in the last 7 days</p>
              <ul className="activity-days">{days.map(day => <li key={day.key} aria-label={day.key + ": " + day.count + " chats"} title={day.key + ": " + day.count}>
                <div className="day-track"><i style={{ height: (day.count / peak * 100) + "%" }} /></div><span>{day.name}</span>
              </li>)}</ul>
            </>}
          </section>
        </div>
      </div>
    </div>
  );
}
