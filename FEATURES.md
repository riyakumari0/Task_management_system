# AstroTask: App Guide

What the app does, who can do what, and where the code lives. To install and run it, see [README.md](README.md).

AstroTask manages teams that do LLM training and evaluation work. Lead Evaluators create projects and tasks. LLM Trainees complete them and earn XP.

## Roles

| Action | Lead Evaluator (`ADMIN`) | LLM Trainee (`MEMBER`) |
|---|---|---|
| See projects and tasks | All | Only projects they belong to |
| Create projects and tasks | Yes | No |
| Change a task's status | Any task | Only tasks assigned to them |
| Delete a task (API only) | Yes | No |
| Add, approve or remove members | Yes | No |
| Reset a trainee's password | Yes | No |
| Change their own password | Yes | Yes |
| See trainees' emails and the leaderboard | Yes | No |
| Support chat | Monitors all chats, marks issues | Their own chat only |

## Accounts

1. A person signs up and picks a role. Passwords need at least 8 characters.
2. The account waits for approval, whichever role was picked.
3. An admin approves it under **Team Management**, and the person can log in.

People can also use Google, X or Facebook once that provider's keys are set (see `.env.example`). Their first login creates a trainee account that waits for approval. If the email already has an account, they must use that account's original sign-in method.

Admins can also add accounts directly. These are approved at once.

### Forgotten passwords
1. On the login screen, **Forgot password?** tells the person to ask their Lead Evaluator.
2. The admin clicks **Reset password** next to the trainee under **Team Management**.
3. The app makes a random 12-character temporary password. It is shown to the admin once, and only its bcrypt hash is stored.
4. The trainee is logged out on every device, and gets a notification that their password was reset.
5. The trainee logs in with the temporary password and changes it on the **Account** page.

Only trainee passwords can be reset this way, so one admin can't take over another admin's account.

### Changing your own password
Anyone can change their password on the **Account** page (bottom of the sidebar):
- They must enter their current password. The new one needs 8 to 72 characters and must be different.
- They stay logged in on that device, and are logged out on every other device.
- People who only sign in with Google, X or Facebook don't know their app password. They can ask an admin for a reset first.

The first admin is made from the terminal, after signing up:

```bash
npm run make-admin -- you@example.com
```

## Features

### Projects and task board
- Each project has a board with four columns: To do, In progress, Review and Done.
- Tasks can be added one at a time, or pasted in bulk as plain text (one task per line) or a JSON array.
- Progress is the share of a project's tasks that are Done.

### Due dates and calendar
- Admins can give a task a due date with the date picker in **New Task**, or a `dueDate` like `"2026-12-20"` in bulk JSON. Invalid dates are refused.
- Task cards show "Due 20 Dec", or "Overdue" in red once the day has passed.
- The calendar on the right of every dashboard page shows today and the next 5 days. A dot marks days with something due.
- Clicking a day lists what's due that day. Today also lists overdue tasks first, in red.
- Trainees see their own unfinished tasks. Admins see the whole team's, with who each task is assigned to, and an **+ Add Task** link.
- Due dates are calendar days, so they never shift by a day in another time zone.

### Trainee dashboard
- **Tasks Progress** shows how many of the trainee's tasks were finished on each of the last 7 days. Days follow the trainee's own time zone.
- Next to it: tasks done this week (compared with the week before), total tasks completed with the % done, and total XP with the level.
- **My Tasks** lists up to 4 of the trainee's tasks: open ones first (soonest due date first, overdue shown in red), then the most recently finished.
- A task's finish time (`completedAt`) is saved when it moves to Done, and cleared if it moves back. Tasks finished before this existed use their last update time.

### XP and levels
- A trainee earns **50 XP** for moving a task assigned to them to Done.
- XP is given **once per task**. Moving it back and finishing it again earns nothing.
- Level = XP ÷ 100, rounded down, plus 1.
- Admins see the five trainees with the most XP.

### Focus mode
A 25-minute timer, available on a trainee's own tasks that are In progress.

### Reports
- Admins see active trainees, tasks done out of all tasks, tasks in progress and in review, and accounts waiting for approval.
- Their CSV download has one row per trainee: level, XP, tasks assigned, tasks in each column, and completion %.
- Trainees see their own tasks done, in progress and in review, plus their XP and level. Their CSV lists each of their tasks with its project, status, due date and last update.
- CSV cells that start with `=`, `+`, `-` or `@` get a leading `'`, so spreadsheet apps don't run them as formulas.

### Support chat
- With `GEMINI_API_KEY` set, Gemini answers questions about the app, asks for details when a problem is unclear, and escalates to admins when a person is needed.
- To do this, the trainee's message, their last 10 chat messages and up to 20 of their own task titles are sent to Google's Gemini API. The app adds no names, emails or other people's data, but anything typed in the chat is included.
- Without a key, or if Gemini fails, the bot uses simple fixed replies and still escalates.
- Each person can send 20 messages an hour.
- Admins mark an escalated issue as Processing or Solved, and the trainee gets a notification.
- Messages can be up to 2,000 characters.

## Security

- Passwords are stored as bcrypt hashes, and no API returns them.
- Logins use a signed, HTTP-only cookie that lasts 24 hours.
- Every protected request checks the user in the database, so removing someone ends their access at once.
- Each login token records the user's `tokenVersion`. A password reset or change raises it, which ends every older login.
- `JWT_SECRET` (at least 32 characters) is required. There is no default.
- Roles are checked on the server, not just hidden on screen.
- Database files and `.env` are kept out of Git.

## API

| Route | Method | Who | Purpose |
|---|---|---|---|
| `/api/auth/register` | POST | Anyone | Request an account |
| `/api/auth/login`, `/api/auth/logout` | POST | Anyone | Log in or out |
| `/api/auth/oauth/[provider]` | GET | Anyone | Start Google, X or Facebook login |
| `/api/auth/oauth/[provider]/callback` | GET | Anyone | Finish that login |
| `/api/auth/me` | GET | Logged in | Current user |
| `/api/auth/change-password` | POST | Logged in | Change your own password; logs out your other devices |
| `/api/projects` | GET | Logged in | Projects the user can see |
| `/api/projects` | POST | Admin | Create a project |
| `/api/tasks` | GET | Logged in | Tasks the user can see |
| `/api/tasks` | POST | Admin | Create one task or many |
| `/api/tasks/[id]` | PATCH | Admin or assignee | Change status |
| `/api/calendar` | GET | Logged in | Unfinished tasks due soon or overdue: your own, or the whole team's for admins |
| `/api/me/progress` | GET | Logged in | Your own task counts, recent finish times and next tasks, for the dashboard |
| `/api/tasks/[id]` | DELETE | Admin | Delete a task |
| `/api/users` | GET | Logged in | Trainees (emails for admins only) |
| `/api/users/add` | POST | Admin | Add members |
| `/api/users/pending` | GET | Admin | Accounts waiting for approval |
| `/api/users/leaderboard` | GET | Admin | Top five trainees by XP |
| `/api/users/[id]/approve` | PATCH | Admin | Approve an account |
| `/api/users/[id]` | DELETE | Admin | Remove a member |
| `/api/users/[id]/reset-password` | POST | Admin | Give a trainee a temporary password and log them out everywhere |
| `/api/support` | GET, POST | Logged in | Read or send support messages |
| `/api/support/action` | POST | Admin | Mark an issue Processing or Solved |
| `/api/notifications` | GET | Logged in | Latest 20 notifications |
| `/api/notifications/read` | PATCH | Logged in | Mark all as read |
| `/api/reports` | GET | Logged in | Report numbers: the whole team for admins, your own tasks for trainees. Add `?format=csv` to download it |
| `/api/health` | GET | Anyone | `200` when the app can reach its database, `503` when not. Used by Docker and CI |

## Data

Defined in [prisma/schema.prisma](prisma/schema.prisma): `User`, `OAuthAccount`, `Project`, `ProjectMember`, `Task`, `SupportMessage` and `Notification`.

Removing a user deletes their memberships, messages and notifications. Their tasks stay and become unassigned.

## Where the code lives

| Part | Location |
|---|---|
| Login and sign-up screen | `src/app/page.tsx` |
| Dashboard screens | `src/app/dashboard/` |
| Account page (change password) | `src/app/dashboard/account/page.tsx` |
| API routes | `src/app/api/` |
| Sessions and login checks | `src/lib/auth.ts` |
| AI support bot | `src/lib/supportBot.ts` |
| Google, X and Facebook login | `src/lib/oauth.ts` |
| Database client | `src/lib/prisma.ts` |
| First-admin script | `scripts/make-admin.mjs` |
| CSV helpers | `src/lib/csv.ts` |
| Temporary passwords | `src/lib/passwords.ts` |
| Dashboard chart and task list helpers | `src/lib/progress.ts` |
| Calendar panel | `src/app/dashboard/CalendarPanel.tsx` |
| Due date helpers | `src/lib/calendar.ts` |
| Unit tests | `tests/` |

## Current limits

- SQLite needs permanent storage when hosted, or data can be lost on each deploy.

## Tests

`npm test` runs the unit tests in `tests/` with [Vitest](https://vitest.dev/). The login check and the database are replaced with fakes, so the tests need no database or keys.

| File | What it checks |
|---|---|
| `tests/auth.test.ts` | Tokens can't be edited, signed with another secret or left unsigned. A weak `JWT_SECRET` is refused. Sessions take the role from the database, and end when a user is removed, not approved, or has their password reset. |
| `tests/passwordReset.test.ts` | Only admins can reset, and only trainee passwords. The temporary password is random, stored only as a hash, ends old logins, and the trainee is notified. |
| `tests/tasks.test.ts` | Only an admin or the assignee can move a task. XP is given once, only to the assignee, with the right level. The finish time is saved and cleared correctly. Only admins create tasks, and invalid due dates are refused (single and bulk). |
| `tests/calendar.test.ts` | Due dates keep their calendar day in any time zone. Overdue tasks, the next days across month and year ends, and each day's list are correct. The calendar API gives trainees only their own tasks. |
| `tests/progress.test.ts` | The dashboard API only reads your own tasks. The chart's day counts (across month ends and in any time zone), week-on-week change, axis size and task order are correct. |
| `tests/changePassword.test.ts` | Changing your password needs a login and the right current password. Too short, too long and unchanged passwords are refused. Only a hash is saved, other devices are logged out, and this one stays logged in. |
| `tests/reports.test.ts` | Reports need a login. Trainees only get their own tasks. Team and personal numbers and CSV files are correct. |
| `tests/csv.test.ts` | CSV quoting, and cells starting with `=`, `+`, `-` or `@` can't run as formulas. |
| `tests/supportBot.test.ts` | The bot uses Gemini's answer, never puts the API key in the URL, can't write the admin escalation label, and falls back to fixed replies when Gemini fails. |
| `tests/oauth.test.ts` | Unknown or unconfigured providers are refused, an unverified Google email is ignored, and callback URLs are built correctly. |

On every push, CI runs these tests. It then builds the app and the Docker image, and runs an end-to-end check of sign-up, approval, login, reports, password reset and password change.
