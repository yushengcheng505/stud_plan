BEGIN;

CREATE TYPE "Role" AS ENUM ('STUDENT', 'TEACHER');

CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "login" VARCHAR(32) NOT NULL,
    "passwordHash" TEXT,
    "role" "Role" NOT NULL DEFAULT 'STUDENT',
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_login_key" ON "User"("login");
INSERT INTO "User" ("id", "login", "role") VALUES ('00000000-0000-4000-8000-000000000001', 'teacher', 'TEACHER');

ALTER TABLE "Task" ADD COLUMN "teacherId" UUID;
UPDATE "Task" SET "teacherId" = '00000000-0000-4000-8000-000000000001';
ALTER TABLE "Task" ALTER COLUMN "teacherId" SET NOT NULL;
CREATE INDEX "Task_teacherId_idx" ON "Task"("teacherId");
ALTER TABLE "Task" ADD CONSTRAINT "Task_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "TaskCompletion" (
    "taskId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    CONSTRAINT "TaskCompletion_pkey" PRIMARY KEY ("taskId", "studentId"),
    CONSTRAINT "TaskCompletion_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskCompletion_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TaskCompletion_studentId_idx" ON "TaskCompletion"("studentId");

COMMIT;
