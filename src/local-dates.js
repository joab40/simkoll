import { checkinDay } from './checkin-status.js'

export const dateKey = (date) => {
  const value = new Date(date)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

export const responseDate = (response) => new Date(`${checkinDay(response)}T12:00:00`)

export const todayKey = () => dateKey(new Date())

export function weekStart(date = new Date()) {
  const value = new Date(date)
  value.setHours(0, 0, 0, 0)
  value.setDate(value.getDate() - ((value.getDay() + 6) % 7))
  return value
}
