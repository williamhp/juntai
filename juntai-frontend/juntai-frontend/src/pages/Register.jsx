import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../services/api';

export default function Register() {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const navigate = useNavigate();

    const handleRegister = async (e) => {
        e.preventDefault();
        try {
            await api.post('/users/register', { name, email, password });
            alert('Conta criada com sucesso! Faça login.');
            navigate('/login');
        } catch (error) {
            alert(error.response?.data?.error || 'Erro ao cadastrar');
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <h1>Crie sua conta</h1>
                <form onSubmit={handleRegister}>
                    <input type="text" placeholder="Nome completo" value={name} onChange={e => setName(e.target.value)} required />
                    <input type="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} required />
                    <input type="password" placeholder="Senha" value={password} onChange={e => setPassword(e.target.value)} required />
                    <button type="submit">Cadastrar</button>
                </form>
                <p>Já tem conta? <Link to="/login">Faça login</Link></p>
            </div>
        </div>
    );
}