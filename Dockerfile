FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public
USER node
ENV PORT=8080 NODE_ENV=production
EXPOSE 8080
CMD ["node","src/server.js"]
