import { useState } from 'react';
import Sidebar from '../components/Sidebar';

export default function Groups() {
    return (
        <div className="app-layout">
            <Sidebar />
            <main className="main-content">
                <h1>Comunidades e Grupos</h1>
                
                <div className="filters">
                    <button className="chip active">Todos</button>
                    <button className="chip">Estudos</button>
                    <button className="chip">Esportes</button>
                    <button className="chip">Jogos</button>
                </div>

                <div className="groups-grid">
                    {/* Card de exemplo */}
                    <div className="group-card">
                        <h3>Grupo de Estudos Cálculo II</h3>
                        <p>Encontros semanais na biblioteca para resolver listas.</p>
                        <button className="btn-primary">Participar</button>
                    </div>
                    <div className="group-card">
                        <h3>Devs em Ação</h3>
                        <p>Pessoal de TI que quer trocar ideia e fazer networking.</p>
                        <button className="btn-primary">Participar</button>
                    </div>
                </div>
            </main>
        </div>
    );
}