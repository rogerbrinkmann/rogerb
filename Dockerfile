FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY tools/ ./tools/
USER node
CMD ["node", "tools/cloud-events.js"]
