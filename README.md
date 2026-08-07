# Waypoint — Team Task Manager

A full-stack task management app with projects, team membership, task
assignment/status tracking, and role-based access control (Admin / Member).

- **Frontend:** React (Vite) + React Router + Axios
- **Backend:** Python (Flask) + Flask-SQLAlchemy + Flask-JWT-Extended
- **Database:** MySQL

---

## 1. Features

- **Auth** — signup/login with JWT, passwords hashed with bcrypt
- **Projects** — create projects, each creator becomes the project's admin
- **Team management** — admins invite members by email and set their role
  (Admin / Member); the project owner can't be demoted or removed
- **Tasks** — create, assign, prioritize (low/medium/high), set due dates,
  and move through a `todo → in_progress → done` board
- **Role-based access control**
  - **Admin**: edit/delete the project, manage members and roles, create
    tasks, and edit/delete any task in the project
  - **Member**: view the project and its tasks, create tasks, and update
    the **status** only of tasks they created or are assigned to (can't
    rename tasks, reassign them, or change another member's task)
- **Dashboard** — per-user summary of tasks by status, overdue tasks, and
  upcoming due dates across all of a user's projects

---

## 2. Project structure

```
team-task-manager/
├── backend/            Flask REST API
│   ├── app/
│   │   ├── routes/     auth, projects, tasks, dashboard blueprints
│   │   ├── models.py   SQLAlchemy models
│   │   ├── config.py   env-based config (reads Railway MySQL vars)
│   │   └── utils.py    RBAC helper functions
│   ├── run.py          app entrypoint
│   ├── requirements.txt
│   ├── Procfile / railway.json
│   └── .env.example
├── frontend/           React (Vite) SPA
│   ├── src/
│   │   ├── pages/      Login, Signup, Dashboard, Projects, ProjectDetail
│   │   ├── components/ Layout, Modal
│   │   ├── context/    AuthContext (JWT session state)
│   │   └── api/client.js  axios instance with auth interceptor
│   ├── Procfile / railway.json
│   └── .env.example
└── database/
    └── schema.sql      reference MySQL schema (auto-created by the app)
```

---

## 3. Run it locally

### Prerequisites
- Python 3.10+
- Node.js 18+
- A running MySQL server (local install, Docker, or a free cloud instance)

### 3.1 Database
Create an empty database — the app creates all tables automatically on
first run, so you don't need to run `schema.sql` by hand:

```sql
CREATE DATABASE team_task_manager CHARACTER SET utf8mb4;
```

### 3.2 Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env            # then edit .env with your MySQL credentials
python run.py                   # runs on http://localhost:5000
```

Verify it's up: `curl http://localhost:5000/api/health` → `{"status": "ok"}`

### 3.3 Frontend

```bash
cd frontend
npm install
cp .env.example .env            # VITE_API_URL=http://localhost:5000/api
npm run dev                     # runs on http://localhost:5173
```

Open `http://localhost:5173`, sign up, and you're in.

---

## 4. Deploying to Railway

You'll create **three** Railway services inside one project: a MySQL
database, the Flask backend, and the React frontend.

### 4.1 Database
1. In your Railway project, click **New → Database → Add MySQL**.
2. Railway provisions it and exposes connection variables
   (`MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE`,
   `MYSQL_URL`) that other services in the same project can reference.

### 4.2 Backend service
1. **New → GitHub Repo**, select this repo, and set the **root directory**
   to `/backend`.
2. Railway detects Python via Nixpacks and uses the included `Procfile`
   (`gunicorn run:app --bind 0.0.0.0:$PORT`) — no extra build config needed.
3. Add environment variables (Settings → Variables):
   - `SECRET_KEY` — any long random string
   - `JWT_SECRET_KEY` — a different long random string
   - `MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE`
     — reference the MySQL service's variables (Railway lets you do this
     with `${{MySQL.MYSQLHOST}}` etc. via the variable picker), **or**
     just set `DATABASE_URL` to `${{MySQL.MYSQL_URL}}`
   - `CORS_ORIGINS` — set this **after** you deploy the frontend, to your
     frontend's public URL, e.g. `https://waypoint-frontend.up.railway.app`
4. Deploy. Once live, note the backend's public URL
   (Settings → Networking → Generate Domain), e.g.
   `https://waypoint-backend.up.railway.app`.

### 4.3 Frontend service
1. **New → GitHub Repo**, same repo, root directory `/frontend`.
2. Add environment variable:
   - `VITE_API_URL` = `https://waypoint-backend.up.railway.app/api`
     (your backend URL from the previous step, with `/api` appended)
3. Railway runs `npm install && npm run build` (from `railway.json`) then
   starts the app with `npm run start`, which serves the built files with
   `serve` on Railway's assigned `$PORT`.
4. Generate a public domain for this service too.
5. Go back to the **backend** service and set `CORS_ORIGINS` to this
   frontend URL, then redeploy the backend so it accepts requests from it.

### 4.4 Verify
Visit the frontend URL, sign up, create a project, add a task — if
everything's wired correctly it all persists in the Railway MySQL
instance.

---

## 5. API reference

All endpoints are prefixed with `/api`. Authenticated endpoints require
`Authorization: Bearer <token>`.

### Auth
| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/signup` | `{name, email, password}` → `{token, user}` |
| POST | `/auth/login` | `{email, password}` → `{token, user}` |
| GET | `/auth/me` | Current user |

### Projects
| Method | Endpoint | Access |
|---|---|---|
| GET | `/projects` | List projects the user is a member of |
| POST | `/projects` | Any authenticated user (creator becomes admin) |
| GET | `/projects/:id` | Project members only |
| PUT | `/projects/:id` | Project admins only |
| DELETE | `/projects/:id` | Project admins only |
| GET | `/projects/:id/members` | Project members only |
| POST | `/projects/:id/members` | Admins only — `{email, role}` |
| PUT | `/projects/:id/members/:userId` | Admins only — `{role}` |
| DELETE | `/projects/:id/members/:userId` | Admins only |

### Tasks
| Method | Endpoint | Access |
|---|---|---|
| GET | `/projects/:id/tasks` | Project members (optional `?status=` / `?assigned_to=` filters) |
| POST | `/projects/:id/tasks` | Project members — `{title, description, priority, assigned_to, due_date}` |
| GET | `/tasks/:id` | Project members |
| PUT | `/tasks/:id` | Admins: any field. Members: `status` only, and only on tasks they created or are assigned to |
| DELETE | `/tasks/:id` | Admins, or the task's creator |

### Dashboard
| Method | Endpoint | Description |
|---|---|---|
| GET | `/dashboard` | Task counts by status + overdue/upcoming lists for the current user |

---

## 6. Notes on validation

- Emails are format-validated and required to be unique per account.
- Passwords must be 6+ characters; stored only as bcrypt hashes.
- Project names and task titles require 2+ characters.
- Task `status` ∈ `{todo, in_progress, done}`, `priority` ∈ `{low, medium, high}`.
- Assigning a task to someone requires them to already be a project member.
- The project owner is always an admin and can't be removed or demoted —
  this guarantees a project never ends up without an admin.

---

## 7. Submission checklist

- [ ] Live URL (frontend, after Railway deploy)
- [ ] GitHub repo (push this folder, connect it to Railway)
- [ ] This README
- [ ] 2–5 min demo video — suggested flow: sign up two accounts → create a
      project with account A → add account B as a member → create and
      assign tasks → show account B can only update status on their own
      task → show the dashboard's overdue/upcoming views
