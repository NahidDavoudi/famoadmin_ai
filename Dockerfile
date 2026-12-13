# Stage 1: Build the React + TypeScript application
FROM node:20-alpine AS builder

WORKDIR /app

# Accept build-time environment variables for Vite and target workspace
ARG APP_WORKSPACE=admin
ARG VITE_APP_URL=https://admin.famoacademy.ir
ARG VITE_API_BASE=https://api.famoacademy.ir/api/v1
ARG VITE_MAIN_SITE_URL=https://famoacademy.ir
ARG VITE_AUTH_URL=https://auth.famoacademy.ir
ENV VITE_APP_URL=$VITE_APP_URL
ENV VITE_API_BASE=$VITE_API_BASE
ENV VITE_MAIN_SITE_URL=$VITE_MAIN_SITE_URL
ENV VITE_AUTH_URL=$VITE_AUTH_URL

# Install dependencies without glibc-locked optional deps so Alpine/MUSL resolves
# native binaries (@rollup/rollup-linux-x64-musl, @tailwindcss/oxide-linux-x64-musl, lightningcss-linux-x64-musl)
COPY package.json ./
COPY apps/admin/package.json ./apps/admin/package.json
COPY apps/internal-manager/package.json ./apps/internal-manager/package.json
COPY apps/teacher/package.json ./apps/teacher/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
RUN rm -rf node_modules package-lock.json \
    && npm install --no-audit --no-fund

# Copy source code and build production bundle for the selected workspace
COPY . .
RUN npm run build:${APP_WORKSPACE}

# Stage 2: Serve static files with Nginx
FROM nginx:stable-alpine

ARG APP_WORKSPACE=admin
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/${APP_WORKSPACE}/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
