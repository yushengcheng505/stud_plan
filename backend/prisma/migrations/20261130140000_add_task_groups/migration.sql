BEGIN;

CREATE TABLE "TaskGroup" (
    "taskId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    CONSTRAINT "TaskGroup_pkey" PRIMARY KEY ("taskId", "groupId"),
    CONSTRAINT "TaskGroup_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "StudyGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "TaskGroup_groupId_idx" ON "TaskGroup"("groupId");

INSERT INTO "TaskGroup" ("taskId", "groupId")
SELECT "id", "groupId" FROM "Task" WHERE "groupId" IS NOT NULL;

ALTER TABLE "Task" DROP COLUMN "groupId";

COMMIT;
