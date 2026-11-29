import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import { FormField } from '../../components/common/ui';
import { PasswordInput } from '../../components/common/FormControls';
import { hasError, normalizeEmail, serverErrors, validateLogin, validateRegister } from '../../utils/validation';

const messageOf = (error) => error?.message || 'Please check your details and try again.';

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const isOrganizer = mode === 'organizer';
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const { login, register, registerOrganizer } = useAuth();
  const go = useNavigate();
  const notify = useToast();

  function set(key) {
    return (event) => {
      const value = event.target.value;
      setForm((current) => ({ ...current, [key]: value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    };
  }

  async function submit(event) {
    event.preventDefault(); setMsg('');
    const nextErrors = isLogin ? validateLogin(form) : validateRegister(form);
    setErrors(nextErrors);
    if (hasError(nextErrors)) return setMsg('Please correct the highlighted fields.');
    setBusy(true);
    try {
      if (isLogin) {
        const user = await login({ email: form.email, password: form.password });
        notify('Welcome back, ' + user.name.split(' ')[0] + '!');
        go(user.role === 'SUPER_ADMIN' ? '/admin/dashboard' : user.role === 'ADMIN' ? '/organizer/dashboard' : '/participant/dashboard');
      } else if (isOrganizer) {
        await registerOrganizer({ name: form.name, email: form.email, password: form.password });
        notify('Application received. A platform administrator will review it before you can log in.');
        go('/login');
      } else {
        await register({ name: form.name, email: form.email, password: form.password });
        notify('Account created. You can log in now.');
        go('/login');
      }
    } catch (error) {
      setMsg(messageOf(error));
      setErrors(serverErrors(error));
    } finally { setBusy(false); }
  }

  return <main className="auth-wrap">
    <div className="auth-art">
      <div className="eyebrow">GOOD THINGS START HERE</div>
      <div className="auth-art-star">✳</div>
      <h2>{isLogin ? <>Good to<br/><em>see you.</em></> : isOrganizer ? <>Create<br/><em>the moment.</em></> : <>You bring<br/>the <em>good</em><br/>energy.</>}</h2>
      <p>{isLogin ? 'Your next good plan is just around the corner.' : isOrganizer ? 'Bring your events to Eventora. Applications are reviewed before activation.' : 'A little curiosity goes a long way. Let’s find your people.'}</p>
      <div className="auth-art-foot">BRING PEOPLE TOGETHER. MAKE MOMENTS.</div>
    </div>
    <div className="auth-form-side"><div className="auth-form">
      <div className="eyebrow dark-eyebrow">{isLogin ? 'WELCOME BACK' : isOrganizer ? 'ORGANIZER APPLICATION' : 'COME ON IN'}</div>
      <h1>{isLogin ? 'Log in.' : isOrganizer ? 'Host with Eventora.' : 'Join Eventora.'}</h1>
      <p>{isLogin ? 'Pick up right where you left off.' : isOrganizer ? 'Your account is reviewed by a platform administrator before it can publish events.' : 'Make space for more of the good stuff.'}</p>
      <form onSubmit={submit} noValidate>
        {!isLogin && <FormField label="Your name" required error={errors.name}><input value={form.name} onChange={set('name')} placeholder="Alex Morgan" autoComplete="name" maxLength={100}/></FormField>}
        <FormField label="Email address" required error={errors.email}><input type="email" value={form.email} onChange={set('email')} onBlur={() => { const normalized = normalizeEmail(form.email); if (normalized !== form.email) setForm((current) => ({ ...current, email: normalized })); }} placeholder="you@example.com" autoComplete="email" maxLength={254}/></FormField>
        <PasswordInput label="Password" name="password" value={form.password} onChange={(value) => setForm((current) => ({ ...current, password: value }))} error={errors.password} required showStrength={!isLogin} placeholder={isLogin ? 'Your password' : 'At least 8 characters'} autoComplete={isLogin ? 'current-password' : 'new-password'} hint={isLogin ? undefined : 'Use 8–100 characters with upper, lower and numeric characters.'}/>
        {!isLogin && <PasswordInput label="Confirm password" name="confirm" value={form.confirm} onChange={(value) => setForm((current) => ({ ...current, confirm: value }))} error={errors.confirm} required placeholder="One more time" autoComplete="new-password"/>}
        {msg && <div className="notice notice-error" role="alert">{msg}</div>}
        <button className="btn btn-dark full" disabled={busy}>{busy ? 'One moment…' : isLogin ? 'Log in' : isOrganizer ? 'Submit application' : 'Create my account'} <ArrowRight size={16}/></button>
      </form>
      <div className="auth-switch">{isLogin
        ? <>New around here? <Link to="/register">Create an account</Link> · <Link to="/register-organizer">Apply as organizer</Link></>
        : isOrganizer
          ? <>Want to attend instead? <Link to="/register">Create a participant account</Link>. Already approved? <Link to="/login">Log in</Link></>
          : <>Already with us? <Link to="/login">Log in</Link></>}</div>
    </div></div>
  </main>;
}
