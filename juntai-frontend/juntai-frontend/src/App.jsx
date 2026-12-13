import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Feed from './pages/Feed';
import './index.css';

// Componente que tem o Menu Lateral (Estilo VK)
function Layout() {
  const logout = () => {
    localStorage.clear();
    window.location.href = '/';
  };

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <h2 style={{ color: '#4f46e5', marginBottom: '30px' }}>Juntai</h2>
        <nav className="nav-menu">
          <Link to="/feed">📰 Feed</Link>
          <Link to="/grupos">👥 Grupos</Link>
          <Link to="/mensagens">💬 Mensagens</Link>
          <Link to="/eventos">📅 Eventos</Link>
        </nav>
        <button onClick={logout} style={{ marginTop: '50px', background: 'none', border: 'none', color: 'red', cursor: 'pointer', fontWeight: 'bold' }}>Sair</button>
      </aside>

      <main className="main-content">
        {/* Aqui as páginas vão aparecer */}
        <Routes>
          <Route path="/feed" element={<Feed />} />
          <Route path="/grupos" element={<h2>Página de Grupos em construção...</h2>} />
          <Route path="/mensagens" element={<h2>Página de Mensagens em construção...</h2>} />
          <Route path="/eventos" element={<h2>Página de Eventos em construção...</h2>} />
        </Routes>
      </main>

      <aside className="right-sidebar">
        <h3>Contatos online</h3>
        <p style={{ color: 'green', fontSize: '14px' }}>🟢 Marina Lima</p>
        <p style={{ color: 'green', fontSize: '14px' }}>🟢 Rafael Souza</p>
      </aside>
    </div>
  );
}

export default function App() {
  // Verifica se o usuário está logado
  const isAutenticado = localStorage.getItem('token') !== null;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/*" element={
          isAutenticado ? <Layout /> : <Navigate to="/" />
        } />
      </Routes>
    </BrowserRouter>
  );
}