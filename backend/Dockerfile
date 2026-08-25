FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

# @xenova/transformers downloads the MiniLM model (~90MB) from the Hugging
# Face hub on first use and caches it under /app/.cache - no build-time
# download needed, first embedding call is just a bit slower.
ENV PORT=5000
EXPOSE 5000

CMD ["node", "server.js"]
