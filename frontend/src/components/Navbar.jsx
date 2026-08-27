import { Link } from 'react-router-dom';
import { LogoMark, ChevronLeftIcon, LogOutIcon } from './icons';

export default function Navbar({ title, subtitle, backTo, user, onLogout }) {
  return (
    <header className="navbar glass">
      <div className="navbar-left">
        {backTo ? (
          <Link className="navbar-back" to={backTo}>
            <ChevronLeftIcon />
          </Link>
        ) : (
          <span className="navbar-logo">
            <LogoMark />
          </span>
        )}
        <div className="navbar-titles">
          <span className="navbar-title">{title}</span>
          {subtitle && <span className="navbar-subtitle">{subtitle}</span>}
        </div>
      </div>

      {user && (
        <div className="navbar-right">
          <span className="navbar-user">{user.email}</span>
          <button className="icon-button" onClick={onLogout} title="Log out">
            <LogOutIcon />
          </button>
        </div>
      )}
    </header>
  );
}
