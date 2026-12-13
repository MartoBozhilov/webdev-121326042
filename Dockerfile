# Stage 1: build the React front end.
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# Stage 2: the server, with production dependencies only.
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src/ src/
COPY migrations/ migrations/
COPY scripts/ scripts/
COPY mcp-server/ mcp-server/
COPY --from=web /web/dist web/dist
USER node
EXPOSE 3000
# Runs pending migrations, then starts the app.
CMD ["npm", "start"]
