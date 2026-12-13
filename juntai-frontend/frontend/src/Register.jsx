import { useState } from 'react';
import { Link } from 'react-router-dom';
import { registerAccount } from './auth';

const initialForm = { name: '', ra: '', email: '', password: '', confirmPassword: '' };

export default function Register() {
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');
  const [registered, setRegistered] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (event) => {
    setForm((currentForm) => ({ ...currentForm, [event.target.name]: event.target.value }));
    setError('');
    setRegistered(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setRegistered(false);

    if (form.password !== form.confirmPassword) {
      setError('As senhas não conferem.');
      return;
    }

    setIsSubmitting(true);
    try {
      const account = {
        name: form.name,
        ra: form.ra,
        email: form.email,
        password: form.password,
      };
      await registerAccount(account);
      setForm(initialForm);
      setRegistered(true);
    } catch (registrationError) {
      setError(registrationError instanceof Error ? registrationError.message : 'Não foi possível criar a conta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <Link className="brand login-brand" to="/" aria-label="Juntai, entrar">
          <span className="brand-mark">j</span><span>juntai</span>
        </Link>
        <h1>Crie sua conta</h1>
        <p className="login-subtitle">Preencha seus dados para fazer parte do Juntai.</p>

        {error && <p className="auth-feedback" role="alert">{error}</p>}
        {registered && (
          <p className="auth-feedback success" role="status">
            Conta criada! <Link to="/">Entrar agora</Link>
          </p>
        )}

        <label className="login-field">Nome completo
          <input
            type="text"
            name="name"
            placeholder="Seu nome"
            autoComplete="name"
            value={form.name}
            onChange={updateField}
            maxLength={100}
            required
          />
        </label>
        <label className="login-field">Número de RA
          <input
            type="text"
            name="ra"
            placeholder="Seu número de RA"
            autoComplete="username"
            value={form.ra}
            onChange={updateField}
            maxLength={20}
            required
          />
        </label>
        <label className="login-field">E-mail
          <input
            type="email"
            name="email"
            placeholder="voce@email.com"
            autoComplete="email"
            value={form.email}
            onChange={updateField}
            required
          />
        </label>
        <label className="login-field">Senha
          <input
            type="password"
            name="password"
            placeholder="Mínimo de 8 caracteres"
            autoComplete="new-password"
            value={form.password}
            onChange={updateField}
            minLength={8}
            required
          />
        </label>
        <label className="login-field">Confirme a senha
          <input
            type="password"
            name="confirmPassword"
            placeholder="Digite a senha novamente"
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={updateField}
            minLength={8}
            required
          />
        </label>
        <button className="primary-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Cadastrando...' : 'Criar conta'}
        </button>
        <p className="login-switch">Já tem uma conta? <Link to="/">Entrar</Link></p>
      </form>
    </main>
  );
}
