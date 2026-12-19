import { collection } from "../config/database";
// One owner account. Limit attempts across instances in a five-minute window.
export async function allowed() {
  const now = new Date();
  const bucket = Math.floor(+now / 300000);
  const attempts = collection("loginAttempts");
  const record = await attempts.findOneAndUpdate(
    { _id: "owner" },
    [
      {
        $set: {
          count: {
            $cond: [{ $eq: ["$window", bucket] }, { $add: ["$count", 1] }, 1],
          },
          window: bucket,
        },
      },
    ],
    { upsert: true, returnDocument: "after" },
  );
  return record.count <= 15;
}
