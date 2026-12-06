

export function Glyph({ name, size = 20 }) {
  const paths = {
    bag: <><path d="M5 8h14l1 13H4L5 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></>,
    search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    minus: <path d="M5 12h14" />,
    chevron: <path d="m7 10 5 5 5-5" />,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function Artwork({ style = "custom" }) {
  const illustrations = {
    vase: <><path d="M48 33c3 7 3 13-1 19l-7 11c-2 4-3 9-3 16v26c0 8 6 14 13 14h34c7 0 13-6 13-14V79c0-7-1-12-3-16l-7-11c-4-6-4-12-1-19Z" /><path d="M44 69h52M43 78h54M43 88h54M44 98h52" /></>,
    lamp: <><path d="M50 29h44l15 38H35l15-38Z" /><path d="M72 67v35m-15 0h30m-25 0-5 12m25-12 5 12" /><path d="M60 42h24" /></>,
    organizer: <><rect x="23" y="52" width="98" height="50" rx="8" /><path d="M53 52v50m39-50v50" /><rect x="33" y="39" width="20" height="13" rx="4" /><rect x="62" y="32" width="19" height="20" rx="4" /><rect x="91" y="40" width="20" height="12" rx="4" /></>,
    hook: <><path d="M34 44h75v15H34z" /><path d="M48 59v24c0 8 6 13 13 13h8c6 0 10-4 10-10 0-5-4-9-9-9" /><path d="M76 59v24c0 8 6 13 13 13h8c6 0 10-4 10-10 0-5-4-9-9-9" /><circle cx="48" cy="51" r="2" /><circle cx="95" cy="51" r="2" /></>,
    gift: <><rect x="35" y="54" width="76" height="54" rx="4" /><path d="M30 46h86v15H30zM72 46v62" /><path d="M72 46c-16 0-25-3-25-11 0-5 4-8 9-8 8 0 13 9 16 19Zm0 0c16 0 25-3 25-11 0-5-4-8-9-8-8 0-13 9-16 19Z" /></>,
    custom: <><path d="m72 29 38 22v44l-38 22-38-22V51l38-22Z" /><path d="m34 51 38 23 38-23M72 74v43" /><path d="M56 42v19m32-19v19" /></>,
    dragon: <><path d="M42 79c6-18 25-28 43-23l17 6 9-11 13 3-8 12 7 11-11 5-9-8-12 8-7 18-11 2-3-15-13 12-10-4 8-14-13 8-8-5Z" /><path d="m44 75-14-7 4 15m30-25-3-13 12 9m15 1 5-11 9 10m-40 43 2 10m18-10-2 10" /><circle cx="101" cy="68" r="2" /></>,
    octopus: <><path d="M49 73c0-17 10-29 23-29s23 12 23 29v4H49Z" /><circle cx="64" cy="64" r="2" /><circle cx="81" cy="64" r="2" /><path d="M52 77c-12 4-18 12-13 19 4 6 12 2 18-3m-7-13c-10 9-12 19-5 23 6 3 11-4 14-11m9-14c-6 13-4 23 4 24 7 0 8-9 7-17m5-7c1 13 8 21 15 18 6-3 3-11-3-18m-6-4c10 6 20 5 22-2 2-7-7-10-18-8" /></>,
    phoneStand: <><rect x="49" y="29" width="39" height="70" rx="6" /><path d="M61 38h15m-10 53h6M42 102l26-3-13 18H42l11-18m14 3 24 8 13 8H67" /></>,
    headphoneStand: <><path d="M42 74V63a30 30 0 0 1 60 0v11" /><path d="M41 69h12v31H41zM91 69h12v31H91zM67 100v12m-18 0h36" /></>,
    moonLamp: <><path d="M88 37a41 41 0 1 0 25 61A34 34 0 0 1 88 37Z" /><path d="M72 109v8m-17 0h34" /><circle cx="94" cy="59" r="2" /><circle cx="103" cy="73" r="1.5" /></>,
    keychain: <><circle cx="53" cy="52" r="17" /><circle cx="53" cy="52" r="9" /><path d="M64 64 96 96l-5 5 6 6-8 8-6-6-5 5-14-14 5-5-7-7 7-7" /><path d="m78 78 12-12 11 11-12 12" /></>,
    planter: <><path d="M43 69h58l-6 41c-1 7-6 11-13 11H62c-7 0-12-4-13-11Z" /><path d="M40 63h64v9H40zM72 61V36m0 15c-10 0-16-5-17-15 10 0 16 5 17 15Zm0-7c1-10 7-15 17-15-1 10-7 15-17 15Z" /><path d="M49 84h46m-44 10h42" /></>,
    cableOrganizer: <><path d="M42 68c0-10 8-18 18-18s18 8 18 18v13c0 10 8 18 18 18s18-8 18-18" /><path d="M42 69v14m72-2V67M35 83h14m58-1h14" /><rect x="35" y="60" width="14" height="20" rx="4" /><rect x="107" y="58" width="14" height="20" rx="4" /></>,
    chessSet: <><path d="M37 101h70v13H37zM43 94h58v7H43z" /><path d="M49 92c0-6 5-10 11-11l-5-18h22l-5 18c6 1 11 5 11 11Zm12-38 10-17 10 17-10 8Z" /><path d="M47 64h12m27 30h18m-14-7h9m-6-8h6" /></>,
    bookHolder: <><path d="m40 103 34-56 34 56H40Z" /><path d="M46 96h57m-37-35v39m36-28-23-9" /><path d="M36 108h76v8H36z" /></>,
    architecture: <><path d="M35 110h78M43 110V70l29-21 29 21v40" /><path d="M56 110V85h32v25m-31-40h9v12h-9zm23 0h9v12h-9zM66 49V37h12v12" /><path d="m36 70 36-27 36 27" /></>,
    nameplate: <><rect x="34" y="48" width="76" height="51" rx="5" /><circle cx="44" cy="58" r="2" /><circle cx="100" cy="58" r="2" /><path d="M52 73h40m-33 10h26M48 99v12m48-12v12m-56 0h64" /></>,
    miniCar: <><path d="m31 88 7-18c2-5 6-8 12-8h38c6 0 10 3 13 8l12 18v17H31Z" /><path d="m49 64 9-18h30l13 18M40 78h17m31 0h18" /><circle cx="49" cy="103" r="10" /><circle cx="98" cy="103" r="10" /></>
  };
  return <svg className="product-artwork" viewBox="0 0 144 144" role="img" aria-label="3D printed product illustration"><circle className="art-shadow" cx="73" cy="116" r="36" /><g className="art-object">{illustrations[style] ?? illustrations.custom}</g></svg>;
}
