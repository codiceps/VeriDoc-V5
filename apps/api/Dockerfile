FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY assets ./assets
USER node
ENV NODE_ENV=production
CMD ["node", "--import", "tsx", "src/server.ts"]
