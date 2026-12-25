import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Res,
  Sse,
  type MessageEvent,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import { CreateJobDto } from './dto/create-job.dto.js';
import { JobEvents } from './job-events.js';
import { JobsStore } from './jobs.store.js';
import { PrintWorker } from './print-worker.js';
import type { PrintJob } from './print-job.js';

@Controller('jobs')
export class JobsController {
  constructor(
    private readonly store: JobsStore,
    private readonly worker: PrintWorker,
    private readonly events: JobEvents,
  ) {}

  @Get()
  list(): PrintJob[] {
    return this.store.all();
  }

  // Server-Sent Events. It must stay before ':id', or "stream" is read as an id.
  @Sse('stream')
  stream(): Observable<MessageEvent> {
    return this.events.stream();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): PrintJob {
    const job = this.store.get(id);
    if (!job) throw new NotFoundException(`No print job ${id}`);
    return job;
  }

  // 202 Accepted: "I have your job, it is not done yet". The worker prints it later.
  @Post()
  @HttpCode(202)
  create(
    @Body() dto: CreateJobDto,
    @Res({ passthrough: true }) res: Response,
  ): PrintJob {
    const job = this.store.add(dto.fileName, dto.pages);
    // Copied before the worker wakes: it starts at once and changes the job,
    // but this answer must still say "queued"
    const answer = { ...job };
    res.location(`/jobs/${job.id}`);
    this.worker.wake(); // not awaited
    return answer;
  }

  // Cancel a job that is still waiting
  @Delete(':id')
  @HttpCode(204)
  cancel(@Param('id', ParseIntPipe) id: number): void {
    const job = this.get(id); // 404 if there is no such job
    if (job.status !== 'queued') {
      throw new ConflictException(
        `Print job ${id} is ${job.status}, only a queued job can be cancelled`,
      );
    }
    this.store.remove(id);
  }
}
