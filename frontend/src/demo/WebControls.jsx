/* eslint-disable react-refresh/only-export-components -- Demo compatibility exports match the native UI module. */
import { forwardRef } from 'react';
import './web-controls.css';

// Independent browser controls for the public demo; the app build keeps its native UI library.
export function ThemeProvider({children}) { return children; }
export const Button = forwardRef(function Button({children,onClick,disabled,loading,size='large',display,variant,style,...props},ref) {
  return <button ref={ref} type="button" className={`web-button web-button-${size} ${variant==='weak'?'web-button-weak':''}`} style={{width:display==='block'?'100%':undefined,...style}} disabled={disabled||loading} onClick={onClick} aria-busy={loading||undefined} aria-label={props['aria-label']}>{loading?<span className="web-button-spinner" aria-label="처리 중"/>:children}</button>;
});
export function Spacing({size=16}) { return <div aria-hidden="true" style={{height:size,flexShrink:0}}/>; }
export function Text({children,color,typography,fontWeight,textAlign,style}) { return <span style={{color,fontWeight,textAlign,fontSize:typography==='t4'?17:typography==='t7'?13:16,...style}}>{children}</span>; }
export function Top({title,subtitleBottom,style}) { return <header style={{padding:'20px 0 0',...style}}><div style={{padding:'0 24px'}}>{title}{subtitleBottom&&<div style={{marginTop:8}}>{subtitleBottom}</div>}</div></header>; }
Top.TitleParagraph = ({children,color,style}) => <h1 style={{margin:0,fontSize:22,lineHeight:1.4,color,...style}}>{children}</h1>;
export function List({children}) {return <div>{children}</div>;}
export const ListRow=forwardRef(function ListRow({left,contents,right,onClick,style,leftAlignment,rightAlignment},ref){
  return <div ref={ref} className="web-list-row" style={style} onClick={onClick} role={onClick?'button':undefined} tabIndex={onClick?0:undefined} onKeyDown={event=>{if(onClick&&event.target===event.currentTarget&&['Enter',' '].includes(event.key)){event.preventDefault();onClick(event);}}}>
    {left&&<div style={{flexShrink:0,alignSelf:leftAlignment==='top'?'flex-start':undefined}}>{left}</div>}
    <div style={{flex:1,minWidth:0}}>{contents}</div>{right&&<div style={{flexShrink:0,alignSelf:rightAlignment==='top'?'flex-start':undefined}}>{right}</div>}
  </div>;
});
ListRow.Texts=({top,bottom,topProps={},bottomProps={}})=><div><div style={{fontSize:17,lineHeight:1.5,...topProps}}>{top}</div>{bottom&&<div style={{fontSize:14,lineHeight:1.5,marginTop:3,color:'#6b7684',...bottomProps}}>{bottom}</div>}</div>;
ListRow.AssetIcon=({url,backgroundColor})=><span style={{display:'grid',placeItems:'center',width:40,height:40,borderRadius:14,background:backgroundColor}}>{url?<img src={url} alt="" style={{width:28,height:28,objectFit:'contain'}}/>:<span aria-hidden="true" style={{fontSize:28,color:'#3182f6',lineHeight:1}}>+</span>}</span>;
const Field=forwardRef(function Field({id,value,onChange,placeholder,disabled,help,hasError,onClear,autoCapitalize,autoCorrect,spellCheck,maxLength,type='text',style},ref){return <div className="web-field"><div style={{position:'relative'}}><input ref={ref} id={id} type={type} value={value} onChange={onChange} placeholder={placeholder} disabled={disabled} aria-invalid={hasError||undefined} aria-describedby={help&&id?id+'-help':undefined} autoCapitalize={autoCapitalize} autoCorrect={autoCorrect} spellCheck={spellCheck} maxLength={maxLength} style={{borderColor:hasError?'#f04452':undefined,paddingRight:onClear?42:16,...style}}/>{onClear&&value&&<button className="web-field-clear" onClick={onClear} aria-label="입력 지우기" type="button">×</button>}</div>{help&&<p id={id?id+'-help':undefined} style={{fontSize:13,color:hasError?'#f04452':'#8b95a1',margin:'7px 0 0'}}>{help}</p>}</div>;});
export const TextField=Field;
TextField.Clearable=Field;
TextField.Button=({id,value,placeholder,onClick,right,...props})=><button id={id} className="web-field-button" onClick={onClick} aria-haspopup={props['aria-haspopup']} aria-expanded={props['aria-expanded']}><span>{value||placeholder}</span>{right}</button>;
export function TextArea({id,value,onChange,placeholder,minHeight=96,maxLength,style}) {return <textarea id={id} className="web-textarea" value={value} onChange={onChange} placeholder={placeholder} maxLength={maxLength} style={{minHeight,...style}}/>;}
export function BottomCTA(props){return <div className="web-bottom-cta"><Button {...props} display="block" size="xlarge"/></div>;}
export function Switch({checked,onChange,disabled}){return <button type="button" role="switch" aria-checked={checked} aria-label="알림 설정" disabled={disabled} onClick={()=>onChange?.(!checked)} className={`web-switch ${checked?'on':''}`}><span/></button>;}
export const Skeleton=({width='100%',height=20,style})=><div style={{width,height,borderRadius:8,background:'#f2f4f6',...style}}/>;
const Image=({src,name,frameShape,style,...props})=><img src={src||`https://static.toss.im/icons/png/4x/${name}.png`} alt={props.alt||''} aria-hidden={props['aria-hidden']} style={{display:'inline-block',width:frameShape?.width||24,height:frameShape?.width||24,objectFit:'contain',...style}}/>;
function Icon({name,color='#8b95a1',frameShape}) {return <svg width={frameShape?.width||20} height={frameShape?.width||20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" aria-hidden="true">{name?.includes('home')?<path d="M3 11 12 3l9 8v10h-6v-7H9v7H3z"/>:name?.includes('gift')?<><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8C2 8 5 0 9 4l3 4c10 0 7-8 3-4z"/></>:<path d="m9 5 7 7-7 7"/>}</svg>;}
export const Asset={Image,Icon,frameShape:{CleanW250:{width:250},CleanW24:{width:24},CleanW20:{width:20},CleanW16:{width:16}}};
export function Stepper({children}){return <div style={{padding:'0 24px'}}>{children}</div>;}
export function StepperRow({left,center}){return <div style={{display:'flex',alignItems:'center',gap:14,minHeight:72}}>{left}<div>{center}</div></div>;}
StepperRow.NumberIcon=({number})=><span style={{width:28,height:28,borderRadius:'50%',background:'#e8f3ff',color:'#3182f6',display:'grid',placeItems:'center',flexShrink:0,fontWeight:700}}>{number}</span>;
StepperRow.Texts=({title})=><h2 style={{fontSize:16,fontWeight:500,margin:0,lineHeight:1.5}}>{title}</h2>;
