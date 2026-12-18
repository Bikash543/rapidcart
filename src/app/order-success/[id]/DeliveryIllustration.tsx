import s from "./OrderSuccess.module.css";

export default function DeliveryIllustration() {
  return (
    <svg className={s.art} viewBox="0 0 540 260" fill="none" aria-hidden="true">
      <circle cx="332" cy="135" r="112" fill="#fff9d9" />
      <path fill="#fffef1" d="M117 64c2-13 20-16 27-7 8-25 43-20 46 2 10-4 20 3 21 11h-97zM362 44c1-8 10-14 18-10 5-19 34-18 38 2 8-4 18 1 19 9z"/>
      <path fill="#cedfad" d="M31 205Q135 92 272 172q167-103 284-31v123H0z" />
      <path fill="#b6d197" d="M96 158h37v-40h47v84H96zm250 27V90h29v-7h8v7h16v81h12v-42h13v-10h41v72zm134 0V74h34v22h28v107z"/>
      <path stroke="#e9efcc" strokeWidth="5" strokeDasharray="8 7" d="M148 130v49m15-49v49m197-78v53m16-53v53m60-21v41m14-41v41m42-84v50m12-50v50"/>
      <path fill="#9fc17f" d="M18 220Q158 153 293 189c122 27 146-48 250-50v126H18z" />
      <path fill="#79a96e" d="M401 211c-3-15 8-29 24-28q6-28 30-26c2-49 25-87 39-25q19-10 28 21 17-71 37-12v103z"/>
      <path fill="#548d60" d="M462 219q-40-21-27-36 6-7 25 6-2-37 20-19 6-38 20-34 14 3 10 42 34-57 46-24v81z"/>
      <path d="M423 209q74-25 117-18v77H0v-25q43-62 156-32z" fill="#b2cf8b"/>
      <path d="M84 231q229-42 469-15v46H58z" fill="#d9e6ad" />
      <path d="M267 74q36-53 83-22c38 24 3 55 38 58 26 3 32-31 60-28" stroke="#4d8050" strokeDasharray="4 7" strokeLinecap="round" strokeWidth="2.5"/>
      <g className={s.pin}>
        <path d="M450 85c-4-5-25-25-25-40a25 25 0 1 1 50 0c0 15-20 35-25 40Z" fill="#f07c41"/>
        <circle cx="450" cy="45" r="10" fill="#fff9e9"/>
      </g>
      <ellipse cx="262" cy="230" rx="167" ry="9" fill="#88a867" opacity=".54"/>
      <g className={s.scooter} strokeLinejoin="round" strokeLinecap="round">
        <g stroke="#709b50" strokeWidth="3.5">
          <path d="M80 159h30m-54 12h39m-22 12h16" />
        </g>
        {[164, 360].map(cx => (
          <g key={cx}>
            <circle cx={cx} cy="197" r="34" fill="#163c32"/>
            <circle cx={cx} cy="197" r="22" fill="#fff6db"/>
            <circle cx={cx} cy="197" r="15" fill="#a9bda8"/>
            <circle cx={cx} cy="197" r="8" fill="#245840"/>
          </g>
        ))}
        <path d="m318 102 42 94" stroke="#264e3e" strokeWidth="11"/>
        <path d="M316 187c4-23 25-40 49-37 16 1 31 12 37 29l-80 16Z" fill="#217a4d"/>
        <path d="M342 160q28-14 47 9" stroke="#7fc47e" strokeWidth="4"/>
        <path d="M129 161h96l40 26h35l30-41 10 20-23 34q-4 6-14 6H188z" fill="#134630"/>
        <path d="M204 181c24-15 21-40 33-47 8-3 13 0 16 11l13 41h31q18-5 12-39l-12-48q-3-9 12-10l19 4q11 22 23 57-15 41-42 46H196Z" fill="#2e9458"/>
        <path d="m310 111 9 34q7 29-10 39" stroke="#a3d67c" strokeWidth="5"/>
        <path d="M267 184h35" stroke="#10392f" strokeWidth="6"/>
        <path d="M101 183q8-54 65-60h55q17 8 27 55l-8 14H106Z" fill="#1b7847"/>
        <path d="M104 174q14-39 62-44l51-1q12 1 18 16l6 16H115Z" fill="#32985a"/>
        <path d="M123 154q20-17 40-17h32" stroke="#90cf78" strokeWidth="4"/>
        <rect x="97" y="161" width="11" height="18" rx="5" fill="#ea683c"/>
        <rect x="155" y="185" width="77" height="20" rx="10" fill="#25523e"/>
        <circle cx="166" cy="195" r="6" fill="#92ab94"/>
        <path d="M171 110h80q17 0 12 15-3 6-15 6h-88z" fill="#153e30"/>
        <path d="M317 92q-15-10-31-10h-9" stroke="#163d2f" strokeWidth="7"/>
        <path d="m306 87-4-23-9-2" stroke="#174431" strokeWidth="3"/>
        <ellipse cx="289" cy="60" rx="11" ry="8" fill="#2e8650" transform="rotate(20 289 60)"/>
        <path d="M339 68q-34 3-33 20 0 13 33 13z" fill="#1b7647"/>
        <ellipse cx="339" cy="84.5" rx="9" ry="16.5" fill="#173d30"/>
        <ellipse cx="340" cy="84.5" rx="6" ry="13" fill="#ffdf83"/>
        <path d="M358 80l9-2m-9 11 9 2" stroke="#f6b940" strokeWidth="3"/>
        <path d="M131 97Q99 83 93 50q27-1 41 23-13-39 6-50 19 16 12 53 10-29 29-28l-14 51Z" fill="#3e9252"/>
        <path d="M123 83q-7-13-16-20m32 15 1-39" stroke="#9dce6d" strokeWidth="3"/>
        <path d="M162 86q17-62 42-73 18-7 19 14-1 17-36 70z" fill="#eea345"/>
        <path d="M192 28q2 7 13 10m-22 3q3 10 14 11m-21 3q3 10 13 11" stroke="#ffe19a" strokeWidth="5"/>
        <circle cx="153" cy="73" r="21" fill="#e95939"/>
        <path d="m153 57-8-10 11 5 12-5-6 11 7 5-14-2-10 4Z" fill="#236c3d"/>
        <path d="M195 81q-13-16 5-25 3-17 18-9 16-6 18 10 11 18-13 23z" fill="#77aa43"/>
        <path d="M110 70h112l-9 63h-95z" fill="#de9f54"/>
        <path d="M110 70h91l-9 63h-74z" fill="#f4c77d"/>
        <path d="M110 70h112" stroke="#fada99" strokeWidth="7"/>
        <path d="M138 81q2 25 16 24t16-24" stroke="#865735" strokeWidth="4"/>
        <path d="M109 134h98" stroke="#163f33" strokeWidth="6"/>
      </g>
    </svg>
  );
}
