import { Worker } from "bullmq";
import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

const worker = new Worker(
  "propertysphere-notifications",
  async (job) => {
    console.log(
      JSON.stringify({
        level: "info",
        msg: "Processed notification job",
        jobId: job.id,
        name: job.name,
        recipientId: job.data?.recipientId,
      })
    );
    return { delivered: true, channel: "SANDBOX" };
  },
  { connection }
);

worker.on("failed", (job, err) => {
  console.error(JSON.stringify({ level: "error", msg: "Notification job failed", jobId: job?.id, error: err.message }));
});

process.on("SIGTERM", async () => {
  await worker.close();
  await connection.quit();
  process.exit(0);
});
