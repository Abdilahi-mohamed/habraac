# Habraac • private planner

## Bilowga

Ku rakib Node.js 22.12+ ama 24 LTS iyo MongoDB Community (ama Docker Desktop). Ka fur terminal folder-ka Habraac ee package.json ku jiro.

1. Run `npm ci` to install both Next.js apps.
2. Start your local MongoDB service. If using Docker instead, run `docker compose -f backend/compose.yaml up -d`. Only one database should use port 27017.
3. Run `npm run setup` once. Use username abdilahi. Save the generated owner password privately. This creates backend/.env.local and refuses to overwrite it. For Atlas replace MONGODB_URI with your private connection string including the database name /habraac. Restart after changing it.
4. Run `npm run dev`. Open http://127.0.0.1:3000 and sign in. The backend listens on 127.0.0.1:3001. First compilation may take a moment.
5. Click the H avatar, enter a display name, select a JPG, PNG or WebP up to 8 MB and save. The app stores a square 300px JPEG. Use the same dialog to replace or remove it.
6. Stop with Ctrl+C. For a local production build stop dev first, run `npm run build`, then `npm start`.

## Using Habraac

Start with New task and the + in Habits. Habits repeat daily from the start date. Calendar is a date-based agenda. Selecting a date lets you add tasks and check off habits for that date. Entries open for editing. Deleting a habit removes its history. Focus sessions must be saved when finished and the running timer resets on reload. Use Reviews for daily or weekly reflections. The score uses task completion (30), habit completion (30), focus up to 60 minutes (15), journal (10), planning at least one task (10) and review (5). Empty task and habit groups drop out of the denominator. Dates follow the browser's local time.

Settings exports plain JSON including private writing and the profile picture. Store backups securely. Restore merges records by ID, replacing matching records. Import only your own exports. A failed restore may partially apply. Use Settings to sign out.

## Structure and limits

- `frontend/app` contains the dashboard, navigation and responsive styles. `frontend/components` contains form, photo, timer and client data helpers. `frontend/public` contains original landscape artwork.
- `backend/app/api` defines the HTTP routes (`route.js`). Each route delegates to `backend/controllers` for request handling and response decisions. `backend/services` handles authentication, cookies and HTTP responses; `backend/models` validates entries; `backend/repositories` performs MongoDB queries; `backend/config` creates the MongoDB connection. The single-owner app uses `entries` and `sessions` collections.
- Main backend flow: `app/api/data/route.js` → `controllers/data.js` → `repositories/entries.js` → MongoDB. The session endpoint follows the same route → controller pattern and calls the session/auth services.
- Root `package.json` defines npm workspaces for both apps; `backend/.env.local` holds local configuration and is excluded from Git and Docker build context. `Dockerfile`, root `compose.yaml` and `DEPLOY.md` describe the production container and deployment.
- Root scripts and npm lockfile manage both workspaces. Run commands from this folder.

## Windows

Extract all, then double-click Install-Habraac.cmd beside the habraac directory. The installer creates C:\Users\Abdilahi\Desktop\projects\habraac and refuses to replace an existing folder. Node 24 LTS is recommended. For a local database install MongoDB Community or start Docker Desktop and run docker compose -f backend/compose.yaml up -d. For Atlas see DEPLOY.md. Start-Habraac.cmd checks the database before starting the apps.

## Additional modules

Use Tasks and Projects as boards. Drag entries between columns or open one to change status. Finance tracks USD income, expenses and balance. Health records measurements. Learning records progress by percentage. Notifications lists due and overdue items inside the app. Settings includes manual backups. Browser push, scheduled backups and password recovery by email are not included.

See DEPLOY.md for production and backend/.env.example for environment variables.
