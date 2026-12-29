import React from 'react'

export default function LogoIcon({ className = "w-6 h-6" }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-label="RAYAN AFZAR">
      <defs>
        <linearGradient id="ra-mark-gradient" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFD08A" />
          <stop offset="0.48" stopColor="#FF8A24" />
          <stop offset="1" stopColor="#E64A00" />
        </linearGradient>
      </defs>
      <path d="M32 3.5 57 17.8v28.4L32 60.5 7 46.2V17.8L32 3.5Z" fill="url(#ra-mark-gradient)" />
      <path d="M19 45V19h15.2c7.1 0 11.3 3.5 11.3 9.3 0 4.1-2.1 6.9-5.9 8.2L46 45H35.8l-5.1-7.1h-3V45H19Zm8.7-14.1h5.8c2.2 0 3.3-.8 3.3-2.5s-1.1-2.5-3.3-2.5h-5.8v5Z" fill="#17100B" />
      <path d="M12 17.5 32 6l20 11.5" stroke="#FFF1DD" strokeOpacity=".55" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
