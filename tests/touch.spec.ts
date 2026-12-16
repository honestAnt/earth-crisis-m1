import { test, expect } from '@playwright/test'
test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } })
test('landscape multi-touch, device switch, pause, inventory and portrait hint', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('.primary').tap()
  await expect(page.locator('.touch')).toBeVisible()
  if (process.env.CAPTURE) await page.screenshot({ path: 'docs/mobile.jpg' })
  await page.getByLabel('星镜').tap()
  await page.getByLabel('瞄准').tap()
  await expect(page.locator('.focus-ring')).toBeVisible()
  const session = await page.context().newCDPSession(page)
  const box = (await page.locator('.stick').boundingBox())!
  const a = { x: box.x + box.width / 2, y: box.y + 5, id: 1 }
  const b = { x: 460, y: 180, id: 2 }
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a, b] })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [a, { ...b, x: 550 }],
  })
  await expect(page.locator('.location')).not.toContainText('N -22')
  await expect(page.locator('.compass span')).not.toContainText('0°')
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.getByLabel('背包', { exact: true }).tap()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByLabel('关闭背包').tap()
  await page.getByLabel('暂停').tap()
  await expect(page.locator('h1')).toHaveText('行动暂停')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.rotate')).toBeVisible()
})

test('touch drag moves cargo between slots and a cancelled gesture keeps it in place', async ({
  page,
}) => {
  await page.goto('/#storm')
  await page.evaluate(() => localStorage.setItem('northern07.stash.v1', '{"battery":1,"packs":0}'))
  await page.reload()
  await page.getByRole('button', { name: /物资仓库/ }).tap()
  await page.getByLabel('携带电池').tap()
  await page.getByText('确认携带').tap()
  await page.locator('.primary').tap()
  await page.getByLabel('背包', { exact: true }).tap()
  const session = await page.context().newCDPSession(page)
  const slot = (cell: number) => page.locator('[data-side="bag"][data-cell="' + cell + '"]')
  const point = async (cell: number) => {
    const r = (await slot(cell).boundingBox())!
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 }
  }
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [await point(0)],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [await point(4)],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(slot(4)).toHaveClass('battery')
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [await point(4)],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [await point(0)],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await expect(slot(4)).toHaveClass('battery')
  await expect(slot(4)).toHaveCSS('transform', 'none')
})

test('touch can configure M4 ammunition and hold fire to empty the magazine', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('减少弹药').tap()
  await expect(page.getByLabel('初始弹药')).toHaveValue('270')
  await page.getByLabel('初始弹药').fill('6')
  await page.locator('.primary').tap()
  await expect(page.locator('.charge')).toContainText('06 / 00')
  const session = await page.context().newCDPSession(page)
  const r = (await page.getByLabel('射击', { exact: true }).boundingBox())!
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 }],
  })
  await expect(page.locator('.charge')).toContainText('弹药耗尽')
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
})

test('touch cycles through heavy weapons and returns to the first group', async ({ page }) => {
  await page.goto('/')
  await page.locator('.primary').tap()
  for (const name of ['加特林', '手榴弹', 'M4 自动步枪']) {
    await page.getByLabel('下一组装备').tap()
    await page.getByLabel(name, { exact: true }).tap()
    await expect(page.locator('.kit-label')).toContainText(name)
  }
})
