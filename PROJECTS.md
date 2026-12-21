# Habraac Projects & Tasks

Open **Projects** from Habraac’s sidebar or navigate to `/?view=projects`. The **Existing projects** view keeps the original personal project entries available. The personal Tasks page continues to use its existing records.

## Operation

- Project records keep tasks, checklists, comments, permissions, reviews, schedules and activity in MongoDB. The board and calendar save moves through the API. Open pages refresh periodically.
- A private project is restricted to its owner. Adding an existing Habraac username enables invited-member access. The project owner controls the manager and member list. Restricted tasks are available to the assigned member and project administrators.
- Email recipients use `/guest`. The invitation link starts email verification. The code goes to the exact assigned address. Verification consumes the invitation and creates a separate, expiring guest session. Guests retain access to their active assignments across projects, never to project-level details. A fresh invitation can be sent after the session expires.
- Existing accounts authenticate by username. During OTP verification, an invited user signed in to their Habraac account can explicitly link their verified email. Opening the guest portal from that linked account still grants only guest access. Assign a known internal user with **Existing member** when they need project membership.
- Project owners or managers review approval-required work. Dragging or moving it to Done cannot bypass review. The server validates project membership, dependencies and due dates.
- Attachments support PNG, JPEG, WebP, PDF and DOCX up to 5 MB each. Images have a preview. Documents download as attachments. Every download rechecks authorization. A guest cannot read internal notes, private attachments, or another person’s tasks by changing IDs.
- Duplicate and template operations copy structure without copying comments, private notes, assignments, or uploaded files. Recurring tasks create an independent next occurrence when completed. Email assignees need a fresh invitation for the new occurrence.
- Delivery status **Sent** means Resend accepted the request. It does not confirm delivery to the mailbox. Failed or expired invitations can be resent from **Assigned by me** or the task. Revoke access immediately to invalidate the existing invitation and task access.

## Database

The module adds `habraac_projects`, `habraac_project_files`, `habraac_guest_sessions`, `habraac_guest_account_links`, `habraac_project_mail` and `habraac_project_jobs`. Tasks and their metadata use embedded documents, so per-project updates can use a MongoDB version check. Files use a separate collection. Existing Habraac collections and documents are retained.

Create the additive indexes using the configured backend URI:

```sh
node --env-file=backend/.env.local backend/projects-indexes.mjs
```

## Email and scheduled reminders

Copy the variable names from [the sample configuration](backend/projects-config/.env.example) to `backend/.env.local` or the deployment service.

- `HABRAAC_PUBLIC_URL` is the public HTTPS frontend origin. The development machine can use a loopback address, but remote recipients need a reachable HTTPS origin.
- `RESEND_API_KEY` and `PROJECT_EMAIL_FROM` use a Resend API key and a sender on your verified domain.
- `PROJECT_GUEST_OTP_SECRET` protects stored codes. `PROJECT_JOBS_SECRET` authenticates the scheduler. Use separate random values of at least 32 characters.
- `PROJECT_JOBS_URL` optionally points the worker at a different reachable backend.

Run the worker as a supervised process in production. It checks custom reminders and upcoming or overdue deadlines every minute.

```sh
node --env-file-if-exists=backend/.env.local backend/projects-reminders.mjs
```

If your infrastructure already provides scheduling, call `POST /api/projects/jobs` with the `x-habraac: 1` header and `Authorization: Bearer $PROJECT_JOBS_SECRET` once a minute. Use either the worker or the scheduler.

## Testing

```sh
npm run build
node backend/tests/projects.test.mjs
```

Set `PROJECTS_TEST_MONGODB_URI` to an account allowed to create and drop a uniquely named test database. The test captures provider requests in a temporary file and sends no real mail. It checks project scoping, OTP verification, guest access, private downloads, reviews, revocation and reminder deduplication.
