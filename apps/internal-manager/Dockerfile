# Stage 1: Environment-independent build of @famo/internal-manager
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json tsconfig.json ./
COPY apps/admin/package.json ./apps/admin/package.json
COPY apps/internal-manager/package.json ./apps/internal-manager/package.json
COPY apps/teacher/package.json ./apps/teacher/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
COPY packages/feature-core/package.json ./packages/feature-core/package.json
COPY packages/feature-tuition/package.json ./packages/feature-tuition/package.json
COPY packages/feature-students/package.json ./packages/feature-students/package.json
COPY packages/feature-exams/package.json ./packages/feature-exams/package.json
COPY packages/feature-appointments/package.json ./packages/feature-appointments/package.json

# Install dependencies without glibc-locked optional deps so Alpine/musl resolves native binaries
RUN rm -rf node_modules package-lock.json \
    && npm install --no-audit --no-fund

COPY packages ./packages
COPY apps/internal-manager ./apps/internal-manager

RUN npm run build:internal-manager

# Stage 2: Minimal static Nginx runtime with runtime /env.js entrypoint
FROM nginx:stable-alpine

COPY apps/internal-manager/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/internal-manager/dist /usr/share/nginx/html
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

ENV API_BASE=/api/v1
ENV AUTH_URL=https://auth.famoacademy.ir
ENV MAIN_SITE_URL=https://famoacademy.ir
ENV TEACHER_URL=https://teacher.famoacademy.ir

EXPOSE 80

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
