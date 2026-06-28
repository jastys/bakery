const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

export function IconHome(p) {
  return (
    <svg {...base} {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></svg>
  );
}

export function IconCatalog(p) {
  return (
    <svg {...base} {...p}><path d="M4 6c2.5-1.5 5.5-1.5 8 0 2.5-1.5 5.5-1.5 8 0v12c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0V6Z" /><path d="M12 6v12" /></svg>
  );
}

export function IconCart(p) {
  return (
    <svg {...base} {...p}><path d="M3 4h2l2.2 11.2a1.5 1.5 0 0 0 1.5 1.2h7.8a1.5 1.5 0 0 0 1.5-1.2L21 7H6" /><circle cx="9.5" cy="20" r="1.3" /><circle cx="17.5" cy="20" r="1.3" /></svg>
  );
}

export function IconReceipt(p) {
  return (
    <svg {...base} {...p}><path d="M6 3h12v18l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5V3Z" /><path d="M9 8h6" /><path d="M9 12h6" /></svg>
  );
}

export function IconUser(p) {
  return (
    <svg {...base} {...p}><circle cx="12" cy="8" r="4" /><path d="M5 20c1.2-3.6 4-5 7-5s5.8 1.4 7 5" /></svg>
  );
}

export function IconPlus(p) {
  return (<svg {...base} {...p}><path d="M12 5v14" /><path d="M5 12h14" /></svg>);
}

export function IconMinus(p) {
  return (<svg {...base} {...p}><path d="M5 12h14" /></svg>);
}

export function IconWheat(p) {
  return (
    <svg {...base} {...p}><path d="M12 22V9" /><path d="M12 9c0-2 1.5-3.5 3.5-3.5C15.5 7.5 14 9 12 9Z" /><path d="M12 9c0-2-1.5-3.5-3.5-3.5C8.5 7.5 10 9 12 9Z" /><path d="M12 14c0-2 1.5-3.5 3.5-3.5C15.5 12.5 14 14 12 14Z" /><path d="M12 14c0-2-1.5-3.5-3.5-3.5C8.5 12.5 10 14 12 14Z" /><path d="M12 5c0-1.5 1-2.6 2.6-2.6C14.6 4 13.6 5 12 5Z" /></svg>
  );
}

export function IconSpark(p) {
  return (
    <svg {...base} {...p}><path d="M12 3v4" /><path d="M12 17v4" /><path d="M3 12h4" /><path d="M17 12h4" /><path d="M12 7c1 3 2 4 5 5-3 1-4 2-5 5-1-3-2-4-5-5 3-1 4-2 5-5Z" /></svg>
  );
}

export function IconRepeat(p) {
  return (
    <svg {...base} {...p}><path d="M4 9a6 6 0 0 1 6-6h6" /><path d="m14 1 3 2-3 2" /><path d="M20 15a6 6 0 0 1-6 6H8" /><path d="m10 23-3-2 3-2" /></svg>
  );
}

export function IconArrowLeft(p) {
  return (<svg {...base} {...p}><path d="M15 5l-7 7 7 7" /></svg>);
}

export function IconCheck(p) {
  return (<svg {...base} {...p}><path d="M5 12.5 10 17l9-10" /></svg>);
}

export function IconClock(p) {
  return (<svg {...base} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>);
}

export function IconChat(p) {
  return (<svg {...base} {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-5A8 8 0 1 1 21 12Z" /></svg>);
}

export function IconTrash(p) {
  return (<svg {...base} {...p}><path d="M4 7h16" /><path d="M9 7V5h6v2" /><path d="M6 7l1 13h10l1-13" /></svg>);
}
