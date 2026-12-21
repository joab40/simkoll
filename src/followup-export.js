import { followupTabs, followupActions, followupTrends, followupTrendMonths, goalStatuses } from '../shared/coach-followup.js'

export const groupNames = data => new Map(data.groups.map(group => [group.id,group.name]))
export const selectionLabel = data => data.groups.map(group=>group.name).join(' · ')
export const periodLabel = data => data.start+' – '+data.end
export const attendanceNote = 'Genomförda simpass jämfört med simmålet för samma dagar. Vila / ledigt och dagar utan simmål räknas bort. Grupp avser dagens grupptillhörighet.'
const ratio = cell => cell.target ? cell.completed/cell.target : null

// Both exports use the displayed selection and the same underlying numbers.
export function followupSheets(data) {
  const groups = groupNames(data)
  const identity = person => [person.name,groups.get(person.group)]
  const sheet = (name,columns,rows,percent=[]) => ({name,columns:['Simmare','Grupp',...columns],rows,percent})
  const sheets = [sheet(followupTabs.attendance,[...data.months,'Period'],
    data.rows.map(person => [...identity(person),...data.months.map(m=>ratio(person.months[m])),ratio(person.total)]),
    data.months.map((_,i)=>i+2).concat(data.months.length+2))]
  const trend = followupTrendMonths(data)
  if (trend.length===2) sheets.push(sheet('Trender',[...trend,'Ändring (pp)'],
    followupTrends(data).map(({person,change})=>[...identity(person),...trend.map(m=>ratio(person.months[m])),change]),[2,3]))
  if (data.canGoals) sheets.push(sheet('Utvecklingsmål',['Mål','Status','Måldatum','Uppdaterat','Nästa steg'],
    data.rows.flatMap(person=>person.goals.map(g=>[...identity(person),g.title,goalStatuses[g.status],g.target,g.updated,g.step]))))
  if (data.canGoals || data.canTalks) sheets.push(sheet('Att följa upp',['Anledning','Datum','Mål eller samtal'],
    followupActions(data).map(({person,goal,reason,date})=>[...identity(person),reason,date,goal?.title || 'Utvecklingssamtal'])))
  sheets.push(sheet('Pass per månad',['Månad','Räknade pass','Simmål','Lediga dagar','Övriga dagar utan mål'],
    data.rows.flatMap(person=>data.months.map(m=>{
      const c=person.months[m]
      return [...identity(person),m,c.target?c.completed:null,c.target || null,c.restDays,c.withoutGoal]
    }))))
  return sheets
}

export async function exportFollowup(data) {
  const {utils,writeFile}=await import('xlsx')
  const book=utils.book_new()
  for (const {name,columns,rows,percent} of followupSheets(data)) {
    const page=utils.aoa_to_sheet([columns,...rows])
    rows.forEach((row,i)=>row.forEach((value,j)=>{
      const cell=page[utils.encode_cell({r:i+1,c:j})]
      if (!cell) return
      if (percent.includes(j)) cell.z='0%'
      if (columns[j]==='Simmål') cell.z='0.00'
    }))
    page['!cols']=columns.map((label,j)=>({wch:Math.min(58,rows.reduce((w,r)=>Math.max(w,String(r[j]??'').length+2),Math.max(14,label.length+3)))}))
    page['!autofilter']={ref:page['!ref']}
    utils.book_append_sheet(book,page,name)
  }
  const meta=utils.aoa_to_sheet([['Simkoll','Uppföljning'],['Period',periodLabel(data)],['Grupper',selectionLabel(data)],
    ['Mål och samtal',data.today],['Beräkning',attendanceNote],['pp','Procentenheter mellan de två senaste avslutade månaderna i urvalet.']])
  meta['!cols']=[{wch:22},{wch:100}]
  utils.book_append_sheet(book,meta,'Urval')
  writeFile(book,'Simkoll-uppfoljning-'+data.start+'-'+data.end+'.xlsx')
}
