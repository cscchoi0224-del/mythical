import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { formatBytes } from "@/lib/files";
import { cancelDownload, clearFinished, listJobs, subscribeDownloads, type DownloadJob } from "@/lib/download-manager";
import { VirtualRows } from "@/components/virtual-rows";

function amount(size: number) {
  return formatBytes(size) || "0 B";
}

function ratio(job: DownloadJob) {
  if (!job.size) return 0;
  return Math.max(0, Math.min(1, job.loaded / job.size));
}

export function DownloadsPage() {
  const [jobs, setJobs] = useState<DownloadJob[]>(() => listJobs().map((job) => ({ ...job })));

  useEffect(() => subscribeDownloads(() => setJobs(listJobs().map((job) => ({ ...job })))), []);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-3 px-3 pt-4 sm:px-4">
        <h2 className="font-display text-lg">下載</h2>
        <p className="text-sm text-mist">官方直鏈，多線程分段</p>
        <button type="button" className="ml-auto h-9 px-2 text-sm text-mist" onClick={clearFinished}>清除已完成</button>
      </div>
      {!jobs.length ? <p className="py-16 text-center text-sm text-mist">還沒有下載。在檔案上點選，或先選取再按下載。</p> : (
        <VirtualRows
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-4 sm:px-4"
          items={jobs}
          estimate={76}
          gap={12}
          getKey={(job) => job.id}
          render={(job) => {
            const active = job.status === "queued" || job.status === "linking" || job.status === "downloading";
            const pct = ratio(job);
            const waiting = active && pct <= 0;
            return (
              <article className="surface-highlight rounded-xl border border-line bg-panel p-3">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{job.name}</p>
                    <p className="mt-1 text-xs tabular-nums text-mist">
                      {amount(job.loaded)} / {amount(job.size)}
                      {job.speed > 0 ? ` · ${amount(job.speed)}/s` : ""}
                      {job.threads > 1 ? ` · ${job.threads} 線` : ""}
                      {` · ${job.message}`}
                    </p>
                  </div>
                  {active ? (
                    <button type="button" className="grid size-8 place-items-center" aria-label="取消" onClick={() => cancelDownload(job.id)}><X className="size-4" /></button>
                  ) : null}
                </div>
                <div className="progress-track mt-3 h-1.5">
                  {waiting ? (
                    <div className="progress-indeterminate" />
                  ) : (
                    <div
                      className={`progress-fill bg-brass${active ? " is-active" : ""}`}
                      style={{ transform: `scaleX(${pct})` }}
                    />
                  )}
                </div>
              </article>
            );
          }}
        />
      )}
    </div>
  );
}
