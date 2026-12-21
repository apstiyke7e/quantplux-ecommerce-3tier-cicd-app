FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY api/package*.json ./
RUN npm install --omit=dev
COPY api/src ./src
EXPOSE 3000
USER node
CMD ["npm", "start"]
