import { expect, test, devices } from '@playwright/test'

async function waitForPortrait(page) {
  const stage = page.locator('.stage')
  await expect(page.getByRole('status', { name: 'Loading ROHITH' })).toBeHidden()
  await expect(page.getByRole('heading', { name: 'ROHITH' })).toBeVisible()
  await expect.poll(() => stage.evaluate((el) => el.style.getPropertyValue('--artwork'))).toBe('1.000')
  return stage
}

function progress(stage, name) {
  return stage.evaluate((el, property) => Number(el.style.getPropertyValue(property)), name)
}

test('boot counter, live ASCII, pointer response, scroll decode, photo and replay', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  // Keep the image pending long enough to observe the counter before the reveal.
  let releasePhoto
  const photoPending = new Promise((resolve) => { releasePhoto = resolve })
  await page.route('**/rohith-original.jpeg', async (route) => {
    await photoPending
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const loader = page.getByRole('status', { name: 'Loading ROHITH' })
  try {
    await expect(loader).toBeVisible()
    await expect(loader.locator('.loader__number')).toHaveText(/^\d{2}%$/)
    await expect.poll(async () => Number((await loader.locator('.loader__number').textContent()).replace('%', ''))).toBeGreaterThan(25)
  } finally {
    releasePhoto()
  }

  const stage = await waitForPortrait(page)
  await expect(stage).toHaveAttribute('data-engine', 'webgl')
  expect(Number(await stage.getAttribute('data-characters'))).toBeGreaterThan(7000)

  // Sample the portrait area away from text to check that the canvas keeps drawing.
  const clip = { x: 755, y: 160, width: 270, height: 180 }
  const first = await page.screenshot({ clip })
  await expect.poll(async () => (await page.screenshot({ clip })).equals(first)).toBe(false)

  await page.mouse.move(885, 310)
  await expect(page.locator('.cursor')).toHaveClass(/is-visible/)
  await expect(page.locator('.cursor')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 885, 310)')
  await expect.poll(() => progress(stage, '--glitch')).toBeGreaterThan(0.16)

  await page.mouse.wheel(0, 920)
  await expect(stage).toHaveAttribute('data-chapter', 'decode')
  await expect.poll(() => progress(stage, '--decode')).toBeGreaterThan(0.30)
  await expect.poll(() => progress(stage, '--decode')).toBeLessThan(0.85)
  await expect(page.getByRole('link', { name: 'The Decode', exact: false }).first()).toBeVisible()

  await page.getByRole('link', { name: 'View reveal' }).click()
  await expect(page).toHaveURL(/#reveal$/)
  await expect(stage).toHaveAttribute('data-chapter', 'reveal')
  await expect.poll(() => progress(stage, '--resolve')).toBe(1)
  const photo = page.getByRole('img', { name: 'Rohith in the uploaded action photograph' })
  await expect(photo).toBeVisible()
  expect(await photo.evaluate((image) => [image.naturalWidth, image.naturalHeight])).toEqual([1145, 1374])
  await expect(photo).toHaveCSS('object-fit', 'contain')
  await expect(photo).toHaveCSS('filter', 'none')

  await page.getByRole('link', { name: 'Replay' }).click()
  await expect(stage).toHaveAttribute('data-chapter', 'signal')
  await expect.poll(() => progress(stage, '--decode')).toBe(0)
  expect(errors).toEqual([])
})

test.describe('touch layout', () => {
  const { defaultBrowserType, ...pixel } = devices['Pixel 7']
  test.use(pixel)

  test('chapter navigation works on mobile without sideways overflow', async ({ page }) => {
    await page.goto('/')
    const stage = await waitForPortrait(page)
    expect(Number(await stage.getAttribute('data-characters'))).toBeGreaterThan(3000)
    const width = page.viewportSize().width
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await expect(page.locator('.stage__hint')).toBeHidden()
    await page.getByRole('link', { name: 'The Decode', exact: false }).first().tap()
    await expect(stage).toHaveAttribute('data-chapter', 'decode')
    await page.getByRole('link', { name: 'View reveal' }).tap()
    await expect(stage).toHaveAttribute('data-chapter', 'reveal')
    await expect.poll(() => progress(stage, '--resolve')).toBe(1)
    const photo = await page.getByRole('img', { name: 'Rohith in the uploaded action photograph' }).boundingBox()
    expect(photo.x).toBeGreaterThan(0)
    expect(photo.x + photo.width).toBeLessThan(width)
  })
})

test('Canvas fallback keeps the portrait interactive when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      return type === 'webgl2' ? null : originalGetContext.call(this, type, options)
    }
  })
  await page.goto('/')
  const stage = await waitForPortrait(page)
  await expect(stage).toHaveAttribute('data-engine', 'canvas')
  expect(Number(await stage.getAttribute('data-characters'))).toBeGreaterThan(7000)
  expect(await page.locator('.art__canvas--fallback').evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    return ctx.getImageData(710, 95, 350, 400).data.some((channel) => channel > 150)
  })).toBe(true)
  await page.getByRole('link', { name: 'View reveal' }).click()
  await expect.poll(() => progress(stage, '--resolve')).toBe(1)
})

test('reduced motion supports direct chapter links and keyboard replay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#reveal')
  const stage = await waitForPortrait(page)
  await expect(stage).toHaveAttribute('data-chapter', 'reveal')
  await expect.poll(() => progress(stage, '--resolve')).toBe(1)

  const replay = page.getByRole('link', { name: 'Replay' })
  await replay.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#signal$/)
  await expect(stage).toHaveAttribute('data-chapter', 'signal')
  await page.mouse.move(950, 320)
  await expect(page.locator('.cursor')).toBeHidden()
  await expect.poll(() => progress(stage, '--glitch')).toBe(0)
})
