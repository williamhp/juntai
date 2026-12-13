import Sidebar from '../components/Sidebar';

export default function Calendar() {
    return (
        <div className="app-layout">
            <Sidebar />
            <main className="main-content">
                <h1>Calendário de Eventos</h1>
                
                <div className="event-list">
                    <div className="event-card">
                        <div className="date-box">
                            <span>15</span>
                            <span>ABR</span>
                        </div>
                        <div className="event-info">
                            <h3>Happy Hour Juntai</h3>
                            <p>📍 Bar do Zé · 18:30</p>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}