import { useLocation, useNavigate } from 'react-router-dom';
import { backDismissStack } from '../utils/backNavigation';
export function DemoNavigation() {
  const location = useLocation(), navigate = useNavigate();
  return <nav aria-label="웹 데모 탐색" style={{display:'flex',justifyContent:'space-between',padding:'8px 16px',borderBottom:'1px solid #f2f4f6',fontSize:14}}>
    <button style={buttonStyle} onClick={() => { if (!backDismissStack.dismiss()) location.key === 'default' ? navigate('/alarms') : navigate(-1); }}>뒤로</button>
    <button style={buttonStyle} onClick={() => { if (!backDismissStack.dismiss()) navigate('/alarms'); }}>앱 홈</button>
  </nav>;
}
const buttonStyle = { background:'none',border:0,color:'#3182f6',font:'inherit',padding:'6px 8px',cursor:'pointer' };
