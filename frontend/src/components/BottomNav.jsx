import { Asset } from '@toss/tds-mobile';
import { useNavigate, useLocation } from 'react-router-dom';
import './BottomNav.css';

const TABS = [
  { path: '/alarms', label: '홈', iconName: 'icon-home-mono' },
  { path: '/rewards', label: '보상', iconName: 'icon-gift-mono' },
  { path: '/invite', label: '친구 초대', iconName: 'invite' },
  { path: '/more', label: '더보기', iconName: 'custom-grid' },
];

function InviteTabIcon({ color }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill={color} aria-hidden="true" className="bottom-nav-svg-icon">
      <circle cx="7" cy="5.8" r="3.5" />
      <path d="M1 15.8C1 12.5 3.7 10.6 7 10.6s6 1.9 6 5.2c0 1.1-.7 1.7-1.8 1.7H2.8C1.7 17.5 1 16.9 1 15.8Z" />
      <circle cx="14.5" cy="6.8" r="2.8" />
      <path d="M12.5 11.2c3.5-.8 6.5 1.2 6.5 4.2 0 1-.6 1.6-1.6 1.6h-3.2c.5-2.1-.2-4.2-1.7-5.8Z" />
    </svg>
  );
}

function MoreGridIcon({ color }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="bottom-nav-svg-icon"
    >
      <rect x="2.5" y="2.5" width="6.2" height="6.2" rx="1.7" fill={color} />
      <rect x="11.3" y="2.5" width="6.2" height="6.2" rx="1.7" fill={color} />
      <rect x="2.5" y="11.3" width="6.2" height="6.2" rx="1.7" fill={color} />
      <rect x="11.3" y="11.3" width="6.2" height="6.2" rx="1.7" fill={color} />
    </svg>
  );
}

function BottomNavIcon({ iconName, active }) {
  const color = active ? '#3182f6' : '#8b95a1';

  if (iconName === 'invite' || iconName === 'custom-grid') {
    const Icon = iconName === 'invite' ? InviteTabIcon : MoreGridIcon;
    return (
      <span className="bottom-nav-icon-wrap" aria-hidden="true">
        <Icon color={color} />
      </span>
    );
  }

  return (
    <span className="bottom-nav-icon-wrap" aria-hidden="true">
      <Asset.Icon
        frameShape={Asset.frameShape.CleanW20}
        backgroundColor="transparent"
        name={iconName}
        color={color}
        aria-hidden={true}
        ratio="1/1"
      />
    </span>
  );
}

export function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <nav className="bottom-nav">
      {TABS.map(({ path, label, iconName }) => {
        const active = location.pathname === path;
        return (
          <button
            key={path}
            className={`bottom-nav-tab${active ? ' active' : ''}`}
            onClick={() => navigate(path)}
            aria-label={label}
          >
            <BottomNavIcon iconName={iconName} active={active} />
            <span className="bottom-nav-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
