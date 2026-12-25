/**
 * VEYRA V3 Priority-Ordered Background Asset Streaming Queue.
 * Prevents duplicate concurrent fetches and prioritizes nearby district/landmark models
 * without stalling the render loop.
 */
interface QueuedTask {
  id: string;
  priority: number; // Higher loads first
  run: () => Promise<void>;
}

export class AssetStreamingQueue {
  private readonly concurrency: number;
  private readonly queue: QueuedTask[] = [];
  private readonly scheduled = new Set<string>();
  private activeCount = 0;
  private completedCount = 0;

  constructor(concurrency = 4) {
    this.concurrency = Math.max(1, concurrency);
  }

  public enqueue(id: string, priority: number, run: () => Promise<void>): void {
    if (this.scheduled.has(id)) return;
    this.scheduled.add(id);
    this.queue.push({ id, priority, run });
    this.queue.sort((a, b) => b.priority - a.priority);
    this.pump();
  }

  public async drain(): Promise<void> {
    while (this.queue.length > 0 || this.activeCount > 0) {
      await new Promise((r) => setTimeout(r, 4));
    }
  }

  private pump(): void {
    while (this.activeCount < this.concurrency && this.queue.length > 0) {
      const next = this.queue.shift()!;
      this.activeCount++;
      next
        .run()
        .catch(() => {
          // Individual asset loaders handle their own fallback geometry safely.
        })
        .finally(() => {
          this.activeCount--;
          this.completedCount++;
          this.pump();
        });
    }
  }

  public getStats(): { queued: number; active: number; completed: number } {
    return {
      queued: this.queue.length,
      active: this.activeCount,
      completed: this.completedCount
    };
  }

  public clear(): void {
    this.queue.length = 0;
    this.scheduled.clear();
  }
}
