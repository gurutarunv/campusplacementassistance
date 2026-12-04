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

## 2. Live Deployment: Vercel (frontend) + Render (backend) + hosted MySQL

The Vercel site is only the React frontend. Logins, jobs and applications need the
Spring Boot backend running on a public HTTPS address, plus a MySQL 8 database.

### Step 1: Create a MySQL 8 database
Any hosted MySQL 8 works (e.g. Railway, Aiven Developer plan, TiDB Cloud, a VPS).
Note its JDBC URL, user and password. The URL looks like:
```
jdbc:mysql://HOST:PORT/campus_placement_db?sslMode=REQUIRED&serverTimezone=UTC
```
(Use the SSL options your provider documents.) The schema is created automatically by Flyway on first start.

### Step 2: Deploy the backend on Render
1. Render dashboard -> **New -> Blueprint** -> select this GitHub repository (it uses `render.yaml`).
2. Fill in the secret values it asks for: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`,
   `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ characters). `JWT_SECRET` is generated for you.
3. Wait for the deploy, then open `https://<your-service>.onrender.com/actuator/health`.
   It should show `{"status":"UP"}`.

Free Render services sleep after ~15 minutes idle; the first request after that takes ~30-60 seconds.
Their disk is not persistent, so uploaded resume PDFs are lost on redeploy unless you add a Render Disk
(paid) mounted at the `UPLOAD_DIR` path.

### Step 3: Point the Vercel frontend at the backend
1. Vercel -> Project -> **Settings -> Environment Variables**:
   `VITE_API_BASE_URL = https://<your-service>.onrender.com/api/v1` (Production).
2. **Redeploy** the latest production deployment (Vite reads this value at build time).
3. If your frontend URL differs from `https://campusplacementassistance.vercel.app`, add it to
   `CORS_ALLOWED_ORIGINS` on Render (comma-separated).

### Step 4: Sign in
Log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Students and recruiters register through Sign Up;
approve new recruiter companies from the Admin console. (The `Admin@123`-style demo accounts exist
only in the local dev profile.)

---

## 3. Standalone Cloud Deployment (Render, AWS, Railway, Heroku)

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
