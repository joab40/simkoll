import { createContext, useContext } from 'react'

export const StudioContext=createContext({})
export const usePublished=kind=>useContext(StudioContext).studio?.[kind]
