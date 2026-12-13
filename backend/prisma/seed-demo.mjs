import 'dotenv/config';
import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import pg from 'pg';
import { disciplines, group, studentLogins, studentPassword } from './demo-data.mjs';

const deriveKey = promisify(scrypt);

function localClient() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled in production.');
  let url;
  try {
    url = new URL(process.env.DATABASE_URL);
  } catch {
    throw new Error('Set DATABASE_URL to your local StudPlan database before seeding.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.searchParams.has('host')) {
    throw new Error('Demo seeding only supports PostgreSQL on localhost.');
  }
  return new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 5000 });
}

async function ensureAccount(db, login, role, password, passwordEnv) {
  const { rows: [user] } = await db.query('SELECT id, role, "groupId", "passwordHash" IS NOT NULL AS "hasPassword" FROM "User" WHERE login = $1 FOR UPDATE', [login]);
  if (user && user.role !== role) throw new Error(`Account ${login} already exists with a different role.`);
  if (user?.hasPassword) return user;
  if (!password || password.length < 8 || password.length > 128) {
    throw new Error(`Set ${passwordEnv} to a password of 8–128 characters for ${login}.`);
  }
  const salt = randomBytes(16).toString('hex');
  const hash = `${salt}:${(await deriveKey(password, salt, 64)).toString('hex')}`;
  if (user) {
    await db.query('UPDATE "User" SET "passwordHash" = $2 WHERE id = $1', [user.id, hash]);
    return user;
  }
  const { rows: [created] } = await db.query('INSERT INTO "User" (id, login, role, "passwordHash") VALUES (gen_random_uuid(), $1, $2, $3) RETURNING id, "groupId"', [login, role, hash]);
  return created;
}

async function seedDemo(db) {
  const teachers = new Map();
  for (const { teacher: { login, passwordEnv } } of disciplines) {
    teachers.set(login, await ensureAccount(db, login, 'TEACHER', process.env[passwordEnv], passwordEnv));
  }
  const owner = teachers.get('teacher').id;
  const { rowCount } = await db.query('INSERT INTO "StudyGroup" (id, name, "inviteCode", "teacherId") VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING', [group.id, group.name, group.inviteCode, owner]);
  const isNewGroup = rowCount === 1;
  const { rows: [savedGroup] } = await db.query('SELECT name, "inviteCode", "teacherId" FROM "StudyGroup" WHERE id = $1', [group.id]);
  if (savedGroup.teacherId !== owner) throw new Error('The demo group already belongs to another instructor.');
  await db.query('INSERT INTO "GroupTeacher" ("groupId", "teacherId") VALUES ($1, $2) ON CONFLICT DO NOTHING', [group.id, teachers.get('teacher2').id]);

  const students = new Map();
  for (const login of studentLogins) {
    const user = await ensureAccount(db, login, 'STUDENT', studentPassword);
    if (user.groupId && user.groupId !== group.id) throw new Error(`Account ${login} already belongs to a different study group.`);
    if (!user.groupId) await db.query('UPDATE "User" SET "groupId" = $2 WHERE id = $1', [user.id, group.id]);
    students.set(login, user.id);
  }

  for (const discipline of disciplines) {
    const teacherId = teachers.get(discipline.teacher.login).id;
    await db.query('INSERT INTO "Discipline" (id, name, "teacherId") VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING', [discipline.id, discipline.name, teacherId]);
    await db.query('INSERT INTO "DisciplineGroup" ("disciplineId", "groupId") VALUES ($1, $2) ON CONFLICT DO NOTHING', [discipline.id, group.id]);
    for (const material of discipline.materials) {
      await db.query('INSERT INTO "Material" (id, "disciplineId", topic, title, body) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING', [material.id, discipline.id, material.topic, material.title, material.body]);
    }
    for (const task of discipline.tasks) {
      await db.query(`INSERT INTO "Task" (id, title, subject, description, deadline, priority, "teacherId", "disciplineId")
        VALUES ($1, $2, $3, $4, CURRENT_DATE + $5::int, $6, $7, $8) ON CONFLICT (id) DO NOTHING`,
      [task.id, task.title, discipline.name, task.description, task.dueInDays, task.priority, teacherId, discipline.id]);
      await db.query('INSERT INTO "TaskGroup" ("taskId", "groupId") VALUES ($1, $2) ON CONFLICT DO NOTHING', [task.id, group.id]);
      if (isNewGroup) {
        for (const login of task.completedBy ?? []) {
          await db.query('INSERT INTO "TaskCompletion" ("taskId", "studentId") VALUES ($1, $2) ON CONFLICT DO NOTHING', [task.id, students.get(login)]);
        }
      }
    }
    if (discipline.quiz) {
      const { id, title, dueInDays, questions, sample } = discipline.quiz;
      const quiz = await db.query(`INSERT INTO "Quiz" (id, "disciplineId", title, deadline, questions)
        VALUES ($1, $2, $3, CURRENT_DATE + $4::int, $5::jsonb) ON CONFLICT (id) DO NOTHING`, [id, discipline.id, title, dueInDays, JSON.stringify(questions)]);
      if (isNewGroup && quiz.rowCount === 1) {
        const score = questions.filter((question, index) => question.correct === sample.answers[index]).length;
        await db.query(`INSERT INTO "QuizAttempt" ("quizId", "studentId", answers, "submittedAt", score)
          VALUES ($1, $2, $3, CURRENT_TIMESTAMP, $4) ON CONFLICT DO NOTHING`, [id, students.get(sample.student), sample.answers, score]);
      }
    }
  }
  return savedGroup;
}

async function main() {
  const db = localClient();
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query("SET LOCAL lock_timeout = '5s'");
    await db.query('SELECT pg_advisory_xact_lock(126276897, 1)');
    const { name, inviteCode } = await seedDemo(db);
    await db.query('COMMIT');
    console.log(`Demo group ready: ${name}. Invite code: ${inviteCode}.`);
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(`Demo seed failed: ${error.message}`);
  process.exitCode = 1;
});
