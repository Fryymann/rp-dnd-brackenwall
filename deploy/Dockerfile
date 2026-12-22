# The table app with its content, map files and exports. Build from the repo root:
#   docker build -f deploy/Dockerfile -t brackenwall .
# The image holds DM-only content: keep it on your own machines. No passwords or keys go in it.
FROM node:24-slim AS build
WORKDIR /repo/app
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app/ ./
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production BW_HOST=0.0.0.0 PORT=4850 BW_DATA_DIR=/data
WORKDIR /repo/app
COPY --from=build /repo/app/build ./build
COPY app/package.json ./
COPY app/scripts/serve.mjs app/scripts/backup.mjs app/scripts/duckdns.mjs ./scripts/
COPY app/outline ./outline
COPY content ../content
COPY dnd_beyond_exports ../dnd_beyond_exports
COPY assets/Working/A-v4-brackenwall-illustrated.png assets/Working/A-v4-street-atlas.svg ../assets/Working/
COPY assets/DM-Only/A-v4-street-atlas.coords.json ../assets/DM-Only/
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4850
CMD ["node", "scripts/serve.mjs"]
