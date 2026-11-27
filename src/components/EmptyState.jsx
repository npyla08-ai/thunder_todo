export default function EmptyState({ icon, title, children }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden="true">{icon}</div>
      {title && <p className="empty-title">{title}</p>}
      <p>{children}</p>
    </div>
  );
}
