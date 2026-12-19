FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
COPY backend ./backend
COPY frontend ./frontend
RUN --mount=type=secret,id=registry_ca if [ -f /run/secrets/registry_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/registry_ca; fi; npm ci --no-audit && npm cache clean --force && npm run build && chmod -R a+rX /app && chown -R node:node /app/frontend/.next /app/backend/.next
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm","run","serve"]
