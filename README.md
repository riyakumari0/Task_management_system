# AstroTask: Gamified LLM Trainee Portal

[![CI](https://github.com/riyakumari0/Task_management_system/actions/workflows/ci.yml/badge.svg)](https://github.com/riyakumari0/Task_management_system/actions/workflows/ci.yml)

A modern, role-based web application built to manage large-scale LLM training, data labeling, and AI evaluation teams. 

With a premium "Botanical Green" aesthetic, AstroTask provides a dual-role environment where **Lead Evaluators (Admins)** can seamlessly deploy bulk tasks, and **LLM Trainees (Members)** can complete assignments to earn XP, level up, and climb the leaderboard.

🌍 **Live Demo:** [https://taskmanagementsystem-production-23ea.up.railway.app](https://taskmanagementsystem-production-23ea.up.railway.app)

![AstroTask Dashboard Overview](public/dashboard_banner_green.png)

📖 **Full app guide (roles, features, API, security):** [FEATURES.md](FEATURES.md)

## 🚀 Key Features

### 👑 Lead Evaluator (Admin) Features
* **Dual-Role Dashboard:** Admins receive a high-level birds-eye view of all Active Deployments, project progress percentages, and top performing Trainees.
* **Bulk Task Upload:** Need to import 500 prompts for RLHF? Instantly paste plain text lists or JSON arrays directly into the Kanban board to automatically generate massive task batches.
* **Mass Assignment:** Assign hundreds of tasks to specific Trainees in a single click.
* **Due Dates & Team Calendar:** Set due dates when creating tasks (or in bulk JSON). The dashboard calendar shows what's due each day across the team, with overdue work in red.
* **Team Management:** Add Trainees manually, securely approve pending registrations, and remove inactive members (tasks are safely preserved and unassigned). Reset a trainee's forgotten password with one click: they get a random temporary password and are logged out on every device.
* **AI Support Triage:** A Gemini-powered assistant answers trainee questions, asks for details when a problem is unclear, and escalates real issues to the admin queue. Admins mark tickets "Processing" or "Solved", and the trainee is notified.
* **Progress Tracker:** See every trainee's level and XP in one table.
* **Reports & CSV Export:** Live team numbers (tasks done, in progress, in review, pending approvals) and a one-click CSV with every trainee's XP, level and task counts.

### 👨‍💻 LLM Trainee (Member) Features
* **Personalized Workspace:** Trainees get a dedicated view showing only the projects and tasks assigned to them, with a real weekly progress chart (tasks finished per day, compared with last week) and their next tasks by due date.
* **Gamification:** Completing a task awards 50 XP (once per task). Every 100 XP is a new level, shown on the Track page. Admins see the Top Performers leaderboard.
* **Notifications:** The navigation bell shows updates when an Admin starts on or resolves a support ticket.
* **AI Support Chat:** Ask the assistant how the app works or about your own tasks. It hands anything it can't solve to a Lead Evaluator.
* **My Report:** See your own progress and XP, and download your task history as a CSV.
* **My Calendar:** See your tasks due over the next days, and anything overdue.
* **Account:** Change your password (for example, after an admin reset). Your other devices are logged out at once.
* **Focus Mode:** A distraction-free timer built straight into the Kanban board to help Trainees power through deep-work evaluation batches.

## 🛠 Tech Stack

* **Framework:** [Next.js 16 (App Router)](https://nextjs.org/) + React 19 + TypeScript
* **Database:** [Prisma ORM](https://www.prisma.io/) + SQLite
* **Auth:** JWT in HTTP-only cookies (jose) + bcrypt password hashing, plus optional Google / X / Facebook login (OAuth 2.0 with PKCE)
* **AI:** Google Gemini API (support triage with structured JSON output, rule-based fallback when no key is set)
* **Testing:** Vitest unit tests with mocked database and sessions
* **DevOps:** Docker (multi-stage, non-root, health check), GitHub Actions CI with unit and end-to-end tests
* **Styling:** Custom CSS (Botanical Green Theme)
* **Icons:** [Lucide React](https://lucide.dev/)

## ⚙️ Local Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/riyakumari0/Task_management_system.git
   cd Task_management_system
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Create the settings file** (`JWT_SECRET` must be at least 32 characters; see `.env.example` for optional keys)
   ```bash
   echo 'DATABASE_URL="file:./dev.db"' > .env
   echo "JWT_SECRET=$(openssl rand -hex 32)" >> .env
   ```

4. **Initialize the Database**
   ```bash
   npx prisma db push
   ```

5. **Start the Development Server**
   ```bash
   npm run dev
   ```

6. **Access the App**
   Open `http://localhost:3000` in your browser and sign up.

7. **Create the first Admin**
   New accounts wait for approval. Make your own account the first admin:
   ```bash
   npm run make-admin -- you@example.com
   ```
   After that, approve everyone else from the Team Management page.

## 🐳 Run with Docker

```bash
docker build -t astrotask .
docker run -d --name astrotask -p 3000:3000 \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -v astrotask-data:/data \
  astrotask
docker exec astrotask npm run make-admin -- you@example.com   # after signing up
```

- The database is stored in the `astrotask-data` volume, so it survives restarts and new versions.
- The container runs as a non-root user and creates or updates its database tables on start without dropping data.
- Its health check calls `/api/health`, which answers `200` only when the app can reach its database. Check it with `docker inspect -f '{{.State.Health.Status}}' astrotask`.
- Pass optional keys the same way, for example `-e GEMINI_API_KEY=...`.

## ✅ Continuous Integration

Every push and pull request runs [GitHub Actions](.github/workflows/ci.yml):

1. **Build and smoke test:** runs the unit tests, checks the database schema, type-checks and builds the app, then starts it and tests the health check, sign-up, approval, login, sessions, the admin report and CSV, password reset and password change (old passwords and old logins stop working), and that no API leaks password hashes.
2. **Docker image:** builds the image, runs the container, and waits until Docker's own health check marks it healthy.

## 🧪 Tests

```bash
npm test
```

The unit tests ([Vitest](https://vitest.dev/)) need no database or API keys. They cover session security (edited, wrongly signed and unsigned tokens, removed and unapproved users, logins ended by a password reset), admin password reset, changing your own password, report access and numbers, CSV formula protection, the AI support bot's fallbacks, and OAuth provider checks. See [FEATURES.md](FEATURES.md#tests) for the full list.
