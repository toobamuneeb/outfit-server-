// Shown while a portal page loads its data.
export default function Loading() {
  return (
    <div className="loading" role="status" aria-label="Loading">
      <div className="bone title" />
      <div className="bone-row">
        {[0, 1, 2, 3].map(i => <div key={i} className="bone tile" />)}
      </div>
      {[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="bone line" />)}
    </div>
  );
}
