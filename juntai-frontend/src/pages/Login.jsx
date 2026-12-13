import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            await login(email, password);
            navigate('/feed');
        } catch (error) {
            alert('Erro no login. Verifique suas credenciais.');
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <h1>Bem-vindo ao Juntai</h1>
                <p>Conecte-se com grupos e eventos.</p>
                <form onSubmit={handleSubmit}>
                    <input type="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} required />
                    <input type="password" placeholder="Senha" value={password} onChange={e => setPassword(e.target.value)} required />
                    <button type="submit">Entrar</button>
                </form>
            </div>
        </div>
    );
}