FROM node:20-slim

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

# Pack the embedding model (~23MB) and a ready-made index of the demo repo into
# the image, so a fresh server neither downloads the model nor indexes anything
# before it can answer. Render passes RENDER_GIT_COMMIT as a build argument.
ENV MODEL_CACHE_DIR=/app/model-cache
ARG RENDER_GIT_COMMIT=main
RUN DEMO_REF=$RENDER_GIT_COMMIT node scripts/build-demo-index.js

ENV PORT=5000
EXPOSE 5000

CMD ["node", "server.js"]
