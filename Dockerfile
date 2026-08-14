FROM node:22-alpine AS miniapp-build
WORKDIR /build/miniapp
COPY miniapp/package*.json ./
RUN npm ci
COPY miniapp/ ./
COPY scripts/patch-vite-html.cjs /build/scripts/patch-vite-html.cjs
RUN npm run build

FROM node:22-alpine AS dashboard-build
WORKDIR /build/dashboard
COPY dashboard/package*.json ./
RUN npm ci
COPY dashboard/ ./
COPY scripts/patch-vite-html.cjs /build/scripts/patch-vite-html.cjs
RUN npm run build

FROM node:22-alpine AS app
WORKDIR /app/backend
RUN apk add --no-cache openssl ca-certificates
COPY deploy/certs/russian-trusted-root-ca.crt /usr/local/share/ca-certificates/russian-trusted-root-ca.crt
RUN update-ca-certificates
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npx prisma generate
COPY --from=miniapp-build /build/miniapp/dist /app/miniapp/dist
COPY --from=dashboard-build /build/dashboard/dist /app/dashboard/dist
ENV NODE_ENV=production
ENV PORT=3001
ENV NODE_EXTRA_CA_CERTS=/usr/local/share/ca-certificates/russian-trusted-root-ca.crt
EXPOSE 3001
USER node
CMD ["sh", "-c", "npm run db:migrate && npm run start"]
