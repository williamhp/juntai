import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function Sidebar() {
    const { logout, user } = useAuth();
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    return (
        <aside className="sidebar">
            <div className="logo-area">
                <h2>Juntai</h2>
            </div>
            <nav className="nav-menu">
                <Link to="/feed">📰 Feed</Link>
                <Link to="/groups">👥 Grupos</Link>
                <Link to="/messages">💬 Mensagens</Link>
                <Link to="/calendar">📅 Calendário</Link>
            </nav>
            
            <div className="user-footer">
                <span>Olá, {user?.name || 'Usuário'}</span>
                <button onClick={handleLogout}>Sair</button>
            </div>
        </aside>
    );
}