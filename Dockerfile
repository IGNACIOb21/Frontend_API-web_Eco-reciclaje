# Panel de Rebin: se compila con Vite y se sirve como archivos estáticos con nginx.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Las variables VITE_ quedan dentro del JavaScript al compilar: nunca pongas secretos aquí.
ARG VITE_API_URL=http://localhost:3000
ARG VITE_API_SIMULADA=false
ENV VITE_API_URL=$VITE_API_URL VITE_API_SIMULADA=$VITE_API_SIMULADA
RUN npm run build

FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
