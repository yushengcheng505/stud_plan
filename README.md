# СтудПлан

Некоммерческий учебный планировщик. `frontend/` — Next.js, `backend/` — NestJS и Prisma, `presentation/` — материалы проекта. Браузер обращается к `/api/tasks` на Next.js, а Next.js передаёт запросы в NestJS. Задания хранятся в PostgreSQL.

## Запуск через Docker Compose

Требуются Node.js 24, pnpm 11 и Docker Compose. Из корня репозитория:

```bash
pnpm install --frozen-lockfile
docker compose up -d --wait db
cp -n backend/.env.example backend/.env
pnpm db:migrate
pnpm dev
```

Откройте `http://localhost:3000`. API слушает `127.0.0.1:3001`, PostgreSQL — `127.0.0.1:5433`. Для своей базы укажите `DATABASE_URL` в `backend/.env`. При смене адреса NestJS задайте `BACKEND_URL` для Next.js до запуска dev-сервера или сборки. Данные Docker Compose сохраняются в томе `studplan-db`.

## NixOS без Docker

```bash
nix shell nixpkgs#postgresql_17 nixpkgs#prisma-engines_7
export PRISMA_SCHEMA_ENGINE_BINARY="$(command -v schema-engine)"
initdb --auth=trust -D .postgres
pg_ctl -D .postgres -o '-h 127.0.0.1 -p 5433 -k /tmp' -w start
createuser -h 127.0.0.1 -p 5433 studplan
createdb -h 127.0.0.1 -p 5433 -O studplan studplan
cp -n backend/.env.example backend/.env
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

`initdb`, `createuser` и `createdb` нужны только при первом запуске. В следующих сессиях снова войдите в `nix shell`, задайте путь к движку Prisma и запустите кластер через `pg_ctl`. Для остановки кластера: `pg_ctl -D .postgres -m fast stop`. Этот локальный кластер с `trust` предназначен только для разработки на доверенной машине; не выставляйте его наружу.

## Проверка сборки

```bash
pnpm lint
pnpm build
pnpm start
```

API: `GET /api/tasks`, `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id`. Дедлайны передаются как `YYYY-MM-DD`. Пустая база начинает с пустого списка. Старые записи из `localStorage` не удаляются и не переносятся автоматически. Это локальная демонстрационная версия с одним общим списком; перед публичным размещением нужны авторизация и разграничение доступа к заданиям.
