# Deployment Guide: Campus Placement Assistance

## 1. Containerized Deployment with Docker & Docker Compose

The repository includes multi-stage Dockerfiles and a `docker-compose.yml` to orchestrate MySQL 8.0, the Spring Boot API, and the React frontend.

### Running with Docker Compose:
```bash
cp .env.example .env   # then fill in the secrets (see below)
docker compose up --build -d
```

Required values in `.env` (compose refuses to start without them):
`DB_USERNAME`, `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `JWT_SECRET` (`openssl rand -hex 32`).
Set `ADMIN_EMAIL` / `ADMIN_PASSWORD` (12+ chars) on first start to create the placement admin.
Uploaded resumes are stored in the `resume_uploads` volume and survive rebuilds.

> **Upgrading an existing MySQL volume:** earlier versions failed at Flyway migration V3 on MySQL
> after applying the demo seed (V2) with public passwords. Such a database never started successfully;
> recreate it with `docker compose down -v` before deploying this version.

### Services Started:
1. **`mysql-db`**: MySQL 8.0 instance running on port `3306` with persistent volume mount.
2. **`backend-api`**: Multi-stage Java 21 build running Spring Boot on port `8080`.
3. **`frontend-app`**: Nginx Alpine container serving optimized React build on port `80` (or mapped to port `3000`).

---

## 2. Standalone Cloud Deployment (Render, AWS, Railway, Heroku)

### Backend Deployment (e.g., Render / Railway / AWS Elastic Beanstalk):
1. **Build Command:** `./mvnw clean package -DskipTests`
2. **Start Command:** `java -jar target/campus-placement-assistance-0.0.1-SNAPSHOT.jar`
3. **Environment Variables:**
   - `SPRING_PROFILES_ACTIVE=prod`
   - `DB_HOST=<cloud_mysql_host>`
   - `DB_PORT=3306`
   - `DB_NAME=campus_placement_db`
   - `DB_USERNAME=<cloud_mysql_user>`
   - `DB_PASSWORD=<cloud_mysql_password>`
   - `JWT_SECRET=<64_char_secure_random_key>` (required; the app refuses to start without it)
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` (first start only: creates the placement admin)
   - `UPLOAD_DIR=<persistent disk path>` (resume PDFs; must survive redeploys)

### Frontend Deployment (e.g., Vercel / Netlify / Cloudflare Pages):
1. **Build Command:** `npm run build`
2. **Publish Directory:** `dist`
3. **Environment Variable:**
   - `VITE_API_BASE_URL=https://your-backend-api.onrender.com/api/v1`
