import { expect, test } from '@playwright/test'
import { Mission } from '../src/game/mission'
import { createStash } from '../src/game/stash'

test('empty-handed storm run can loot, power both sides in either order, reconnect and extract', () => {
  for (const side of [1, -1]) {
    const m = new Mission('storm')
    m.tick(2, side * 11, -4, true)
    expect(m.online).toEqual([false, false])
    for (const direction of [side, -side]) {
      expect(m.needsCell).toBe(true)
      m.tick(1, direction * 8, 6, true)
      expect(m.takeAll()).toBe(true)
      m.closeContainer()
      expect(m.battery).toBe(1)
      m.tick(1, direction * 11, -4, true)
      m.tick(0.5, direction * 11, -4, false)
      expect(m.progress).toBe(0)
      m.tick(1.5, direction * 11, -4, true)
      m.tick(1.5, direction * 11, -4, true)
      expect(m.battery).toBe(0)
    }
    expect(m.online).toEqual([true, true])
    m.tick(0.5, 0, -12, false)
    m.encounter.shield = 20
    m.tick(1.5, 0, -34, true)
    expect(m.encounter.shield).toBe(100)
    m.tick(3, 0, 15, false)
    expect(m.complete).toBe(true)
    expect(m.packs).toBe(2)
  }
})

test('storage fallback, loadout limits and daytime scavenging', () => {
  const day = new Mission()
  day.tick(1, 8, 6, true)
  expect(day.takeAll()).toBe(true)
  day.closeContainer()
  expect(day.step).toBe(0)
  const stash = createStash(() => {
    throw Error('storage disabled')
  })
  stash.deposit(day)
  stash.deposit(day)
  expect(stash.read().temporary).toBe(true)
  expect(stash.take('survey', day)).toEqual({ battery: 0, packs: 0 })
  const cargo = stash.take('rescue', { battery: 4, packs: 3 })
  expect(cargo).toEqual({ battery: 1, packs: 1 })
  expect(new Mission('rescue', cargo).step).toBe(1)
  expect(stash.read().battery).toBe(1)
})

test('storm equipment, pause, both generators, relay and saved returns', async ({ page }) => {
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.url())
  })
  await page.goto('/#storm')
  await page.evaluate(() =>
    localStorage.setItem('northern07.stash.v1', JSON.stringify({ battery: 2, packs: 1 })),
  )
  await page.reload()
  const button = (name: string) => page.getByRole('button', { name })
  await expect(button('进入行动')).toBeEnabled()
  await expect(page.locator('h1')).toHaveText('风暴复电')
  await expect(page.locator('.missions [aria-pressed="true"]')).toHaveCount(1)
  const shot = async (name: string) => {
    if (process.env.CAPTURE) await page.screenshot({ path: 'docs/' + name + '.jpg', quality: 92 })
  }
  await page.evaluate(() => document.fonts.ready)
  await shot('storm')
  await button('物资仓库').click()
  await button('携带电池').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.stock')).toContainText('库存')
  await button('物资仓库').click()
  await expect(button('减少电池')).toBeDisabled()
  await button('携带电池').click()
  await button('携带电池').click()
  await button('携带暖包').click()
  await expect(button('携带电池')).toBeDisabled()
  await shot('stash')
  await button('确认携带').click()
  await button('进入行动').click()
  await expect(page.locator('aside')).toContainText('启动第一台')
  await expect(page.locator('.time')).not.toHaveText('00:00')
  await shot('whiteout')
  await page.keyboard.press('Escape')
  await button('继续行动').click()
  const move = async (key: string, axis: 'E' | 'N', low: number, high: number) => {
    await page.keyboard.down(key)
    try {
      await page.waitForFunction(
        ({ axis, low, high }) => {
          const values = document.querySelector('.location')?.textContent?.match(/-?\d+/g)
          const v = Number(values?.[axis === 'E' ? 1 : 0])
          return v >= low && v <= high
        },
        { axis, low, high },
        { timeout: 17000 },
      )
    } finally {
      await page.keyboard.up(key)
    }
  }
  const activate = async (next: string) => {
    await page.keyboard.down('e')
    await expect(page.locator('aside')).toContainText(next)
    await page.keyboard.up('e')
  }
  await move('d', 'E', 11, 12)
  await move('w', 'N', 4, 5)
  await activate('启动另一台')
  await page.keyboard.down('Tab')
  await expect(page.locator('.plan')).toContainText('已供电')
  await shot('grid')
  await page.keyboard.up('Tab')
  await move('a', 'E', -12, -10)
  await activate('进入 07')
  await move('d', 'E', -1, 1)
  await move('w', 'N', 34, 35)
  await activate('返回地表撤离')
  await expect(page.locator('.shield')).toContainText('100%')
  await move('s', 'N', -16, -14)
  await expect(page.locator('h1')).toHaveText('撤离成功')
  await expect(page.locator('.briefing')).toContainText('已入库')
  await page.reload()
  await expect(button('进入行动')).toBeEnabled()
  await button('物资仓库').click()
  await expect(button('携带电池')).toBeDisabled()
  await expect(button('携带暖包')).toBeEnabled()
  expect(errors).toEqual([])
})

test('storm starts without supplies and points to the nearest cache', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /风暴复电/ }).click()
  await page.getByRole('button', { name: '进入行动' }).click()
  await expect(page.locator('aside')).toContainText('搜寻备用电池')
  await page.keyboard.down('Tab')
  await expect(page.locator('.map-cargo')).toContainText('电池 ×0')
  await page.keyboard.up('Tab')
})
