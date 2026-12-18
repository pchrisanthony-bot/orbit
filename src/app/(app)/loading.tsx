export default function AppLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading page">
      <div className="space-y-2.5">
        <div className="skeleton h-3 w-28 rounded-full" />
        <div className="skeleton h-8 w-2/3 max-w-md rounded-xl" />
        <div className="skeleton h-3.5 w-full max-w-2xl rounded-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="card space-y-3 p-4">
            <div className="skeleton h-3 w-24 rounded-full" />
            <div className="skeleton h-6 w-32 rounded-lg" />
            <div className="skeleton h-3 w-40 rounded-full" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="card space-y-4 p-5">
          <div className="skeleton h-4 w-40 rounded-full" />
          <div className="skeleton h-56 w-full rounded-2xl" />
        </div>
        <div className="card space-y-4 p-5">
          <div className="skeleton h-4 w-32 rounded-full" />
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="space-y-2">
              <div className="skeleton h-3 w-full rounded-full" />
              <div className="skeleton h-1.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
