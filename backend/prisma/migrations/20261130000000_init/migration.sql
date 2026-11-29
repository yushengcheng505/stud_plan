CREATE SCHEMA IF NOT EXISTS "public";

CREATE TYPE "Priority" AS ENUM ('low', 'medium', 'high');

CREATE TABLE "Task" (
    "id" UUID NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "subject" VARCHAR(80) NOT NULL,
    "description" VARCHAR(2000) NOT NULL DEFAULT '',
    "deadline" DATE NOT NULL,
    "priority" "Priority" NOT NULL DEFAULT 'medium',
    "completed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);
