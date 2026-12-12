# OpsVault Daily & Dev Cheatsheet

## 1. Load Backend Env Vars & Run Spring Boot
cd ~/client_projects/ops-vault/backend
set -a && source .env && set +a
mvn spring-boot:run

## 2. Run React Frontend
cd ~/client_projects/ops-vault/frontend
npm run dev

## 3. Add a Schema Change Later (Flyway)
1. Never edit V1, V2, or V3 once applied.
2. Create backend/src/main/resources/db/migration/V4__describe_change.sql
3. Restart Spring Boot — Flyway applies it automatically.

## 4. Useful Endpoints (Local)
- Health:  http://localhost:8080/actuator/health
- Swagger: http://localhost:8080/swagger-ui.html
- Modules: http://localhost:8080/api/v1/modules