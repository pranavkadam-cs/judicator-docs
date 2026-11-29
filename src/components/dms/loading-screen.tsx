import { Landmark } from "lucide-react";

export function LoadingScreen({ pending }: { pending: boolean }) {
  return (
    <div
      className="loading-screen fixed inset-0 z-50 grid place-items-center bg-background px-6 text-center"
      data-pending={pending}
      role="status"
      aria-hidden={!pending}
    >
      <div>
        <div aria-hidden="true" className="relative mx-auto mb-6 h-20 w-16">
          <div className="absolute inset-0 -rotate-6 rounded-sm border border-border bg-secondary" />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-sm border border-border bg-surface shadow-sm">
            <Landmark className="size-7 text-primary" strokeWidth={1.5} />
            <span className="h-px w-7 bg-foreground/40" />
            <span className="h-px w-4 bg-foreground/25" />
            <span className="loading-scan absolute -inset-x-1 top-0 h-0.5 rounded-full bg-primary" />
          </div>
        </div>
        <p aria-hidden="true" className="font-mono text-xl font-bold tracking-[0.18em]">
          VIGIL<span className="text-primary">.OS</span>
        </p>
        <p className="label-mono mt-2">Loading workspace…</p>
      </div>
    </div>
  );
}
