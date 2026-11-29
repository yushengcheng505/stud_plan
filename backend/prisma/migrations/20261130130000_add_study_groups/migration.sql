BEGIN;

CREATE TABLE "StudyGroup" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "inviteCode" VARCHAR(12) NOT NULL,
    "teacherId" UUID NOT NULL,
    CONSTRAINT "StudyGroup_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StudyGroup_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "StudyGroup_inviteCode_key" ON "StudyGroup"("inviteCode");
CREATE INDEX "StudyGroup_teacherId_idx" ON "StudyGroup"("teacherId");

ALTER TABLE "User" ADD COLUMN "groupId" UUID;
ALTER TABLE "User" ADD CONSTRAINT "User_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "StudyGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "User_groupId_idx" ON "User"("groupId");

ALTER TABLE "Task" ADD COLUMN "groupId" UUID;
ALTER TABLE "Task" ADD CONSTRAINT "Task_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "StudyGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Task_groupId_idx" ON "Task"("groupId");

COMMIT;
