import React from 'react';

// A single low-resolution landscape shares its silhouettes across both light settings.
export default function MeadowWindow({ night }) {
  return <svg className="meadow-window" viewBox="0 0 128 86" shapeRendering="crispEdges" aria-hidden="true">
    <rect x="7" y="8" width="114" height="72" fill="#30272b"/>
    <rect x="11" y="11" width="106" height="63" fill={night ? '#293957' : '#9ecbd1'}/>
    {night ? <g fill="#e4dbad">
      <path d="M77 16h5v2h-4v5h4v2h-6v-2h-2v-5h3z"/>
      <path d="M27 21h1v1h-1zM42 27h2v1h-2zM61 15h1v2h-1zM97 25h1v2h-1zM55 35h1v1h-1z"/>
    </g> : <g>
      <path fill="#ffe3a0" d="M77 17h6v2h2v6h-2v2h-6v-2h-2v-6h2z"/>
      <path fill="#e1ece0" d="M24 27h5v-3h7v2h5v3H24zM88 34h5v-2h7v2h5v2H88z"/>
    </g>}
    <path fill={night ? '#3b5266' : '#849f91'} d="M11 44h8v-3h8v-4h8v-4h8v3h5v3h9v3h12v-4h8v-3h12v3h8v4h9v-2h11v34H11z"/>
    <path fill={night ? '#344f59' : '#9eae75'} d="M11 46h20v-3h12v2h16v4h17v2h13v-4h12v-3h16v29H11z"/>
    <path fill={night ? '#233f48' : '#63835e'} d="M11 60h12v-2h13v-3h17v-2h24v-2h15v-2h12v-2h13v27H11z"/>
    <path fill={night ? '#476067' : '#d0b879'} d="M83 48h7v2h-9v2H70v2H57v3H46v3H35v4h-9v6H15v-9h10v-3h13v-3h13v-3h15v-2h17z"/>
    <g fill={night ? '#192f3b' : '#496951'}>
      <path d="M20 48v-6h-3v-6h3v-5h5v-3h5v4h4v6h2v5h-8v5zM97 47v-5h-4v-7h3v-6h5v-4h4v6h3v4h4v7h-10v5z"/>
      <path d="M14 68h11v-2h12v3h17v-2h8v3h17v-3h10v-2h13v-2h15v11H14z"/>
    </g>
    <path fill={night ? '#677074' : '#99815b'} d="M76 58v-5h2v2h8v-5h2v3h10v-4h2v8h-2v-2H88v4h-2v-2h-8v3h-2z"/>
    {night ? <g className="meadow-nightlight">
      <rect x="85" y="46" width="5" height="6" fill="#d9a157" opacity=".45"/>
      <rect x="86" y="47" width="3" height="4" fill="#ffe6a1"/>
    </g> : <g>
      <path fill="#e7d49c" d="M38 63h2v2h-2zM46 61h1v1h-1zM81 66h2v1h-2zM105 59h2v1h-2zM57 58h1v1h-1z"/>
      <g className="field-butterfly"><path fill="#b45642" d="M39 48h2v2h1v-3h2v3h-2v1h-2v-1h-1z"/></g>
      <g className="field-butterfly second"><path fill="#f5d36d" d="M80 42h2v2h1v-3h2v3h-2v1h-2v-1h-1z"/></g>
    </g>}
    <path fill="#644936" d="M61 11h3v63h-3zM11 39h106v3H11z"/>
    <path fill="#b68b60" d="M61 11h1v63h-1zM11 39h106v1H11z"/>
    {[false, true].map(right => <g key={String(right)} transform={right ? 'translate(128) scale(-1 1)' : undefined}>
      <path fill="#483b44" d="M5 8h29v8h-3v8h-3v7h-4v6h-4v10h-3v5h3v9h3v10H5z"/>
      <path fill={night ? '#6b626a' : '#ac7967'} d="M5 8h26v7h-3v8h-3v7h-3v6h-4v11h-3v6h3v8h3v8H5z"/>
      <path fill={night ? '#93828a' : '#d09a7d'} d="M10 9h4v18h-1v13h-2v6H9V31h1zM22 9h3v10h-2v9h-2v7h-3v4h-2v-8h3V21h3zM9 52h3v9h2v8h-4z"/>
      <path fill="#c5aa73" d="M5 46h12v3H5zM16 49h2v5h2v3h-3v-4h-1z"/>
    </g>)}
    <path fill="#473635" d="M2 4h124v4H2zM3 74h122v6h-4v3H7v-3H3z"/>
    <path fill="#b58e65" d="M2 4h124v2H2zM3 74h122v3H3z"/>
    <path fill="#dbbc81" d="M1 3h4v5H1zM123 3h4v5h-4z"/>
  </svg>;
}
