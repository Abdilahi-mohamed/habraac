import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) throw Error("Set MONGODB_URI before creating Projects indexes.");
const client = new MongoClient(uri);
try {
  const db = client.db();
  await db.collection("habraac_projects").createIndexes([
    { key: { owner: 1, deleted: 1 }, name: "project_owner" },
    { key: { members: 1, deleted: 1 }, name: "project_members" },
    {
      key: { "tasks.assignee.email": 1, deleted: 1 },
      name: "project_guest_email",
    },
    { key: { "tasks.invite.digest": 1 }, name: "project_invitation" },
    { key: { "tasks.id": 1 }, name: "project_task" },
  ]);
  await db
    .collection("habraac_guest_sessions")
    .createIndex(
      { expires: 1 },
      { expireAfterSeconds: 0, name: "guest_session_expiry" },
    );
  await db
    .collection("habraac_project_files")
    .createIndex({ projectId: 1, taskId: 1 }, { name: "task_files" });
  await db
    .collection("habraac_project_mail")
    .createIndex(
      { projectId: 1, taskId: 1, updatedAt: -1 },
      { name: "task_mail" },
    );
  console.log("Projects indexes are ready.");
} finally {
  await client.close();
}
