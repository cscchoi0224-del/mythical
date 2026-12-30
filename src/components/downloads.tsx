import { useEffect, useState } from "react";
import { Download, Trash2, X, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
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
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => subscribeDownloads(() => setJobs(listJobs().map((job) => ({ ...job })))), []);

  const hasFinished = jobs.some((job) => job.status !== "queued" && job.status !== "linking" && job.status !== "downloading");

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-5xl shrink-0 flex-wrap items-center justify-between gap-3 px-3 pt-4 pb-2 sm:px-5">
        <div className="flex items-center gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-brass/30 bg-brass/12 text-brass shadow-[inset_0_1px_0_var(--inner-highlight)]">
            <Download className="size-4" />
          </div>
          <div>
            <h2 className="font-display text-lg tracking-wide text-ivory">下載</h2>
            <p className="text-xs text-mist">官方直鏈，多線程分段加速</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {jobs.length > 0 ? (
            <span className="rounded-full border border-line/70 bg-panel/55 px-3 py-1 text-xs tabular-nums text-mist">
              共 {jobs.length} 項
            </span>
          ) : null}
          <button
            type="button"
            disabled={!hasFinished}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl glass-chip px-3 text-xs font-medium text-mist hover:text-ivory disabled:opacity-40"
            onClick={clearFinished}
          >
            <Trash2 className="size-3.5" />
            <span>清除已完成</span>
          </button>
        </div>
      </div>
      {!jobs.length ? (
        <div className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-3 pb-12 sm:px-5">
          <div className="surface-highlight flex max-w-sm flex-col items-center gap-2.5 rounded-2xl border border-line/65 bg-panel/45 px-8 py-10 text-center backdrop-blur-md">
            <div className="grid size-11 place-items-center rounded-2xl border border-brass/25 bg-brass/10 text-brass">
              <Download className="size-5" />
            </div>
            <p className="text-sm font-medium text-ivory">還沒有下載任務</p>
            <p className="text-xs leading-relaxed text-mist">在片庫檔案上點選下載，或先多選檔案再點擊底部工具列的下載按鈕。</p>
          </div>
        </div>
      ) : (
        <div className={`lane-mask relative min-h-0 flex-1${scrolled ? " is-scrolled" : ""}`}>
          <VirtualRows
            className="h-full overflow-y-auto overscroll-contain px-3 pt-2 pb-6 sm:px-5"
            items={jobs}
            estimate={92}
            gap={10}
            getKey={(job) => job.id}
            onScroll={(node) => setScrolled(node.scrollTop > 2)}
            render={(job) => {
              const active = job.status === "queued" || job.status === "linking" || job.status === "downloading";
              const failed = job.status === "error" || job.status === "canceled";
              const done = job.status === "done";
              const pct = done ? 1 : ratio(job);
              const waiting = active && pct <= 0;
              return (
                <article className="surface-highlight mx-auto w-full max-w-5xl rounded-2xl border border-line/70 bg-panel/55 p-3.5 transition-colors duration-200 hover:border-brass/45">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ivory">{job.name}</p>
                      <p className={`mt-1 text-xs tabular-nums ${failed ? "text-danger" : "text-mist"}`}>
                        {amount(job.loaded)} / {amount(job.size)}
                        {job.speed > 0 ? ` · ${amount(job.speed)}/s` : ""}
                        {job.threads > 1 ? ` · ${job.threads} 線` : ""}
                        {active && pct > 0 ? ` · ${Math.round(pct * 100)}%` : ""}
                        {job.message ? ` · ${job.message}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {done ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-brass/35 bg-brass/15 px-2.5 py-0.5 text-[11px] font-medium text-brass">
                          <CheckCircle2 className="size-3" />
                          完成
                        </span>
                      ) : failed ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-danger/40 bg-danger/15 px-2.5 py-0.5 text-[11px] font-medium text-danger">
                          <AlertCircle className="size-3" />
                          {job.status === "canceled" ? "已取消" : "失敗"}
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-full border border-brass/45 bg-brass/20 px-2.5 py-0.5 text-[11px] font-medium text-ivory">
                            <Loader2 className="size-3 animate-spin" />
                            下載中
                          </span>
                          <button
                            type="button"
                            className="grid size-8 place-items-center rounded-xl glass-chip text-mist hover:text-ivory"
                            aria-label="取消"
                            onClick={() => cancelDownload(job.id)}
                          >
                            <X className="size-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="progress-track mt-3 h-1.5">
                    {waiting ? (
                      <div className="progress-indeterminate" />
                    ) : (
                      <div
                        className={`progress-fill ${failed ? "bg-danger" : "bg-brass"}${active ? " is-active" : ""}`}
                        style={{ transform: `scaleX(${pct})` }}
                      />
                    )}
                  </div>
                </article>
              );
            }}
          />
        </div>
      )}
    </div>
  );
}
