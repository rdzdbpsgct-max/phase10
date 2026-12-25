import { useId } from 'react'

export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 56 50" width="54" height="48" aria-hidden="true">
        <g strokeWidth="2.2" stroke="var(--header)" strokeLinejoin="round">
          {['#ff5362', '#ffc933', '#38cd8f', '#4596ff'].map((fill, i) => (
            <rect
              key={fill}
              x="16"
              y={i === 0 || i === 3 ? 10 : 6}
              width="24"
              height="35"
              rx="4.5"
              transform={`rotate(${i * 19 - 29} 28 40)`}
              fill={fill}
            />
          ))}
        </g>
        <path
          d="M37 18q3 10 5 10-10 1-13 9 2-9-5-11 8 0 13-8"
          fill="#fff"
          transform="translate(2 2) scale(.96)"
        />
      </svg>
      <span className="wordmark">
        <span>
          Phase <b>10</b>
        </span>
        <span>Super Punkte Rechner</span>
      </span>
    </span>
  )
}

const hues = [
  ['#ff8873', '#ff5055', '#e32c48'],
  ['#76ceff', '#4a9eff', '#2565e5'],
  ['#71edbc', '#34cf8f', '#129669'],
  ['#ffec75', '#ffcd38', '#f5a51b'],
  ['#c5a5ff', '#b083ff', '#8250ee'],
  ['#ffa6d8', '#ff78b6', '#dc4893'],
  ['#8dfafa', '#35d4db', '#159fac'],
  ['#ffd198', '#ff9952', '#f06826'],
]

export function Avatar({ face, size = 40 }: { face: number; size?: number }) {
  const id = useId()
  const [light, mid, dark] = hues[face % hues.length]
  const style = face % 8
  const ink = '#161932'
  return (
    <svg className="avatar" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx=".38" cy=".2" r=".78">
          <stop stopColor={light} />
          <stop offset=".58" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="23" fill={`url(#${id})`} />
      <path
        d="M8 14Q13 5 25 4"
        stroke="#fff"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        opacity=".34"
      />
      <g transform={style % 2 ? 'rotate(6 24 24)' : 'rotate(-6 24 24)'} fill={ink}>
        {style === 1 ? (
          <g>
            <path d="M5 16q17 2 38 0v3l-2 1c-1 7-4 9-9 8-4 0-5-3-7-7h-2c-2 5-3 7-8 7-6 0-7-4-8-8l-2-1Z" />
            <path d="M11 23l4-4m15 4 4-4" stroke="#6786bb" strokeWidth="2" strokeLinecap="round" />
          </g>
        ) : (
          [16, 32].map((x) => (
            <g key={x} transform={`translate(${x} 21)`}>
              {style === 2 || (style === 3 && x === 32) ? (
                <path d="M-3.5 1q3-6 7 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
              ) : style === 5 ? (
                <path d="M0 5C-11-3-4-8 0-4 4-8 11-3 0 5" fill="#98204a" />
              ) : style === 7 ? (
                <path d="M0-6 2-2 6-1 3 2 4 6 0 4-4 6-3 2-6-1-2-2Z" />
              ) : (
                <>
                  <ellipse rx={style === 4 ? 4 : 2.45} ry={style === 4 ? 5 : 3.65} />
                  <circle cx=".6" cy="-1.5" r=".8" fill="white" />
                </>
              )}
            </g>
          ))
        )}
        {style !== 1 &&
          [11, 37].map((x) => (
            <ellipse key={x} cx={x} cy="28" rx="3.5" ry="1.85" fill="#be3254" opacity=".31" />
          ))}
        {style === 4 ? (
          <ellipse cx="24" cy="31" rx="3.5" ry="4.5" />
        ) : style === 1 || style === 3 || style === 6 ? (
          <path
            d={style === 6 ? 'M17 29q4 6 7 1 4 5 7-1' : 'M18 31q7 6 13-1'}
            fill="none"
            stroke={ink}
            strokeWidth="2.9"
            strokeLinecap="round"
          />
        ) : (
          <g>
            <path d="M14 28q10 3 20 0c-1 13-18 13-20 0Z" />
            <path d="M17 29q7 2 14 0l-1 3q-6 1-12 0Z" fill="#fff" />
            <path d="M20 36q4-4 9 0-4 3-9 0" fill="#ff6379" />
          </g>
        )}
      </g>
    </svg>
  )
}

export const faceCount = hues.length

// Separate vector artwork for the printed cards, with a different cut and tint per card.
const cards = [
  { n: 3, x: 79, y: 91, a: -24, colors: ['#ff6458', '#f52e3e', '#ad172e'] },
  { n: 7, x: 166, y: 44, a: -9, colors: ['#ffe461', '#ffbc0a', '#ea7104'] },
  { n: 5, x: 255, y: 34, a: 7, colors: ['#45efad', '#04bb78', '#007c60'] },
  { n: 10, x: 333, y: 66, a: 22, colors: ['#51b5ff', '#1372f6', '#263ac3'] },
]

export function CardFan() {
  return (
    <svg className="fan" viewBox="0 0 560 244" fill="none" aria-hidden="true">
      <defs>
        <pattern
          id="dots"
          width="4.6"
          height="4.6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <circle cx="2.2" cy="2.2" r="1.1" fill="#fff" />
        </pattern>
        <linearGradient id="card-edge" x2=".15" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#d1dcf6" />
        </linearGradient>
        <linearGradient id="shine" x2=".7" y2=".6">
          <stop stopColor="#fff" stopOpacity=".6" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="card-cut">
          <rect x="6" y="6" width="132" height="203" rx="10" />
        </clipPath>
        <path id="spark" d="M0-13Q1-1 11 0 1 1 0 13-1 1-11 0-1-1 0-13" />
      </defs>
      <g strokeLinecap="round" strokeWidth="4">
        <path d="m75 71-12-14m29 7-3-16M64 85l-16-5" stroke="#ffca34" transform="rotate(-8 76 72)" />
        <path d="m497 154 18-8m-17 20 26 1m-28 11 13 6" stroke="#589aff" />
      </g>
      <use href="#spark" transform="translate(129 36) scale(.72)" fill="#609bff" />
      <use href="#spark" transform="translate(449 44)" fill="#ffd037" />
      <use href="#spark" transform="translate(476 58) scale(.55)" fill="#ffca25" />
      <use href="#spark" transform="translate(25 175) scale(.96)" fill="#2bdaa1" />
      <circle cx="391" cy="19" r="3" fill="#ff5863" />
      <circle cx="534" cy="110" r="3.5" fill="#3fd99c" />
      <circle cx="43" cy="126" r="3" fill="#7ea9ff" />
      {cards.map(({ n, x, y, a, colors: [light, mid, dark] }) => (
        <g key={n} transform={`translate(${x} ${y}) rotate(${a} 72 105)`} className="fan-card">
          <defs>
            <linearGradient id={`tint${n}`} x1="0" x2=".86" y1="0" y2="1">
              <stop stopColor={light} />
              <stop offset=".46" stopColor={mid} />
              <stop offset="1" stopColor={dark} />
            </linearGradient>
          </defs>
          <rect width="144" height="216" rx="16" fill="#9ba9d0" />
          <rect width="144" height="213" rx="16" fill="url(#card-edge)" />
          <g clipPath="url(#card-cut)">
            <rect width="144" height="215" fill={`url(#tint${n})`} />
            <path d="M-10 160Q27 59 147 30V0H-5Z" fill="url(#shine)" opacity=".55" />
            <path
              d="M-10 137Q30 49 150 29M-26 174Q27 63 154 31"
              stroke="#fff"
              strokeOpacity=".2"
              strokeWidth="1.4"
            />
            <path d="M-10 191Q96 156 155 52V234H-10Z" fill={dark} opacity=".3" />
            <path d="M-10 200Q117 153 158 45V223H-10Z" fill="url(#dots)" opacity=".26" />
            <path d="M-10 81Q24 47 97 2H-10Z" fill="url(#dots)" opacity=".29" />
            <path d="M-1 188C52 165 114 99 133 66" stroke="#fff" strokeWidth="3" opacity=".2" />
            <g transform="skewX(-7)" fill="white" fontWeight="900">
              <text x="17" y="41" fontSize="31" letterSpacing="-2">
                {n}
              </text>
              <text
                x="85"
                y="151"
                fontSize={n === 10 ? 93 : 122}
                textAnchor="middle"
                letterSpacing="-4"
                fill={dark}
              >
                {n}
              </text>
              <text x="84" y="145" fontSize={n === 10 ? 93 : 122} textAnchor="middle" letterSpacing="-4">
                {n}
              </text>
            </g>
          </g>
        </g>
      ))}
    </svg>
  )
}

export function ModeArt({ mode }: { mode: 'classic' | 'short' | 'fixed' }) {
  return (
    <svg className="mode-art" width="52" height="52" viewBox="0 0 56 56" fill="none" aria-hidden="true">
      {mode === 'classic' && (
        <g stroke="#fff" strokeWidth="2">
          {['#ff484c', '#23c282', '#2284ff'].map((fill, i) => (
            <rect
              key={fill}
              x="16"
              y="6"
              width="25"
              height="37"
              rx="4"
              fill={fill}
              transform={`rotate(${i * 24 - 23} 28 44)`}
            />
          ))}
          <path d="M29 43q12-5 20-20l-8 22Z" stroke="none" fill="#1052d3" />
          <path
            d="M34 22l4-2-3 10m6-4 1-2q2-4 4-2t-1 7q-2 5-5 3-1-1 1-6"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {mode === 'short' && (
        <g strokeLinejoin="round">
          <path d="M32 6 9 33l15 1-5 18 28-29-16 1 9-18Z" stroke="#e87b0a" fill="#e87b0a" strokeWidth="3" />
          <path d="M29 4 9 31l15 1-5 17 26-28-15 1 10-18Z" stroke="#ffda42" fill="#ffca18" strokeWidth="2" />
          <path d="M31 4 9 31l16-3 13-24" fill="#ffed79" />
        </g>
      )}
      {mode === 'fixed' && (
        <g transform="rotate(12 28 28)">
          <rect x="21" y="1" width="14" height="6" rx="2" fill="#dccdff" />
          <path d="M28 5v8m13 4 5-6" stroke="#b09bff" strokeWidth="5" />
          <circle cx="28" cy="31" r="21" fill="#7143cd" />
          <circle cx="28" cy="29" r="20" fill="#a081ff" stroke="#d3c3ff" strokeWidth="2.5" />
          <circle cx="28" cy="29" r="15" fill="#7345d0" />
          <path d="M28 18v12l7 4" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="28" cy="30" r="3.2" fill="white" />
        </g>
      )}
    </svg>
  )
}
