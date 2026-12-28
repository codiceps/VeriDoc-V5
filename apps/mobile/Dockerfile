FROM node:22-slim
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci && npm cache clean --force
COPY --chown=node:node . .
# Files in the image never change, so there is nothing to watch.
ENV CI=1
CMD ["npx", "expo", "start"]
