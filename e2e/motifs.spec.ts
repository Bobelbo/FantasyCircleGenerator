import {test, expect} from '@playwright/test'
import {construct, motifs} from '../src/editor/motifFixtures'

test('open, render and edit all 13 motif constructions in an isolated editor',async ({page},testInfo) => {
  const docs = motifs.map(([name,count,parts]) => construct(name,count,parts))
  const errors:string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Magic Circle'})).toBeVisible()
  // Playwright owns this fresh browser context. Never write to the user's library.
  await page.evaluate(async drawings => {
    const opened = indexedDB.open('mcg')
    await new Promise<void>((resolve,reject) => {
      opened.onerror = () => reject(opened.error)
      opened.onsuccess = () => {
        const db = opened.result
        const tx = db.transaction('drafts','readwrite')
        for (const doc of drawings) tx.objectStore('drafts').add({doc,revision:1})
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onabort = () => reject(tx.error)
      }
    })
  }, docs)
  await page.reload()
  await page.getByRole('button',{name:'Library',exact:true}).click()
  const canvas = page.locator('svg[aria-label="Canvas"]')
  const images: string[] = []
  for (const doc of docs) {
    await page.locator('.tile').filter({hasText:doc.name}).first().click()
    await expect(canvas.locator('g[data-node-id]').first()).toBeVisible()
    await expect(canvas.locator('text').first()).toBeVisible()
    await page.locator('.tree').getByText('ring',{exact:true}).first().click()
    await page.getByRole('spinbutton',{name:'Radius',exact:true}).fill('112')
    await expect(page.getByRole('tab',{selected:true})).toContainText('Saved')
    await page.keyboard.press('Escape')
    await page.mouse.move(1,1)
    const shot = await canvas.screenshot()
    images.push(shot.toString('base64'))
    await page.getByRole('button',{name:'Library',exact:true}).click()
  }
  expect(errors).toEqual([])
  const contact = await page.context().newPage()
  await contact.setContent('<body style="background:#16141c;color:white;font:14px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);text-align:center">' +
    images.map((data,i) => '<div><img style="display:block;width:100%" src="data:image/png;base64,' + data + '"/>' + docs[i].name + '</div>').join(''))
  await contact.screenshot({path:testInfo.outputPath('motif-check.png'),fullPage:true})
})
