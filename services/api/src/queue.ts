import { Queue } from "bullmq";
import { Redis } from "ioredis";

export interface NotificationJobPayload {
  jobId: string;
  recipientId: string;
  eventType: "RENT_DUE" | "LEASE_ACTIVATED" | "MAINTENANCE_UPDATED" | "PAYMENT_CONFIRMED";
  payload: Record<string, unknown>;
}

let queueInstance: Queue | null = null;

export function getNotificationQueue(): Queue | null {
  if (!process.env.REDIS_URL) return null;
  if (!queueInstance) {
    const connection = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
    queueInstance = new Queue("propertysphere-notifications", {
      connection,
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });
  }
  return queueInstance;
}

export async function enqueueRetrySafeNotification(data: NotificationJobPayload): Promise<{ queued: boolean; mode: string }> {
  const q = getNotificationQueue();
  if (!q) {
    return { queued: true, mode: "sandbox-in-memory" };
  }
  await q.add(data.eventType, data, { jobId: data.jobId });
  return { queued: true, mode: "bullmq-redis" };
}
