// Route these questions before interpreting an answer to a curiosity prompt.
export function careerTopic(question){
  const text=question.toLowerCase()
  if(/lagkamrat|lagkompis|\blag(?:en|et|ets)?\b|lagrekord|lag-pb|hur (?:snabbt |fort )?växlar vi|våra växlingar|vilka (?:simmar|tävlar) du med/u.test(text)&&
    !/senast|vann|förlorade|hur gick|tävling|mot |lopp/u.test(text))return 'teams'
  if(/\bpb(?:n|s)?\b|person(?:liga?|ligt)? ?(?:rekord|bästa)|pers\b|bästa (?:sim)?tid|rekord|hur (?:fort|snabbt) (?:simmar|simmade)|vilken tid har|hur snabb är (?:du|jag)/u.test(text)){
    if(/jämför|jämföra|(?:du|din[at]?|ditt) (?:och|eller|mot) (?:jag|min|mitt)|(?:jag|min[at]?|mitt) (?:och|eller|mot) (?:du|din|ditt)/u.test(text))return 'compare'
    if(/\b(?:min|mitt|mina|jag|mig|simmare|simmarens|riktiga?|riktigt|verkliga?|verkligt|tempus|irl|simkoll)\b/u.test(text)&&!/i spelet|avatarens|min avatar/u.test(text))return 'real'
    return 'game'
  }
  if(/lagkänsl.*(?:lopp|fart|vann)|fick .*lagkänsl|norrlandscup|sverigetour|(?:senaste?|förra|minns|ihåg|hur gick|vilka|vann|förlorade|var|när).*tävl|tävl(?:ade|at)|\bkm\b|(?:sista|senast|minns|ihåg|tidigare|förra|vann|förlorade|hur gick|vilka|hur många).*lopp|(?:vann|förlorade) (?:vi|du)|hur gick det (?:för oss|mot)/u.test(text))return 'races'
}
