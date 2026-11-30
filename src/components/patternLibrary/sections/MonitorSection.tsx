import Box from '@mui/material/Box';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { srOnly } from '../../ui/srOnly';
import { IssueRow } from '../../monitor/IssueTracker/IssueRow';
import { MonitorTable } from '../../monitor/MonitorTable/MonitorTable';
import { RunHistoryTable } from '../../monitor/RunHistoryTable/RunHistoryTable';
import { PageRow } from '../../monitor/SitePagesCard/PageRow';
import { PatternEntry } from '../PatternEntry/PatternEntry';
import { PatternSection } from '../PatternSection/PatternSection';
import { SAMPLE_HISTORY, SAMPLE_ISSUE, SAMPLE_PAGES, SAMPLE_RESULTS, SAMPLE_RUNS } from './monitorSamples';

const noop = (): void => undefined;

export function MonitorSection() {
  return (
    <PatternSection id="monitor">
      <PatternEntry id="run-history" guidance="Counts show a dash until the run finishes.">
        <BezelCard>
          <RunHistoryTable runs={SAMPLE_RUNS} />
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="pages-table" guidance="Remove asks first and moves focus to the confirm button.">
        <BezelCard>
          <MonitorTable caption="Pages monitored on shop.example.com">
            <thead>
              <tr>
                <th scope="col">Page</th>
                <th scope="col">Last scan</th>
                <th scope="col">Score</th>
                <th scope="col">Open issues</th>
                <th scope="col">
                  <Box component="span" sx={srOnly}>Actions</Box>
                </th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_PAGES.map((page, index) => (
                <PageRow
                  key={page.id}
                  page={page}
                  result={SAMPLE_RESULTS[page.id]}
                  openIssues={[0, 4, 0][index]}
                  canRemove
                  disabled={false}
                  onRemove={noop}
                />
              ))}
            </tbody>
          </MonitorTable>
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="issue-row" guidance="Open History to see the timeline, or Mark fixed for the note form.">
        <BezelCard>
          <MonitorTable caption="Open issues, most severe first" minWidth={880}>
            <thead>
              <tr>
                <th scope="col">Issue</th>
                <th scope="col">Page</th>
                <th scope="col">Severity</th>
                <th scope="col">Elements</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <Box component="span" sx={srOnly}>Actions</Box>
                </th>
              </tr>
            </thead>
            <tbody>
              <IssueRow
                issue={SAMPLE_ISSUE}
                pageUrl={SAMPLE_PAGES[1].url}
                status="reopened"
                history={SAMPLE_HISTORY}
                busy={false}
                scanIdle
                onMarkFixed={noop}
                onUndo={noop}
                onRecheck={noop}
              />
            </tbody>
          </MonitorTable>
        </BezelCard>
      </PatternEntry>
    </PatternSection>
  );
}

export default MonitorSection;
