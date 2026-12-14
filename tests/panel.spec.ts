import { test, expect } from '@grafana/plugin-e2e';

test('shows one row per selected build for each function', async ({ gotoPanelEditPage, readProvisionedDashboard }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });
  const panel = panelEditPage.panel.locator;
  await expect(panel.getByText('NoiseReduction.apply() (v2.3.0)').first()).toBeVisible();
  await expect(panel.getByText('NoiseReduction.apply() (v2.4.0)').first()).toBeVisible();
  await expect(panel.getByText('NoiseReduction.apply() (v2.5.0)').first()).toBeVisible();
  await expect(panel.getByText('v2.3.0 (reference)')).toBeVisible();
});

test('tooltip compares a build with the reference build', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });
  // v2.4.0 gets the third palette color; its 6th bar is NoiseReduction.apply().
  await panelEditPage.panel.locator.locator('rect[stroke="#33C4D6"]').nth(5).hover();
  await expect(page.getByRole('tooltip')).toContainText('v2.3.0: 140 ms → v2.4.0: 520 ms (+380 ms, +271%)');
});

test('single build view shows marks with elapsed time', async ({ gotoPanelEditPage, readProvisionedDashboard }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '2' });
  const panel = panelEditPage.panel.locator;
  await expect(panel.getByText('NoiseReduction.apply()', { exact: true })).toBeVisible();
  await expect(panel.getByText('(+520 ms)')).toBeVisible();
});
