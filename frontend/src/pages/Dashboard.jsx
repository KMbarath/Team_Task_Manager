import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    client
      .get("/dashboard")
      .then((res) => setData(res.data))
      .catch(() => setError("Couldn't load your dashboard. Try refreshing."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading-wrap">Loading your dashboard…</div>;
  if (error) return <div className="error-banner">{error}</div>;

  const my = data.my_tasks;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">Overview</div>
          <div className="page-title">Welcome back, {user?.name?.split(" ")[0]}</div>
          <div className="page-subtitle">
            {data.project_count} project{data.project_count === 1 ? "" : "s"} · {my.total} task{my.total === 1 ? "" : "s"} assigned to you
          </div>
        </div>
        <Link to="/projects" className="btn btn-accent">+ New project</Link>
      </div>

      <div className="grid grid-cols-4" style={{ marginBottom: 32 }}>
        <div className="card stat-card">
          <div className="stat-label">To do</div>
          <div className="stat-value">{my.todo}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">In progress</div>
          <div className="stat-value">{my.in_progress}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Done</div>
          <div className="stat-value accent">{my.done}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Overdue</div>
          <div className="stat-value coral">{my.overdue}</div>
        </div>
      </div>

      <div className="grid grid-cols-2" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <div>
          <h3 style={{ fontSize: 15, marginBottom: 12 }}>Overdue tasks</h3>
          <div className="card" style={{ padding: 4 }}>
            {data.overdue_tasks.length === 0 ? (
              <div className="empty-state">
                <div className="glyph">✓</div>
                <div className="title">Nothing overdue</div>
                You're all caught up.
              </div>
            ) : (
              data.overdue_tasks.map((t) => (
                <div key={t.id} className="member-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{t.title}</div>
                    <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Due {formatDate(t.due_date)}</div>
                  </div>
                  <Link to={`/projects/${t.project_id}`} className="pill overdue">Open</Link>
                </div>
              ))
            )}
          </div>
        </div>

        <div>
          <h3 style={{ fontSize: 15, marginBottom: 12 }}>Coming up</h3>
          <div className="card" style={{ padding: 4 }}>
            {data.upcoming_tasks.length === 0 ? (
              <div className="empty-state">
                <div className="glyph">—</div>
                <div className="title">Nothing scheduled</div>
                No upcoming due dates.
              </div>
            ) : (
              data.upcoming_tasks.map((t) => (
                <div key={t.id} className="member-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{t.title}</div>
                    <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Due {formatDate(t.due_date)}</div>
                  </div>
                  <Link to={`/projects/${t.project_id}`} className="pill assignee">Open</Link>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
