FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY package*.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
ENV SCARF_ANALYTICS=false NEXT_TELEMETRY_DISABLED=1
RUN npm ci --ignore-scripts
COPY --chown=node:node backend ./backend
COPY --chown=node:node database/migrations ./database/migrations
COPY --chown=node:node database/seeds ./database/seeds

FROM base AS web
COPY --chown=node:node frontend ./frontend
RUN chown node:node /app/frontend
USER node
ENV API_ORIGIN=http://api:4000
RUN npm run build -w frontend
CMD ["npm","run","start","-w","frontend","--","--hostname","0.0.0.0"]

FROM base AS api
USER node

