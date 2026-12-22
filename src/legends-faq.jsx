import React from 'react'
import { legendsTrainingExample, legendsTrainingFaq } from '../shared/legends-faq.js'
import './legends-faq.css'

export default function LegendsFaq() {
  return <details className="legends-faq">
    <summary>
      <span aria-hidden="true">?</span>
      Vanliga frågor om energi, Gainz, XP och mynt
    </summary>
    <div className="lf-example">
      <strong>Exempel · Från ett simpass till 25 XP</strong>
      <p>{legendsTrainingExample}</p>
    </div>
    <dl>{legendsTrainingFaq.map(({ question, answer }) =>
      <div key={question}>
        <dt>{question}</dt>
        <dd>{answer}</dd>
      </div>
    )}</dl>
  </details>
}
