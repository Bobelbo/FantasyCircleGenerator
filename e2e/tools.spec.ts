import { expect, test, type Page } from '@playwright/test'

async function workspace(page: Page) {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const field = (name: string) => page.getByRole('spinbutton', { name, exact: true })
  await button('New circle').click()
  await page.getByRole('dialog').getByLabel('Circle name').fill('Ornaments')
  await button('Create circle').click()
  const canvas = page.locator('svg[aria-label="Canvas"]')
  const bounds = await canvas.boundingBox()
  if (!bounds) throw new Error('Canvas missing')
  async function draw(tool: string) {
    await button(tool).click()
    await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2)
    await page.mouse.down()
    await page.mouse.move(bounds!.x + bounds!.width / 2 + 120, bounds!.y + bounds!.height / 2)
    await page.mouse.up()
    await expect(page.locator('.tree').getByText(tool + ' 1', { exact: true })).toBeVisible()
  }
  return { button, canvas, draw, field }
}

test('radial and botanical tools expose their own geometry at laptop width', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  const { draw, field, button } = await workspace(page)
  await expect(button('Ring')).toHaveCount(0)
  await expect(button('Node')).toHaveCount(0)
  for (const [tool, label, value] of [
    ['Arc', 'Span (°)', '95'], ['Star', 'Step', '2'],
    ['Spiral', 'Turns', '4.5'], ['Dot', 'Radius', '8'],
    ['Petal', 'Left width', '36'], ['Leaf', 'Right width', '24'], ['Polygon', 'Bend', '-15'],
  ]) {
    await draw(tool)
    await field(label).fill(value)
    await field(label).blur()
    await expect(field(label)).toHaveValue(value)
  }
  await page.getByText('Visible edges').click()
  await button('Edge 2').click()
  await expect(button('Edge 2')).toHaveAttribute('aria-pressed', 'false')
  await button('Undo').click()
  await expect(button('Edge 2')).toHaveAttribute('aria-pressed', 'true')
})

test('edit cubic knots and extensions and apply a shared style', async ({ page }) => {
  const { draw, field, button } = await workspace(page)
  await draw('Path')
  await button('Add point').click()
  await field('In length').fill('19')
  await field('Extend start (px)').fill('5')
  await field('Extend end (px)').fill('20')
  await button('Remove').click()
  await expect(button('Remove')).toHaveCount(0)
  await button('Undo').click()
  await expect(field('In length')).toHaveValue('19')
  await field('Width').fill('5')
  page.once('dialog', d => d.accept('Copper'))
  await button('New style').click()
  await draw('Circle')
  await page.getByRole('combobox', { name: 'Style', exact: true }).selectOption('Copper')
  await expect(field('Width')).toHaveValue('5')
  await field('Width').fill('3')
  await button('Reset width').click()
  await expect(field('Width')).toHaveValue('5')
})

test('change a single glyph and keep it through a shuffle and new text', async ({ page }) => {
  const { draw, field, button } = await workspace(page)
  await draw('Band')
  await page.getByLabel('Message').fill('ABC')
  await field('Arc (°)').fill('90')
  await field('Size').fill('100')
  await button('Fit to arc').click()
  await expect(field('Size')).not.toHaveValue('100')
  await button('Glyph 2').click()
  await page.getByLabel('Replace 2').fill('✦')
  await button('Shuffle').click()
  await page.getByLabel('Message').fill('ABCD')
  await expect(button('Glyph 2')).toHaveText('✦')
  await draw('Symbol')
  await expect(page.getByRole('heading', { name: 'Geometry' })).toHaveCount(0)
  const guide = page.getByRole('checkbox', { name: 'Guide', exact: true })
  await guide.check()
  await expect(guide).toBeChecked()
  await guide.uncheck()
  await page.getByRole('combobox', { name: 'Collection', exact: true }).selectOption('Egyptian')
  await button('☥').click()
  await expect(page.getByLabel('Replace 1')).toHaveValue('☥')
})

test('show a lower layer through an occluder and edit a crossing pair', async ({ page }) => {
  const { draw, field, canvas, button } = await workspace(page)
  await draw('Line')
  await draw('Circle')
  await field('Radius').fill('55')
  await page.getByLabel('Hide lines beneath').check()
  await expect(canvas.locator('mask')).toHaveCount(1)
  await page.getByText('Show through', { exact: true }).click()
  await page.getByRole('checkbox', { name: 'Line 1' }).check()
  await expect(canvas.locator('mask')).toHaveCount(0)
  await page.locator('.tree').getByText('Line 1', { exact: true }).click({ modifiers: ['Control'] })
  const rule = page.getByRole('combobox', { name: 'Rule' })
  await rule.selectOption('alternate')
  await field('Gap').fill('9')
  await expect(canvas.locator('mask')).toHaveCount(1)
  await button('Undo').click()
  await expect(field('Gap')).toHaveValue('4')
})

test('symbol exposes middle and bottom snaps at the displayed size', async ({ page }) => {
  const { draw, field, canvas } = await workspace(page)
  await draw('Symbol')
  await expect(page.getByRole('heading', { name: 'Geometry' })).toHaveCount(0)
  const guide = page.getByRole('checkbox', { name: 'Guide', exact: true })
  await guide.check()
  await expect(guide).toBeChecked()
  await guide.uncheck()
  await field('Size').fill('60')
  await field('Size').blur()
  await expect(canvas.locator('[data-anchor-index="0"]')).toHaveAttribute('cy', '0')
  await page.getByLabel('Replace 1').fill('ᛒ')
  await page.keyboard.press('Tab')
  const toggle = page.getByRole('button', { name: 'Toggle Transform', exact: true })
  await field('Scale (%)').fill('150')
  await toggle.click()
  await expect(field('Scale (%)')).toBeHidden()
  await toggle.click()
  await expect(field('Scale (%)')).toHaveValue('150')
  const glyph = canvas.locator('[data-node-id] text').first()
  await expect(glyph).toHaveText('ᛒ')
  const bounds = await glyph.evaluate(el => {
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.font = '60px serif'
    const m = ctx.measureText(el.textContent!)
    const y = Number(el.getAttribute('y'))
    return [y - m.actualBoundingBoxAscent, y + m.actualBoundingBoxDescent]
  })
  for (const [i, y] of bounds.entries()) {
    const marker = canvas.locator('[data-anchor-index="' + (i + 1) + '"]')
    expect(Math.abs(Number(await marker.getAttribute('cy')) / 1.5 - y)).toBeLessThan(2)
  }
})
