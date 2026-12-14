FROM node:20-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY . .
# Persist the WhatsApp session across restarts by mounting a volume at /app/auth
VOLUME ["/app/auth"]
EXPOSE 8080
CMD ["node", "server.js"]
