import { levelRules } from '../shared/legends-levels.js'
import { createContext, useContext } from 'react'

export const StudioContext=createContext({})
export const usePublished=kind=>useContext(StudioContext).studio?.[kind]

export const useLevelRules=()=>levelRules(usePublished('levels')?.value)
