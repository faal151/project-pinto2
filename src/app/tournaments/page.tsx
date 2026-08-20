import { Suspense } from "react";
import { TournamentsClient } from "./tournaments-client";

function TournamentPageSkeleton() {
  return <main className="discover-page"><div className="discover-grid">{[1, 2, 3].map((item) => <div className="skeleton-card" key={item} />)}</div></main>;
}

export default function TournamentsPage() {
  return <Suspense fallback={<TournamentPageSkeleton />}><TournamentsClient /></Suspense>;
}
