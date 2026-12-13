export default function Feed() {
  return (
    <div className="feed-container">
      <h2>Seu Feed</h2>
      <div className="create-post-card">
        <textarea placeholder="No que você está pensando?"></textarea>
        <button>Publicar</button>
      </div>
      <div className="post-card">
        <div className="post-header">
          <div className="avatar">A</div>
          <strong>Ana Clara</strong>
        </div>
        <p>Alguém topa um grupo de estudos de Cálculo amanhã na biblioteca?</p>
      </div>
    </div>
  );
}