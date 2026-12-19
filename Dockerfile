FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY assets ./assets
COPY server ./server
COPY scripts ./scripts
COPY index.html manifest.webmanifest sw.js app-icon.svg app-icon-192.png app-icon-512.png ./
COPY ["Project Updates.pdf", "./"]
RUN mkdir -p /data/uploads && chown -R node:node /app /data
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/bizyako.sqlite UPLOAD_DIR=/data/uploads
USER node
EXPOSE 3000
CMD ["node","server/server.mjs"]
