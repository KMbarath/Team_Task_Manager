import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";
import Modal from "../components/Modal.jsx";

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);

  function load() {
    setLoading(true);
    client
      .get("/projects")
      .then((res) => setProjects(res.data.projects))
      .catch(() => setError("Couldn't load projects."))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">Workspace</div>
          <div className="page-title">Projects</div>
          <div className="page-subtitle">Everything you and your team are working on.</div>
        </div>
        <button className="btn btn-accent" onClick={() => setShowModal(true)}>+ New project</button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading ? (
        <div className="loading-wrap">Loading projects…</div>
      ) : projects.length === 0 ? (
        <div className="card empty-state">
          <div className="glyph">◈</div>
          <div className="title">No projects yet</div>
          Create your first project to start assigning tasks.
        </div>
      ) : (
        <div className="grid grid-cols-3">
          {projects.map((p) => {
            const pct = p.task_count ? Math.round((p.done_count / p.task_count) * 100) : 0;
            return (
              <Link key={p.id} to={`/projects/${p.id}`} className="card project-card">
                <div className="project-card-top">
                  <div className="project-name">{p.name}</div>
                  <span className={`role-badge ${p.my_role}`}>{p.my_role}</span>
                </div>
                <div className="project-desc">{p.description || "No description yet."}</div>
                <div className="progress-rail">
                  <div className="seg-done" style={{ width: `${pct}%` }} />
                </div>
                <div className="progress-meta">
                  <span>{p.task_count} task{p.task_count === 1 ? "" : "s"}</span>
                  <span>{p.member_count} member{p.member_count === 1 ? "" : "s"}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {showModal && (
        <CreateProjectModal
          onClose={() => setShowModal(false)}
          onCreated={() => {
            setShowModal(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function CreateProjectModal({ onClose, onCreated }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await client.post("/projects", { name, description });
      onCreated();
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't create project.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New project" onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="pname">Project name</label>
          <input id="pname" required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Website Revamp" />
        </div>
        <div className="field">
          <label htmlFor="pdesc">Description</label>
          <textarea id="pdesc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-accent" disabled={submitting}>
            {submitting ? "Creating…" : "Create project"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
