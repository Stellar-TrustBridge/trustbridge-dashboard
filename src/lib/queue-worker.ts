import "server-only";

import { backgroundQueue, type Job } from "@/lib/background-queue";
import { createBatchProgressEmitter } from "@/lib/batch-verify";
import { createNotification } from "@/lib/notifications";
import {
  getContributors,
  refreshAllContributors,
  refreshContributor,
} from "@/lib/registrations";

// Register batch recheck handler
backgroundQueue.registerHandler("recheck.batch", async (job: Job) => {
  const startTime = Date.now();

  try {
    const { contributors } = await getContributors();
    const emitter = createBatchProgressEmitter(job.id, contributors.length, (event) =>
      backgroundQueue.updateJobProgress(job.id, event)
    );

    const refreshed = await refreshAllContributors((item) => {
      emitter.record({
        username: item.registrationId,
        stellar_address: "",
        status: item.error ? "error" : "ready",
        error_message: item.error,
        checks: { funded: false, trustline: false, reserve: false },
      });
    });
    emitter.finish();
    await emitter.flush();

    job.result = {
      refreshed: refreshed.refreshed,
      changed: refreshed.changed,
      contributorCount: contributors.length,
      errorCount: refreshed.errors.length,
      durationMs: Date.now() - startTime,
    };

    // Create notification for completed batch job
    await createNotification({
      userId: job.ownerId ?? null,
      type: "BATCH_JOB_COMPLETED",
      title: "Batch check completed",
      body: `Batch recheck finished: ${refreshed.refreshed} contributors checked (${refreshed.changed} status changes, ${refreshed.errors.length} errors).`,
      metadata: { jobId: job.id, ...job.result },
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    await createNotification({
      userId: job.ownerId ?? null,
      type: "BATCH_JOB_FAILED",
      title: "Batch check failed",
      body: `Batch recheck failed: ${errorMsg}`,
      metadata: { jobId: job.id, error: errorMsg },
    });
    throw error;
  }
});

// Register single contributor recheck handler
backgroundQueue.registerHandler("recheck.single", async (job: Job) => {
  const startTime = Date.now();
  const { contributorId } = job.data;

  if (!contributorId || typeof contributorId !== "string") {
    throw new Error("contributorId is required and must be a string");
  }

  const result = await refreshContributor(contributorId);

  if (!result) {
    throw new Error(`Contributor ${contributorId} not found`);
  }

  const { contributor } = result;

  job.result = {
    contributorId,
    githubUsername: contributor.githubUsername,
    readiness: contributor.readiness,
    verified: contributor.verified,
    durationMs: Date.now() - startTime,
  };
});

/**
 * Grace period (ms) the worker waits for an in-flight job to finish after a
 * termination signal before forcing shutdown. Documented in docs/DEPLOYMENT.md.
 */
export const WORKER_SHUTDOWN_GRACE_MS = 30_000;

/**
 * Runs the durable background worker until termination signal is received.
 *
 * On SIGINT/SIGTERM the worker stops claiming new jobs and waits up to
 * WORKER_SHUTDOWN_GRACE_MS for the in-flight job to complete or release its
 * lease. A second signal during shutdown is ignored to avoid a double shutdown.
 */
export async function runWorker(): Promise<void> {
  console.log("Starting TrustBridge durable background worker...");

  let shuttingDown = false;
  let graceTimer: ReturnType<typeof setTimeout> | undefined;

  const handleShutdown = (signal: string) => {
    if (shuttingDown) {
      console.log(`Received ${signal} while already shutting down. Ignoring.`);
      return;
    }
    shuttingDown = true;
    console.log(`Received ${signal}. Shutting down worker gracefully...`);
    backgroundQueue.stop();
    graceTimer = setTimeout(() => {
      console.warn(
        `Worker did not drain within ${WORKER_SHUTDOWN_GRACE_MS}ms grace period; forcing shutdown.`
      );
      backgroundQueue.stop();
    }, WORKER_SHUTDOWN_GRACE_MS);
  };

  const onSigint = () => handleShutdown("SIGINT");
  const onSigterm = () => handleShutdown("SIGTERM");

  process.on("SIGINT", onSigint);
  process.on("SIGTERM", onSigterm);

  try {
    await backgroundQueue.startWorkerLoop();
  } finally {
    if (graceTimer) clearTimeout(graceTimer);
    process.off("SIGINT", onSigint);
    process.off("SIGTERM", onSigterm);
  }
}

export { backgroundQueue };
