import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'

const files = [
  '1464822759023-fed622ff2c3b',
  '1470770841072-f978cf4d019e',
  '1483985988355-763728e1935b',
].map((name) => 'public/photos/' + name + '.jpg')

async function pair(page) {
  await page.locator('#hardwareButton').click()
  await page.locator('#modelAdvanced summary').click()
  await page.locator('#provider').selectOption('fal')
  await page.locator('#token').fill('test')
  await page.locator('#pair').click()
  await page.locator('#apply').click()
}
async function prepare(page) {
  await page.goto('./#train')
  await page.locator('#composeMedia').click()
  await page.locator('[name=dataset]').setInputFiles(files)
  await expect(page.locator('.trainingSet img')).toHaveCount(3)
  await page.getByLabel('Style name').fill('Coastal light')
  await page.locator('[name=trigger]').fill('SEAFOAM')
  await page.locator('.trainingEditor summary').click()
  await page.locator('[name=steps]').selectOption('1500')
  await page.getByLabel('Caption 2').fill('Blue sky')
  await page.getByLabel('Caption 2').press('Tab')
}

for (const width of [390, 1440]) {
  test('training sets reopen with their own files, captions and settings at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 880 })
    await prepare(page)
    await page.locator('#undoTraining').click()
    await expect(page.getByLabel('Caption 2')).toHaveValue('')
    await page.locator('#redoTraining').click()
    await expect(page.getByLabel('Caption 2')).toHaveValue('Blue sky')
    await page.locator('[name=rights]').check()
    await page.locator('.trainingSet button').first().click()
    await expect(page.locator('[name=rights]')).not.toBeChecked()
    await page.locator('#undoTraining').click()
    await page.locator('#saveTraining').click()
    await expect(page.locator('#trainingStatus')).toContainText('Version saved')
    await page.reload()
    await page.getByRole('button', { name: 'Reopen', exact: true }).click()
    await expect(page.getByLabel('Style name')).toHaveValue('Coastal light')
    await expect(page.getByLabel('Caption 2')).toHaveValue('Blue sky')
    await expect(page.locator('[name=steps]')).toHaveValue('1500')
    await expect(page.locator('[name=rights]')).not.toBeChecked()
    const download = page.waitForEvent('download')
    await page.locator('#zipDataset').click()
    const zip = unzipSync(await readFile(await (await download).path()))
    expect(strFromU8(zip['1.txt'])).toBe('SEAFOAM, Blue sky')
    expect(JSON.parse(strFromU8(zip['openkrea.json'])).steps).toBe(1500)
    expect(Buffer.from(zip['1.jpeg'])).toEqual(await readFile(files[1]))
  })
}

test('reconnect to the original paid job and reopen its immutable training set', async ({ page }) => {
  const jobs = []
  await page.route('http://127.0.0.1:8789/**', async (route) => {
    if (route.request().url().endsWith('/status'))
      return route.fulfill({ json: { models: [], providers: ['fal'] } })
    const job = route.request().postDataJSON()
    jobs.push(job)
    return route.fulfill({ json: job.action === 'submit'
      ? { requestId: 'training-job' } : { status: 'IN_PROGRESS' } })
  })
  await prepare(page)
  await pair(page)
  await page.locator('[name=rights]').check()
  page.once('dialog', (d) => d.dismiss())
  await page.locator('.trainingEditor [type=submit]').click()
  expect(jobs).toHaveLength(0)
  page.once('dialog', (d) => d.accept())
  await page.locator('.trainingEditor [type=submit]').click()
  await expect(page.locator('#mediaJobs')).toContainText('training-job')
  expect(jobs[0]).toMatchObject({ trigger: 'SEAFOAM', captions: true, steps: 1500, rights: true })
  await page.reload()
  await pair(page)
  await page.getByRole('button', { name: 'Check status' }).click()
  await expect(page.locator('#mediaJobs')).toContainText('IN_PROGRESS')
  await page.getByRole('button', { name: 'Edit and retrain' }).click()
  await expect(page.getByLabel('Caption 2')).toHaveValue('Blue sky')
  await expect(page.locator('[name=rights]')).not.toBeChecked()
  expect(jobs.map((j) => j.action)).toEqual(['submit', 'status'])
})
