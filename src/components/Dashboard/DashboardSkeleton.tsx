import * as React from 'react';

function SkeletonBlock({ className }: { className?: string }) {
  return <div className={`bg-[#e8e4de] dark:bg-[#2a2724] rounded-lg animate-pulse ${className ?? ''}`} />;
}

function WidgetSkeleton() {
  return (
    <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <SkeletonBlock className="size-4 rounded" />
        <SkeletonBlock className="h-3 w-24 rounded" />
      </div>
      <SkeletonBlock className="h-7 w-32 rounded" />
      <div className="space-y-2">
        <SkeletonBlock className="h-3 w-full rounded" />
        <SkeletonBlock className="h-3 w-3/4 rounded" />
        <SkeletonBlock className="h-3 w-1/2 rounded" />
      </div>
    </div>
  );
}

function CriticalWidgetSkeleton() {
  return (
    <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <SkeletonBlock className="size-5 rounded" />
        <SkeletonBlock className="h-3 w-28 rounded" />
      </div>
      <SkeletonBlock className="h-8 w-36 rounded" />
      <div className="space-y-2">
        <SkeletonBlock className="h-3 w-full rounded" />
        <SkeletonBlock className="h-3 w-5/6 rounded" />
        <SkeletonBlock className="h-3 w-2/3 rounded" />
        <SkeletonBlock className="h-3 w-3/4 rounded" />
      </div>
    </div>
  );
}

function TopDecisionsSkeleton() {
  return (
    <div className="rounded-xl border-2 border-[#e8e4de] dark:border-[#2a2724] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <SkeletonBlock className="size-5 rounded" />
        <SkeletonBlock className="h-3 w-48 rounded" />
      </div>
      {[1, 2, 3].map(i => (
        <div key={i} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-3 space-y-2">
          <div className="flex items-center gap-2">
            <SkeletonBlock className="size-3 rounded-full" />
            <SkeletonBlock className="h-3 flex-1 rounded" />
          </div>
          <SkeletonBlock className="h-2 w-3/4 rounded" />
          <SkeletonBlock className="h-2 w-1/2 rounded" />
          <SkeletonBlock className="h-7 w-24 rounded" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 pt-2 select-none">
      <div className="flex items-center justify-between">
        <div>
          <SkeletonBlock className="h-6 w-48 rounded" />
          <SkeletonBlock className="h-3 w-64 rounded mt-1" />
        </div>
        <SkeletonBlock className="h-8 w-20 rounded-lg" />
      </div>

      <div className="space-y-3">
        <SkeletonBlock className="h-4 w-32 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[1, 2, 3].map(i => <CriticalWidgetSkeleton key={`cd-${i}`} />)}
        </div>
      </div>

      <SkeletonBlock className="h-40 w-full rounded-xl" />

      <div className="space-y-3">
        <SkeletonBlock className="h-4 w-28 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map(i => <WidgetSkeleton key={`w-${i}`} />)}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[1, 2, 3].map(i => <WidgetSkeleton key={`bw-${i}`} />)}
      </div>
    </div>
  );
}
