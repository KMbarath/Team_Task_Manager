import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";
import Modal from "../components/Modal.jsx";

const STATUS_COLUMNS = [
  { key: "todo", label: "To do" },
  { key: "in_progress", label: "In progress" },
  { key: "done", label: "Done" },
];

function formatDate(iso) {
  if (!iso) return null;
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function ProjectDetail() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [tab, setTab] = useState("tasks");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [assigneeFilter, setAssigneeFilter] = useState("all");

  const isLead = project?.my_role === "team_lead";

  function loadAll() {
    setLoading(true);
    setError("");
    Promise.all([
      client.get(`/projects/${projectId}`),
      client.get(`/projects/${projectId}/tasks`),
      client.get(`/projects/${projectId}/members`),
      client.get(`/projects/${projectId}/messages`),
    ])
      .then(([p, t, m, msgs]) => {
        setProject(p.data.project);
        setTasks(t.data.tasks);
        setMembers(m.data.members);
        setMessages(msgs.data.messages);
      })
      .catch((err) => {
        if (err.response?.status === 403) setError("You don't have access to this project.");
        else setError("Couldn't load this project.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(loadAll, [projectId]);

  const filteredTasks = useMemo(() => {
    if (assigneeFilter === "all") return tasks;
    if (assigneeFilter === "me") return tasks.filter((t) => t.assigned_to === user.id);
    if (assigneeFilter === "unassigned") return tasks.filter((t) => !t.assigned_to);
    return tasks.filter((t) => t.assigned_to === Number(assigneeFilter));
  }, [tasks, assigneeFilter, user.id]);

  async function updateTaskStatus(task, status) {
    try {
      const res = await client.put(`/tasks/${task.id}`, { status });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.data.task : t)));
    } catch (err) {
      alert(err.response?.data?.error || "Couldn't update task.");
    }
  }

  async function deleteTask(task) {
    if (!confirm(`Delete task "${task.title}"?`)) return;
    try {
      await client.delete(`/tasks/${task.id}`);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
    } catch (err) {
      alert(err.response?.data?.error || "Couldn't delete task.");
    }
  }

  async function removeMember(m) {
    if (!confirm(`Remove ${m.name} from this project?`)) return;
    try {
      await client.delete(`/projects/${projectId}/members/${m.user_id}`);
      setMembers((prev) => prev.filter((x) => x.user_id !== m.user_id));
    } catch (err) {
      alert(err.response?.data?.error || "Couldn't remove member.");
    }
  }

  async function changeMemberRole(m, role) {
    try {
      const res = await client.put(`/projects/${projectId}/members/${m.user_id}`, { role });
      setMembers((prev) => prev.map((x) => (x.user_id === m.user_id ? res.data.member : x)));
    } catch (err) {
      alert(err.response?.data?.error || "Couldn't update role.");
    }
  }

  async function deleteProject() {
    if (!confirm(`Delete project "${project.name}"? This removes all its tasks too.`)) return;
    try {
      await client.delete(`/projects/${projectId}`);
      navigate("/projects");
    } catch (err) {
      alert(err.response?.data?.error || "Couldn't delete project.");
    }
  }

  if (loading) return <div className="loading-wrap">Loading project…</div>;
  if (error) return <div className="error-banner">{error}</div>;
  if (!project) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">{project.member_count} member{project.member_count === 1 ? "" : "s"}</div>
          <div className="page-title">{project.name}</div>
          {project.description && <div className="page-subtitle">{project.description}</div>}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {isLead && (
            <button className="btn btn-danger" onClick={deleteProject}>Delete project</button>
          )}
          {isLead && <button className="btn btn-accent" onClick={() => setShowTaskModal(true)}>+ New task</button>}
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === "tasks" ? "active" : ""}`} onClick={() => setTab("tasks")}>Tasks</button>
        <button className={`tab ${tab === "members" ? "active" : ""}`} onClick={() => setTab("members")}>Members ({members.length})</button>
        <button className={`tab ${tab === "chat" ? "active" : ""}`} onClick={() => setTab("chat")}>Chat</button>
      </div>

      {tab === "tasks" && (
        <>
          <div className="filter-bar">
            <select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)}>
              <option value="all">All assignees</option>
              <option value="me">Assigned to me</option>
              <option value="unassigned">Unassigned</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.name}</option>
              ))}
            </select>
          </div>

          <div className="task-board">
            {STATUS_COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.key);
              return (
                <div className="task-column" key={col.key}>
                  <div className="task-column-header">
                    <span>{col.label}</span>
                    <span className="task-column-count">{colTasks.length}</span>
                  </div>
                  {colTasks.length === 0 && (
                    <div style={{ fontSize: 12, color: "var(--text-dim)", padding: "8px 4px" }}>No tasks</div>
                  )}
                  {colTasks.map((t) => {
                    const canEdit = isLead || t.created_by === user.id || t.assigned_to === user.id;
                    const canDelete = isLead || t.created_by === user.id;
                    return (
                      <div className="task-card" key={t.id}>
                        <div className="task-card-top">
                          <div className="task-title">{t.title}</div>
                        </div>
                        {t.description && <div className="task-desc">{t.description}</div>}
                        <div className="task-meta-row">
                          <span className={`pill priority-${t.priority}`}>{t.priority}</span>
                          {t.assignee_name && <span className="pill assignee">{t.assignee_name}</span>}
                          {t.due_date && (
                            <span className={`pill ${t.is_overdue ? "overdue" : "assignee"}`}>
                              {t.is_overdue ? "Overdue · " : "Due "}{formatDate(t.due_date)}
                            </span>
                          )}
                        </div>
                        {(canEdit || canDelete) && (
                          <div className="task-actions">
                            {canEdit && (
                              <select value={t.status} onChange={(e) => updateTaskStatus(t, e.target.value)}>
                                {STATUS_COLUMNS.map((c) => (
                                  <option key={c.key} value={c.key}>{c.label}</option>
                                ))}
                              </select>
                            )}
                            {canDelete && (
                              <button className="icon-btn" onClick={() => deleteTask(t)} title="Delete task">Delete</button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === "members" && (
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ fontSize: 13, color: "var(--text-dim)" }}>
              {isLead ? "Team leads can add members and manage roles." : "Only team leads can manage members."}
            </div>
            {isLead && <button className="btn btn-outline btn-sm" onClick={() => setShowMemberModal(true)}>+ Add member</button>}
          </div>
          {members.map((m) => (
            <div className="member-row" key={m.user_id}>
              <div className="member-info">
                <div style={{ fontWeight: 600 }}>{m.name}</div>
                <div style={{ color: "var(--text-dim)", fontSize: 13 }}>{m.email}</div>
              </div>
              {isLead ? (
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <select value={m.role} onChange={(e) => changeMemberRole(m, e.target.value)} disabled={m.user_id === project.owner_id}>
                    <option value="team_lead">Team Lead</option>
                    <option value="member">Member</option>
                  </select>
                  {m.user_id !== project.owner_id && (
                    <button className="icon-btn" onClick={() => removeMember(m)}>Remove</button>
                  )}
                </div>
              ) : (
                <span className={`role-badge ${m.role}`}>{m.role}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "chat" && (
        <div className="card" style={{ padding: 16, minHeight: 300, display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Project chat</div>
          <div style={{ flex: 1, overflowY: "auto", marginBottom: 12, paddingRight: 4 }}>
            {messages.length === 0 ? (
              <div style={{ color: "var(--text-dim)", fontSize: 13 }}>No messages yet. Start a conversation with your team.</div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className="chat-message">
                  <div className="chat-message-header">
                    <strong>{msg.sender_name || "Unknown"}</strong>
                    <span>{new Date(msg.created_at).toLocaleString()}</span>
                  </div>
                  <div>{msg.content}</div>
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!chatInput.trim()) return;
              try {
                const res = await client.post(`/projects/${projectId}/messages`, { content: chatInput.trim() });
                setMessages((prev) => [...prev, res.data.message]);
                setChatInput("");
              } catch (err) {
                alert(err.response?.data?.error || "Couldn't send message.");
              }
            }}
            style={{ display: "flex", gap: 8, alignItems: "center" }}
          >
            <input
              className="field"
              type="text"
              placeholder="Write a message..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              style={{ flex: 1 }}
            />
            <button className="btn btn-accent" type="submit">Send</button>
          </form>
        </div>
      )}

      {showTaskModal && (
        <CreateTaskModal
          projectId={projectId}
          members={members}
          onClose={() => setShowTaskModal(false)}
          onCreated={(task) => {
            setTasks((prev) => [task, ...prev]);
            setShowTaskModal(false);
          }}
        />
      )}

      {showMemberModal && (
        <AddMemberModal
          projectId={projectId}
          onClose={() => setShowMemberModal(false)}
          onAdded={(member) => {
            setMembers((prev) => [...prev, member]);
            setShowMemberModal(false);
          }}
        />
      )}
    </div>
  );
}

function CreateTaskModal({ projectId, members, onClose, onCreated }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  const [assignedTo, setAssignedTo] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await client.post(`/projects/${projectId}/tasks`, {
        title,
        description,
        priority,
        assigned_to: assignedTo ? Number(assignedTo) : null,
        due_date: dueDate || null,
      });
      onCreated(res.data.task);
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't create task.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New task" onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="ttitle">Title</label>
          <input id="ttitle" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Design the homepage" />
        </div>
        <div className="field">
          <label htmlFor="tdesc">Description</label>
          <textarea id="tdesc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional details" />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="tassignee">Assignee</label>
            <select id="tassignee" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tpriority">Priority</label>
            <select id="tpriority" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="tdue">Due date</label>
          <input id="tdue" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-accent" disabled={submitting}>
            {submitting ? "Creating…" : "Create task"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AddMemberModal({ projectId, onClose, onAdded }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await client.post(`/projects/${projectId}/members`, { email, role });
      onAdded(res.data.member);
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't add member.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Add member" onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="memail">Email</label>
          <input id="memail" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@company.com" />
        </div>
        <div className="field">
          <label htmlFor="mrole">Role</label>
          <select id="mrole" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="member">Member</option>
            <option value="team_lead">Team Lead</option>
          </select>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-accent" disabled={submitting}>
            {submitting ? "Adding…" : "Add member"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
