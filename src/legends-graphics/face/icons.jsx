import React from 'react'

const lines = {
  hair:'M4 13Q1 4 11 3Q19 1 21 9Q16 7 11 11Q7 14 4 13ZM9 10Q11 7 14 6M5 13Q6 21 12 21Q19 20 19 10',
  body:'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM3 10H21L15 13L16 22H13L12 16L11 22H8L9 13Z',
  clothes:'M9 3Q12 8 15 3L22 7L19 12L17 11V21H7V11L5 12L2 7Z',
  scan:'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M8 9v2m8-2v2m-8 3q4 5 8 0',
  face:'M5 10C4 0 20 0 19 10L18 16Q12 26 6 16ZM9 10v1m6-1v1m-5 4q2 2 4 0',
  eyes:'M2 12Q12 -2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  brows:'M2 9Q9 3 20 8l1 3Q9 6 2 9Zm2 7q8-7 16 0M9 15q3 6 6 0',
  nose:'M11 3Q11 9 7 14Q5 18 10 18Q14 21 16 18Q21 18 18 14m-5 2q2-2 4 0',
  mouth:'M2 12Q8 6 10 8L12 9L14 8Q16 6 22 12Q12 23 2 12ZM3 12Q12 14 21 12',
  details:'M12 2Q12 11 3 12Q12 13 12 22Q12 13 21 12Q12 11 12 2M19 3v4m-2-2h4M5 17v4m-2-2h4',
  undo:'M9 4L3 10L9 16M4 10H14Q21 10 21 16V19',
  redo:'M15 4L21 10L15 16M20 10H10Q3 10 3 16V19',
  reset:'M4 4v6h6M4 10a8.3 8.3 0 1 1 1 7',
  shuffle:'M3 6h2q3 0 7 6t7 6h2m-4-4 4 4-4 4M3 18h2q2 0 4-3M15 8q2-2 4-2h2m-4-4 4 4-4 4',
  save:'M5 3h11l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM8 3v6h8V3M7 21v-8h10v8',
  check:'M4 12l5 5L20 6',
  goggles:'M3 8Q0 9 3 15Q4 18 8 16Q10 15 10 10Q9 8 3 8ZM21 8Q24 9 21 15Q20 18 16 16Q14 15 14 10Q15 8 21 8ZM10 11Q12 10 14 11',
  zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6m-3-3v6',
  shrink:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6',
  split:'M12 2v20M8 5H5q-2 0-2 2v10q0 2 2 2h3M16 5h3q2 0 2 2v10q0 2-2 2h-3',
  handle:'M8 8l-4 4 4 4m8-8 4 4-4 4',
  minus:'M5 12h14', plus:'M5 12h14m-7-7v14',
}

export function Icon({name}){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={lines[name]}/>
  </svg>
}

const forms = {
  face:{
    Original:'M12 18C10 -1 38 -1 36 18L34 29Q24 44 14 29Z',
    Oval:'M12 20C12 -2 36 -2 36 20C36 41 12 41 12 20Z',
    Rund:'M8 20a16 16 0 1 0 32 0 16 16 0 1 0-32 0Z',
    Avlång:'M14 15C14 -2 34 -2 34 15V24C34 42 14 42 14 24Z',
    Kantig:'M10 15C10 1 38 1 38 15L37 29Q24 41 11 29Z',
    Hjärta:'M24 7C7 0 3 19 24 37C45 19 41 0 24 7Z',
  },
  eyes:{
    Original:'M5 21Q24 -2 43 21Q24 38 5 21Z',
    Runda:'M8 20C12 3 36 3 40 20C37 36 11 36 8 20Z',
    Mandel:'M3 22Q25 2 45 18Q26 36 3 22Z',
    Lyfta:'M5 24Q17 5 43 13Q31 34 5 24Z',
  },
  brows:{
    Original:'M4 22Q12 7 41 15L40 21Q15 14 4 22Z',
    Raka:'M4 17L41 15L41 21L4 20Z',
    Välvda:'M4 24Q16 3 41 17L40 22Q17 11 4 24Z',
    Markerade:'M3 20L16 11L43 17L41 25L16 17Z',
  },
  nose:{
    Original:'M23 4Q22 15 15 23Q12 29 24 30Q34 34 35 25',
    Kort:'M23 9Q22 17 17 21Q13 27 24 27Q33 31 34 23',
    Rund:'M23 5Q22 15 14 19Q6 29 23 31Q39 34 36 23',
    Smal:'M23 3Q23 15 19 25Q17 31 24 31Q32 33 32 26',
    Uppåt:'M24 6Q23 23 14 20Q11 26 23 29Q34 32 35 24',
  },
  mouth:{
    Original:'M6 19Q18 12 24 16Q30 12 42 19Q24 35 6 19Z',
    Mjuk:'M9 19Q17 9 24 15Q31 9 39 19Q24 39 9 19Z',
    Bred:'M2 19Q16 14 24 16Q32 14 46 19Q24 32 2 19Z',
    Leende:'M4 14Q24 23 44 14Q24 44 4 14Z',
  },
}

export function Shape({part,name}){
  return <svg aria-hidden="true" viewBox="0 0 48 40" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={forms[part][name]} fill="currentColor" fillOpacity={part==='brows' ? .56 : .13}/>
    {part==='face' && <path d="M24 7v25M15 19h18" strokeDasharray="2 3" opacity=".6" strokeWidth="1.2"/>}
    {part==='eyes' && <><circle cx="24" cy="20" r="6"/><circle cx="24" cy="20" r="2" fill="currentColor"/></>}
    {part==='brows' && <path d="M10 29q12-6 25 0" opacity=".6"/>}
    {part==='nose' && <path d="M25 25q3-3 6 0"/>}
    {part==='mouth' && name!=='Leende' && <path d="M9 19q15 4 30 0"/>}
  </svg>
}
