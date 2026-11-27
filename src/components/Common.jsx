import React from 'react';


export function PageHeading({eyebrow,title,subtitle,children}) { return <div className="page-heading"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>{children}</div>; }

export function Progress({value,color='primary'}) { return <div className={`progress-track ${color}`}><span style={{width:`${value}%`}}/></div>; }

export function SimpleStat({icon:Icon,label,value}){return <div className="panel simple-stat"><span className="simple-stat-icon"><Icon size={18}/></span><span>{label}</span><strong>{value}</strong></div>}
