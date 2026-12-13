import { useState } from 'react';
import Sidebar from '../components/Sidebar';

export default function Messages() {
    const [activeChat, setActiveChat] = useState('Grupo de Estudos');

    return (
        <div className="app-layout">
            <Sidebar />
            <main className="main-content messages-layout">
                
                {/* Lista de Conversas */}
                <div className="chat-list">
                    <h2>Mensagens</h2>
                    <div className="chat-item active" onClick={() => setActiveChat('Grupo de Estudos')}>
                        <div className="avatar">G</div>
                        <div>
                            <strong>Grupo de Estudos</strong>
                            <p>Ana: Alguém tem a lista 3?</p>
                        </div>
                    </div>
                    <div className="chat-item" onClick={() => setActiveChat('Rafael Souza')}>
                        <div className="avatar">R</div>
                        <div>
                            <strong>Rafael Souza</strong>
                            <p>Bora marcar a call?</p>
                        </div>
                    </div>
                </div>

                {/* Janela de Chat */}
                <div className="chat-window">
                    <div className="chat-header">
                        <h3>{activeChat}</h3>
                    </div>
                    <div className="chat-messages">
                        <div className="message received">Oi pessoal! Tudo bem?</div>
                        <div className="message sent">Tudo ótimo! Vamos estudar hoje?</div>
                    </div>
                    <div className="chat-input-area">
                        <input type="text" placeholder="Digite uma mensagem..." />
                        <button>Enviar</button>
                    </div>
                </div>

            </main>
        </div>
    );
}