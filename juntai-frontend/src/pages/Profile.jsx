import Sidebar from '../components/Sidebar';
import { useAuth } from '../contexts/AuthContext';

export default function Profile() {
    const { user } = useAuth();

    return (
        <div className="app-layout">
            <Sidebar />
            <main className="main-content">
                <div className="profile-header-card">
                    <div className="profile-cover"></div>
                    <div className="profile-info">
                        <div className="profile-avatar">{user.name[0]}</div>
                        <h1>{user.name}</h1>
                        <p>Estudante de Tecnologia · São Paulo, SP</p>
                    </div>
                </div>

                <div className="profile-stats">
                    <div className="stat"><strong>12</strong> Amigos</div>
                    <div className="stat"><strong>45</strong> Posts</div>
                    <div className="stat"><strong>3</strong> Grupos</div>
                </div>
            </main>
        </div>
    );
}