import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

export default function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  if (!user) return null;

  return (
    <div className="user-menu" ref={ref}>
      <button className="user-btn" onClick={() => setOpen(!open)}>
        {user.name?.split(' ')[0] || user.email} ▾
      </button>
      {open && (
        <div className="user-dropdown">
          <button onClick={() => { setOpen(false); navigate('/change-password'); }}>
            Alterar Senha
          </button>
          <button className="danger" onClick={() => { logout(); navigate('/login'); }}>
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
