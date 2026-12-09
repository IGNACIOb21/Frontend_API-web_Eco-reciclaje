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
ARG VITE_API_URL=http://localhost:3000
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-seguridad.conf /etc/nginx/snippets/seguridad.conf
# La CSP solo permite conectarse a la API con la que se compiló el panel.
RUN sed -i "s#__API_URL__#${VITE_API_URL%/}#" /etc/nginx/snippets/seguridad.conf \
 && nginx -t
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
