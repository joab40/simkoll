import React from 'react'

const icons = {
  mix:'M3 6H5C11 6 13 18 19 18H21M18 15L21 18L18 21M3 18H5Q7 18 9 15M15 9Q17 6 19 6H21M18 3L21 6L18 9',
  undo:'M9 5L3 11L9 17M3 11H15Q21 11 21 18',
  reset:'M4 5V11H10M4 11A8 8 0 1 1 6 18',
  check:'M4 12L9 17L20 6',
  none:'M5 5L19 19M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12',
  expand:'M4 10V4H10M14 4H20V10M20 14V20H14M10 20H4V14',
  close:'M5 5L19 19M5 19L19 5',
  waves:'M2 7Q4 5 7 7T12 7T17 7T22 7M2 12Q4 10 7 12T12 12T17 12T22 12M2 17Q4 15 7 17T12 17T17 17T22 17',
  shirt:'M8 3Q12 10 16 3L22 7L19 12L17 11V21H7V11L5 12L2 7Z',
  jammers:'M5 3H19L21 20H14L12 11L10 20H3ZM5 6H19M4 13L8 6M20 13L16 6',
  cap:'M2 17C2 1 22 1 22 17V19Q12 17 2 19ZM6 13Q7 10 10 9',
  watch:'M8 6L9 2H15L16 6M8 18L9 22H15L16 18M19 12A7 7 0 1 1 5 12A7 7 0 1 1 19 12M12 9V12L14 13',
}
export function Icon({name}) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={icons[name]} />
  </svg>
}
