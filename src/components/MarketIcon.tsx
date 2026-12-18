const paths = {
  store: <><path d="M4 11v9h16v-9M3 9l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z"/><path d="M9 20v-6h6v6"/></>,
  history: <><path d="M3 11a9 9 0 1 1 2 7M3 5v6h6"/><path d="M12 7v5l3 2"/></>,
  bag: <><path d="M5 7h14l1.4 14H3.6L5 7Z" /><path d="M8.4 9V6a3.6 3.6 0 1 1 7.2 0v3" /></>,
  cart: <><path d="M2 3h3l2.4 12h11.2l2.5-9H6"/><circle cx="9" cy="20" r="1.25"/><circle cx="18" cy="20" r="1.25"/></>,
  pin: <><path d="M20 10c0 5.6-8 12-8 12S4 15.6 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/></>,
  down: <path d="m6 9 6 6 6-6"/>,
  search: <><circle cx="10.5" cy="10.5" r="7.3"/><path d="m16 16 5 5"/></>,
  orders: <><path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm-9 5 9 5 9-5m-9 5v10M7.5 4.5l9 5V13"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4.5 21v-1.5a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6V21"/></>,
  heart: <path d="M20.3 5.1a5.8 5.8 0 0 0-8.3.4 5.8 5.8 0 0 0-8.3-.4c-2.4 2.4-2.1 6.3.4 8.8l7.9 7 7.9-7c2.5-2.5 2.8-6.4.4-8.8Z"/>,
  arrow: <path d="M4 12h16m-7-7 7 7-7 7"/>,
  right: <path d="m9 5 7 7-7 7"/>,
  left: <path d="m15 5-7 7 7 7"/>,
  edit: <><path d="M13 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 4 4 4m-11 7 1-4 8-8a2.83 2.83 0 1 1 4 4l-8 8-5 1Z"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  locate: <><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></>,
  leaf: <><path d="M20.5 3C12 3 5 6 5 13a6.2 6.2 0 0 0 6 6c7 0 9.5-8.5 9.5-16Z"/><path d="M3 21 15 9"/></>,
  plus: <path d="M5 12h14M12 5v14"/>,
  minus: <path d="M5 12h14"/>,
  close: <path d="m5 5 14 14M5 19 19 5"/>,
  logout: <><path d="M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></>,
};

export function MarketIcon({ name, size = 22 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
