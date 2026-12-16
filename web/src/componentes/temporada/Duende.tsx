// Duendecito navideño que cruza la pantalla por abajo, cargando un regalo: camina de izquierda a
// derecha, descansa fuera de la vista y vuelve en sentido contrario. Todo con CSS (globals.css,
// «Duende navideño»): no recibe clics, no tapa nada importante y no aparece para quien pidió
// «reducir movimiento».
export function Duende() {
  return (
    <div aria-hidden="true" className="duende">
      <div className="duende-giro">
        <svg className="duende-cuerpo" viewBox="0 0 64 88" width="64" height="88">
          {/* Pierna de atrás */}
          <g className="duende-pierna duende-pierna-b">
            <rect x="25" y="58" width="6" height="20" rx="2" fill="#fff" />
            <path d="M25 62h6M25 67h6M25 72h6" stroke="#c8303b" strokeWidth="2.6" />
            <path d="M24 77h9c4 0 6-3 8-1-1 3-4 5-8 5h-9z" fill="#1f5c34" />
          </g>
          {/* Pierna de adelante */}
          <g className="duende-pierna duende-pierna-a">
            <rect x="31" y="58" width="6" height="20" rx="2" fill="#fff" />
            <path d="M31 62h6M31 67h6M31 72h6" stroke="#c8303b" strokeWidth="2.6" />
            <path d="M30 77h9c4 0 6-3 8-1-1 3-4 5-8 5h-9z" fill="#2f8a4c" />
          </g>
          {/* Traje con el borde en picos */}
          <path d="M23 38c2-3 16-3 18 0l3 22-3 3-3-3-3 3-3-3-3 3-3-3-3 3-3-3z" fill="#2f8a4c" />
          <rect x="21.5" y="50" width="21" height="4" rx="1" fill="#5a3418" />
          <rect x="30" y="49.5" width="5" height="5" rx="1" fill="none" stroke="#e8c07a" strokeWidth="1.4" />
          {/* Cabeza */}
          <path d="M23 25l-7-4 5 8z" fill="#f2bf95" />
          <circle cx="32" cy="27" r="10" fill="#f6cfa8" />
          <circle cx="36.5" cy="25.5" r="1.2" fill="#2a1c14" />
          <circle cx="41.6" cy="28" r="1.6" fill="#f2a98a" />
          <circle cx="37" cy="30.5" r="1.8" fill="#f4a0a0" opacity="0.7" />
          <path d="M34 32.5c1.5 1.2 3.5 1.2 5 0" stroke="#a5523f" strokeWidth="1.1" fill="none" strokeLinecap="round" />
          {/* Gorro con cascabel */}
          <path d="M21 22c1-9 8-14 15-13 4 1 6 4 6 9z" fill="#2f8a4c" />
          <path d="M23 13c-3-5-8-8-13-7 3 2 6 6 8 11z" fill="#2f8a4c" />
          <circle cx="9.5" cy="6.5" r="3" fill="#e8c07a" />
          <rect x="20" y="19" width="23.5" height="4.5" rx="2.2" fill="#c8303b" />
          {/* Brazo y regalo */}
          <rect x="39" y="38" width="15" height="13" rx="1.5" fill="#c8303b" />
          <rect x="45" y="38" width="3" height="13" fill="#e8c07a" />
          <rect x="39" y="43" width="15" height="3" fill="#e8c07a" />
          <path d="M46.5 38c-3-4-7-3-5 0zM46.5 38c3-4 7-3 5 0z" fill="#e8c07a" />
          <path d="M33 40c3 1 6 3 7 6" stroke="#2f8a4c" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <circle cx="40.5" cy="46.5" r="2.4" fill="#f6cfa8" />
        </svg>
      </div>
    </div>
  );
}
