import { collection } from "../config/database";
// Limit attempts across instances in a five-minute window.
export async function allowed(key) {
  const now = new Date();
  const bucket = Math.floor(+now / 300000);
  const attempts = collection("loginAttempts");
  const record = await attempts.findOneAndUpdate(
    { _id: key },
    [
      {
        $set: {
          count: {
            $cond: [{ $eq: ["$window", bucket] }, { $add: ["$count", 1] }, 1],
          },
          window: bucket,
          expires: new Date((bucket + 1) * 300000),
        },
      },
    ],
    { upsert: true, returnDocument: "after" },
  );
  return record.count <= 15;
}
