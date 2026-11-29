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

## Вход и роли

- Студент создаёт аккаунт на экране входа и вводит код приглашения от преподавателя. Он видит задания только своей группы и отмечает выполнение только для себя. В демо можно вступить в одну группу; смены группы нет.
- Преподаватель входит как `teacher` с паролем из `DEMO_TEACHER_PASSWORD` в `backend/.env` (в `.env.example` указан локальный демо-пароль). Если `.env` уже был создан раньше, добавьте эту переменную перед перезапуском NestJS. Преподаватель видит и меняет только свои задания.
- Сессия действует 8 часов или до перезапуска NestJS. Аккаунты, задания и личные отметки хранятся в PostgreSQL.

## Учебные группы

Преподаватель создаёт группы в блоке «Учебные группы», передаёт студентам коды из 12 символов и отмечает одну или несколько своих групп при добавлении задания. Задание создаётся один раз и появляется во всех выбранных группах. Через «Изменить» можно опубликовать его и для других групп, не снимая с публикации в уже выбранных. На карточке для каждой группы отдельно видно «Выполнили N из M»: это число личных отметок, не оценки. Чтобы увидеть новые отметки, обновите страницу.

Поиск по названию в форме не сбрасывает выбранные группы. На карточке показаны первые три группы, остальные можно раскрыть. Фильтр в разделе «Мои задания» оставляет задания выбранной группы и выводит её прогресс первым на карточке.

Миграция сохраняет назначения и личные отметки. Задания без группы видны только преподавателю, пока он не выберет хотя бы одну группу через «Изменить». Старые общие отметки не считаются выполнением. Задания из `localStorage` автоматически не переносятся.

API входа: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`. API групп: `GET /api/groups`, `POST /api/groups`, `POST /api/groups/join`. API заданий: `GET /api/tasks`, `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id`, `PATCH /api/tasks/:id/completion`. Дедлайны передаются как `YYYY-MM-DD`.

Версия предназначена для локальной демонстрации. Не выставляйте её с демо-паролем наружу. Для публичного запуска, помимо HTTPS и `SESSION_COOKIE_SECURE=true`, нужны ограничение попыток входа и постоянное хранилище сессий.
