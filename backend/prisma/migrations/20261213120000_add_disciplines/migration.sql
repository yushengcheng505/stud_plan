BEGIN;

CREATE TABLE "GroupTeacher" (
    "groupId" UUID NOT NULL REFERENCES "StudyGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "teacherId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY ("groupId", "teacherId")
);
CREATE INDEX "GroupTeacher_teacherId_idx" ON "GroupTeacher"("teacherId");

CREATE TABLE "Discipline" (
    "id" UUID PRIMARY KEY,
    "name" VARCHAR(80) NOT NULL,
    "teacherId" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Discipline_teacherId_name_key" ON "Discipline"("teacherId", "name");

CREATE TABLE "DisciplineGroup" (
    "disciplineId" UUID NOT NULL REFERENCES "Discipline"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "groupId" UUID NOT NULL REFERENCES "StudyGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY ("disciplineId", "groupId")
);
CREATE INDEX "DisciplineGroup_groupId_idx" ON "DisciplineGroup"("groupId");

CREATE TABLE "Material" (
    "id" UUID PRIMARY KEY,
    "disciplineId" UUID NOT NULL REFERENCES "Discipline"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "topic" VARCHAR(100) NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "body" VARCHAR(4000) NOT NULL DEFAULT '',
    "url" VARCHAR(1000)
);
CREATE INDEX "Material_disciplineId_idx" ON "Material"("disciplineId");

CREATE TABLE "Quiz" (
    "id" UUID PRIMARY KEY,
    "disciplineId" UUID NOT NULL REFERENCES "Discipline"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "title" VARCHAR(140) NOT NULL,
    "deadline" DATE NOT NULL,
    "questions" JSONB NOT NULL
);
CREATE INDEX "Quiz_disciplineId_idx" ON "Quiz"("disciplineId");

CREATE TABLE "QuizAttempt" (
    "quizId" UUID NOT NULL REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "studentId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "answers" INTEGER[],
    "submittedAt" TIMESTAMP(3),
    "score" INTEGER,
    PRIMARY KEY ("quizId", "studentId")
);
CREATE INDEX "QuizAttempt_studentId_idx" ON "QuizAttempt"("studentId");

ALTER TABLE "Task" ADD COLUMN "disciplineId" UUID REFERENCES "Discipline"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Task_disciplineId_idx" ON "Task"("disciplineId");

INSERT INTO "Discipline" ("id", "teacherId", "name")
SELECT gen_random_uuid(), "teacherId", "subject" FROM (SELECT DISTINCT "teacherId", "subject" FROM "Task") AS subjects;
UPDATE "Task" AS task SET "disciplineId" = discipline."id"
FROM "Discipline" AS discipline WHERE discipline."teacherId" = task."teacherId" AND discipline."name" = task."subject";
INSERT INTO "DisciplineGroup" ("disciplineId", "groupId")
SELECT DISTINCT task."disciplineId", assignment."groupId" FROM "Task" AS task
JOIN "TaskGroup" AS assignment ON assignment."taskId" = task."id";

COMMIT;
