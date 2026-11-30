import { TOAST_ICONS } from './toastIcons';
import './ToastIcon.css';

export function ToastIcon({ type = 'info' }) {
  const kind = Object.hasOwn(TOAST_ICONS, type) ? type : 'info';
  return <span className={`toast-icon toast-icon-${kind}`} aria-hidden="true">{TOAST_ICONS[kind]}</span>;
}
