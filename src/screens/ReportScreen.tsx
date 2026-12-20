/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: The bug report card after a won fight: what the bug did, the one-line fix in real Python, the concept, the Bug Bounty earned with any bonuses, and the concepts proved. Arriving here plays the fight won flourish.
 * Decision: The design doc calls this "where the learning sticks", so the fix is a real code block the player can read and copy, not game words, and the card looks like a bug report pinned to a sticky note. Bonuses are listed in words, never only as a bigger number. Continue is the one accent. The concept ends with a quiet link to that tier's reference card in The Repo, which keeps the run and comes back to this report. The flourish plays here because every won fight reaches this report and a passed room never does, while the screens after it differ (card reward, map, the walk down, the run end). It plays once per report: coming back from The Repo shows the same report object, so it stays quiet. Version 1.3 (stage 5, Task 11): a report reached by Continue run is quiet, since its flourish played when the fight was won; it still counts as heard, so a trip to The Repo and back stays quiet too.
 */
import { useGame } from '../app/GameProvider.tsx'
import { useSoundOnArrive } from '../app/SoundProvider.tsx'
import { BUG_REPORTS } from '../content/bugReports.ts'
import { Button } from '../ui/Button.tsx'
import { BONUS_WORDS, TIER_NAMES, bugName, tiersInWords } from './between/words.ts'

// Renders the bug report for the room just won; one reached by Continue run stays quiet, since its flourish played when the fight was won.
export function ReportScreen() {
  const { state, dispatch, resumedReport } = useGame()
  const report = state.report!
  useSoundOnArrive(report === resumedReport ? null : 'fightWon', report)
  const content = BUG_REPORTS[report.bugId]
  const proved = report.provedTiers
  return (
    <article className="between bug-report" aria-labelledby="screen-heading">
      <p className="kicker">Bug report</p>
      <h1 id="screen-heading" tabIndex={-1}>
        {bugName(report.bugId)}
      </h1>
      <section className="report-part">
        <h2>What it did</h2>
        <p>{content.whatItDid}</p>
      </section>
      <section className="report-part">
        <h2>The fix</h2>
        <pre className="report-fix">
          <code>{content.fix}</code>
        </pre>
      </section>
      <section className="report-part">
        <h2>Concept</h2>
        <p>{content.concept}</p>
        <Button variant="quiet" className="report-concept-link" onClick={() => dispatch({ type: 'openRepo', tier: content.tier })}>
          See the {TIER_NAMES[content.tier]} card in The Repo
        </Button>
      </section>
      <section className="report-part report-pay">
        <p className="report-bounty">Bug Bounty earned: {report.bounty}</p>
        {report.bonuses.length > 0 && (
          <ul className="report-bonuses" aria-label="Bonuses">
            {report.bonuses.map((b) => (
              <li key={b}>{BONUS_WORDS[b]}</li>
            ))}
          </ul>
        )}
        {proved.length > 0 && (
          <p className="report-proved">
            {proved.length === 1 ? 'Concept proved' : 'Concepts proved'}: {tiersInWords(proved)}
          </p>
        )}
      </section>
      <div className="actions">
        <Button variant="accent" onClick={() => dispatch({ type: 'continue' })}>
          Continue
        </Button>
      </div>
    </article>
  )
}
