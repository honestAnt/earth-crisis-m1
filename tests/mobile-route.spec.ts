import { test, expect, type Locator } from '@playwright/test'

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } })
test('touch only: search a supply container, drag both ways, take all and extract', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('.primary').tap()
  const session = await page.context().newCDPSession(page)
  async function point(loc: Locator, id = 1, dx = 0, dy = 0) {
    const r = (await loc.boundingBox())!
    return { x: r.x + r.width / 2 + dx, y: r.y + r.height / 2 + dy, id }
  }
  async function press(loc: Locator, until: () => Promise<void>, dx = 0, dy = 0, fast = false) {
    const touchPoints = [await point(loc, 1, dx, dy)]
    if (fast) touchPoints.push(await point(page.getByLabel('加速'), 2))
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    try {
      await until()
    } finally {
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
  }
  const stick = page.locator('.stick'),
    use = page.locator('.interact')
  const x = async () => Number((await page.locator('.location').textContent())?.split('E ')[1])
  await expect(stick).toBeVisible()
  await page.getByLabel('星镜').tap()
  await page.getByLabel('脉冲', { exact: true }).tap()
  await expect(page.locator('.equipment')).toContainText('1 / 5')
  await press(stick, () => expect.poll(x, { intervals: [40] }).toBeGreaterThanOrEqual(8), 44)
  await press(stick, () => expect(page.locator('.prompt')).toContainText('搜查补给箱'), 0, -44)
  await press(use, () => expect(page.locator('.looting')).toBeVisible())
  const battery = page.locator('[data-side="bag"].battery')
  const drag = async (from: Locator, to: Locator) => {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [await point(from)],
    })
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [await point(to)],
    })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const supply = page.locator('[data-side="box"].battery')
  await drag(supply, page.locator('[data-side="bag"][data-cell="4"]'))
  await expect(battery).toBeVisible()
  await drag(battery, page.locator('[data-side="box"][data-cell="8"]'))
  await expect(supply).toBeVisible()
  await page.getByText('全部获取').tap()
  await expect(battery).toBeVisible()
  await page.getByLabel('关闭背包').tap()
  await press(stick, () => expect.poll(x, { intervals: [40] }).toBeLessThanOrEqual(0), -44)
  await press(stick, () => expect(page.locator('.prompt')).toContainText('读取数据'), 0, -44, true)
  await press(use, () => expect(page.locator('aside')).toContainText('返回地表撤离'))
  await press(stick, () => expect(page.locator('.prompt')).toContainText('正在撤离'), 0, 44, true)
  await expect(page.locator('h1')).toHaveText('撤离成功')
  await expect(page.locator('.briefing')).toContainText('电池 ×1')
})
