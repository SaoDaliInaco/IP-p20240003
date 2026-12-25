import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobsStore } from './jobs.store.js';
import { PRINT_OPTIONS, type PrintOptions } from './print-options.js';
import { FINISHED } from './print-job.js';

const MINUTE = 60 * 1000;

// A scheduled job: the clock starts it, not a request.
// Every minute, remove the jobs that finished more than KEEP_FINISHED_MINUTES ago.
@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);

  constructor(
    private readonly store: JobsStore,
    @Inject(PRINT_OPTIONS) private readonly options: PrintOptions,
  ) {}

  // "now" is a parameter so a test can choose the time. @Cron calls it with none.
  @Cron(CronExpression.EVERY_MINUTE)
  removeFinished(now = new Date()): number {
    const cutoff = now.getTime() - this.options.keepFinishedMinutes * MINUTE;
    const old = this.store
      .all()
      .filter(
        (job) =>
          FINISHED.includes(job.status) &&
          job.finishedAt !== null &&
          job.finishedAt.getTime() <= cutoff,
      );
    for (const job of old) this.store.remove(job.id); // announces "removed"
    if (old.length > 0) {
      this.logger.log(`Removed ${old.length} finished job(s)`);
    }
    return old.length;
  }
}
