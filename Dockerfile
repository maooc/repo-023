FROM node:20-bookworm

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY . .
RUN npx prisma generate
RUN npm run build

RUN git init \
    && git config user.email "docker@example.com" \
    && git config user.name "Docker Baseline" \
    && git add . \
    && git commit -m "Initial project state"

EXPOSE 3000

ENV DATABASE_URL=file:./dev.db
ENV PORT=3000
ENV ENABLE_MQTT=false
ENV ENABLE_TIMESERIES=false

CMD ["sh", "-c", "set -e; npx prisma db push; exec npm start"]
