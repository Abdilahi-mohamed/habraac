# Single-host deployment

Use Node 24 LTS or the Dockerfile in this directory. Both Next apps run in the same container. The public frontend listens on port 3000 and forwards /api to 127.0.0.1:3001. Do not publish port 3001. No frontend secrets or NEXT_PUBLIC variables are required.

1. Create a private Atlas project and a free cluster if eligible. Create a new app database user with readWrite on habraac only. Allowlist the server's outbound IP. For local testing add just your current public IP. Avoid opening the database to the entire internet.
2. Copy the Atlas Drivers URI, URL-encode the database credentials, and include the database name before the query. Example format only
   mongodb+srv://USER:ENCODED_PASSWORD@CLUSTER.mongodb.net/habraac?retryWrites=true&w=majority
3. Run npm ci and npm run setup once on a trusted machine. Store the printed app password privately. Put the URI into backend/.env.local. The app owner's username and salted password hash are separate from Atlas credentials. Do not upload this file or include it in the Docker build context. Keep HTTPS_ONLY=false only for direct local HTTP.
4. Set HTTPS_ONLY=true for deployment. Inject MONGODB_URI, OWNER_USERNAME, OWNER_HASH and HTTPS_ONLY via your provider's secret settings or keep backend/.env.local on the Docker host with restricted permissions. Never use the demo password. Run npm run check to test connectivity and index permissions.
5. Run docker compose up -d --build from the root on a server with Docker Compose. Put a TLS reverse proxy on the same host forwarding to 127.0.0.1:3000. Example Caddyfile

       planner.example.com {
           reverse_proxy 127.0.0.1:3000
       }

   Replace the example hostname and configure DNS and firewall for HTTPS. On a managed Docker service use the Dockerfile with internal port 3000 and HTTPS ingress. No separate frontend deployment is required.
6. Verify the sign-in page over HTTPS, add a test note, reload and delete the note. Sign out. Configure regular encrypted backups separately and test recovery. Before an upgrade take a backup and keep the previous image.

For non-container hosts use npm run build then npm run serve behind HTTPS with port 3000 protected by the firewall. For localhost use npm start after building. The login limit is 15 attempts per five-minute window for the whole account. One active session expires after 24 hours. Settings exports unencrypted JSON. Treat it as private. The preview database and login do not move to the installed app.
