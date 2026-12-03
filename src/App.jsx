import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { createPortrait } from './portrait.js'

gsap.registerPlugin(ScrollTrigger)

const source = import.meta.env.BASE_URL + 'rohith-original.jpeg'
const chapters = [
  { id: 'signal', title: 'The Signal' },
  { id: 'decode', title: 'The Decode' },
  { id: 'reveal', title: 'The Reveal' },
]
const clamp = (value) => Math.max(0, Math.min(1, value))
const mix = (a, b, amount) => a + (b - a) * amount
const pad = (value) => String(value).padStart(2, '0')

function Mark() {
  return <span className="mark" aria-hidden="true"><i /><i /><i /></span>
}

function Arrow({ up = false }) {
  return <span className={up ? 'arrow arrow--up' : 'arrow'} aria-hidden="true" />
}

export default function App() {
  const storyRef = useRef(null)
  const stageRef = useRef(null)
  const frameRef = useRef(null)
  const canvasRef = useRef(null)
  const fallbackRef = useRef(null)
  const loaderRef = useRef(null)
  const cursorRef = useRef(null)
  const scrollRef = useRef(null)
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(0)
  const [chapter, setChapter] = useState(0)
  const [imageError, setImageError] = useState(false)

  useLayoutEffect(() => {
    const story = storyRef.current
    const stage = stageRef.current
    const cursor = cursorRef.current
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const controller = new AbortController()
    const scroll = { value: 0 }
    const opening = { value: 0 }
    const motion = { x: -2, y: -2, influence: 0, boot: 0, decode: 0, glitch: 0 }
    const pointer = { x: -2, y: -2, target: 0 }
    const image = new Image()
    let painter = null
    let lenis = null
    let headingTimeline
    let openingTween
    let loadingTween
    let currentChapter = -1
    let ready = false
    let renderWasVisible = true
    let timeOrigin = 0
    let previousTime = 0
    let activeHash = window.location.hash
    let lastStyle = ''

    function chapterFor(value) {
      if (value >= 0.73) return 2
      return value >= 0.27 ? 1 : 0
    }

    function syncScroll(value) {
      const active = chapterFor(value)
      if (active !== currentChapter) {
        currentChapter = active
        setChapter(active)
      }
      stage.style.setProperty('--progress', value.toFixed(4))
    }

    function seek(id, { immediate = reducedMotion.matches, updateHash = true } = {}) {
      const target = document.getElementById(id)
      if (!target) return
      if (updateHash && window.location.hash !== '#' + id) {
        window.history.pushState(null, '', '#' + id)
      }
      if (lenis) {
        lenis.scrollTo(target, { immediate, duration: 1.18, force: true })
      } else {
        target.scrollIntoView({ behavior: 'instant' })
      }
    }

    scrollRef.current = seek
    const onHash = () => seek(window.location.hash.slice(1) || 'signal', { updateHash: false })

    function configureMotion() {
      lenis?.destroy()
      lenis = null
      pointer.target = 0
      cursor.classList.remove('is-visible')
      if (reducedMotion.matches && ready) headingTimeline.progress(1).pause()
      if (!reducedMotion.matches) {
        lenis = new Lenis({ autoRaf: false, lerp: 0.10, smoothWheel: true })
        lenis.on('scroll', ScrollTrigger.update)
      }
    }

    const onPointer = (event) => {
      if (event.pointerType === 'touch' || reducedMotion.matches || !ready) return
      const box = stage.getBoundingClientRect()
      pointer.x = (event.clientX - box.x) / box.width
      pointer.y = (event.clientY - box.y) / box.height
      pointer.target = 1
      cursor.style.setProperty('--x', event.clientX + 'px')
      cursor.style.setProperty('--y', event.clientY + 'px')
      cursor.classList.toggle('is-link', Boolean(event.target.closest('a')))
      cursor.classList.add('is-visible')
    }

    const onPointerExit = () => {
      pointer.target = 0
      cursor.classList.remove('is-visible')
    }

    const storyTween = gsap.to(scroll, {
      value: 1,
      ease: 'none',
      onUpdate: () => syncScroll(scroll.value),
      scrollTrigger: {
        trigger: story,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        invalidateOnRefresh: true,
      },
    })

    headingTimeline = gsap.timeline({ paused: true, defaults: { ease: 'power2.out' } })
      .fromTo('.hero__eyebrow', { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.48 }, 0.08)
      .fromTo('.hero__word', { yPercent: 104 }, { yPercent: 0, duration: 0.85, ease: 'power4.out' }, 0.13)
      .fromTo('.hero__copyline', { y: 15, opacity: 0 }, { y: 0, opacity: 1, duration: 0.65, stagger: 0.08 }, 0.43)

    function render(time) {
      lenis?.raf(time * 1000)
      if (!ready || document.hidden) return
      const progress = scroll.value
      const motionless = reducedMotion.matches
      const localTime = motionless ? 0 : time - timeOrigin
      const delta = Math.min(time - previousTime, 0.05)
      const response = motionless ? 1 : 1 - Math.exp(-delta * 11)
      previousTime = time
      motion.x = mix(motion.x, pointer.x, response)
      motion.y = mix(motion.y, pointer.y, response)
      motion.influence = mix(motion.influence, pointer.target, response)
      motion.boot = motionless ? 1 : opening.value
      motion.decode = motionless ? (progress < 0.38 ? 0 : 1) : clamp((progress - 0.23) / 0.48)
      const beat = Math.sin(localTime * 1.56 + 1.2)
      motion.glitch = motionless ? 0 : Math.pow(Math.max(0, beat), 46) * 0.52
        + motion.influence * 0.20 + Math.sin(motion.decode * Math.PI) * 0.20
      const resolve = clamp((progress - 0.59) / 0.20)
      const photoIn = motionless ? Number(progress >= 0.73) : resolve
      const visualVisible = photoIn < 0.999
      const values = [motion.glitch, motion.decode, photoIn, motionless ? 1 : clamp(opening.value * 1.6)]
        .map((value) => value.toFixed(3))
      const nextStyle = values.join(',')
      if (lastStyle !== nextStyle) {
        const properties = ['--glitch', '--decode', '--resolve', '--artwork']
        properties.forEach((property, index) => stage.style.setProperty(property, values[index]))
        lastStyle = nextStyle
      }
      if (visualVisible && (!motionless || renderWasVisible !== visualVisible || stage.dataset.renderedDecode !== String(motion.decode))) {
        painter?.render(localTime, motion)
        stage.dataset.renderedDecode = String(motion.decode)
      }
      renderWasVisible = visualVisible
    }

    async function initialize() {
      configureMotion()
      syncScroll(0)
      const counter = { value: 0 }
      loadingTween = gsap.to(counter, {
        value: 83,
        duration: 0.78,
        ease: 'power2.out',
        onUpdate: () => setLoading(Math.round(counter.value)),
      })
      image.src = source
      try {
        await image.decode()
        if (controller.signal.aborted) return
        painter = await createPortrait({
          canvas: canvasRef.current,
          fallback: fallbackRef.current,
          frame: frameRef.current,
          stage,
          image,
          signal: controller.signal,
        })
      } catch {
        if (controller.signal.aborted) return
        stage.dataset.engine = 'static'
        setImageError(!image.naturalWidth)
      }
      if (controller.signal.aborted) {
        painter?.destroy()
        return
      }
      loadingTween?.kill()
      loadingTween = gsap.to(counter, {
        value: 100,
        duration: reducedMotion.matches ? 0 : 0.44,
        ease: 'power1.out',
        onUpdate: () => setLoading(Math.round(counter.value)),
        onComplete() {
          setLoading(100)
          const loader = loaderRef.current
          if (!loader) return
          const reduced = reducedMotion.matches
          timeOrigin = gsap.ticker.time
          previousTime = timeOrigin
          ready = true
          openingTween = gsap.to(opening, { value: 1, duration: reduced ? 0 : 1.55, ease: 'power2.out' })
          loader.classList.add('loader--exit')
          gsap.delayedCall(reduced ? 0 : 0.36, () => {
            if (!controller.signal.aborted) setLoaded(true)
          })
          if (reduced) headingTimeline.progress(1)
          else headingTimeline.play()
          ScrollTrigger.refresh()
          if (activeHash) seek(activeHash.slice(1), { immediate: true, updateHash: false })
          activeHash = ''
        },
      })
    }

    gsap.ticker.add(render)
    reducedMotion.addEventListener('change', configureMotion)
    window.addEventListener('hashchange', onHash)
    window.addEventListener('pointermove', onPointer, { passive: true })
    document.documentElement.addEventListener('pointerleave', onPointerExit)
    window.addEventListener('blur', onPointerExit)
    initialize()

    return () => {
      controller.abort()
      gsap.ticker.remove(render)
      storyTween.scrollTrigger.kill()
      storyTween.kill()
      headingTimeline.kill()
      openingTween?.kill()
      loadingTween?.kill()
      lenis?.destroy()
      painter?.destroy()
      reducedMotion.removeEventListener('change', configureMotion)
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('pointermove', onPointer)
      document.documentElement.removeEventListener('pointerleave', onPointerExit)
      window.removeEventListener('blur', onPointerExit)
    }
  }, [])

  function move(event, id) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return
    if (!scrollRef.current) return
    event.preventDefault()
    scrollRef.current(id)
  }

  const next = chapters[Math.min(chapter + 1, 2)]

  return (
    <>
      <main className="story" ref={storyRef} aria-label="ROHITH character introduction">
        <div className="story__anchor story__anchor--signal" id="signal" />
        <div className="story__anchor story__anchor--decode" id="decode" />
        <div className="story__anchor story__anchor--reveal" id="reveal" />

        <section className="stage" ref={stageRef} data-chapter={chapters[chapter].id} aria-label="Interactive portrait">
          <div className="stage__art" aria-hidden="true">
            <div className="art__frame" ref={frameRef}>
              {!imageError && <img className="art__underlay" src={source} alt="" />}
            </div>
            <canvas className="art__canvas art__canvas--webgl" ref={canvasRef} />
            <canvas className="art__canvas art__canvas--fallback" ref={fallbackRef} />
            <div className="stage__grain" />
            <div className="stage__shade" />
          </div>

          <header className="header">
            <a className="brand" href="#signal" onClick={(event) => move(event, 'signal')} aria-label="ROHITH, back to the signal">
              <Mark /> <span>ROHITH</span>
            </a>
            <span className="header__caption">CINEMATIC PORTRAIT</span>
            <a className="header__link" href="#reveal" onClick={(event) => move(event, 'reveal')}>VIEW REVEAL <span aria-hidden="true">↗</span></a>
          </header>

          <div className="stage__viewport">
            <div className="scope" aria-hidden="true">
              <i /><i /><i /><i />
              <span className="scope__cross">+</span>
              <span className="scope__legend"><span /> {chapter === 0 ? 'ASCII / LIVE' : chapter === 1 ? 'SIGNAL / DECODING' : 'ORIGINAL / PHOTO'}</span>
            </div>
            <div className="hero">
              <p className="hero__eyebrow"><span /> CHARACTER INTRODUCTION</p>
              <h1 className="hero__title"><span className="hero__word" data-text="ROHITH">ROHITH</span></h1>
              <p className="hero__tagline hero__copyline">FEAR IS NOT IN HIS <em>CODE.</em></p>
              <p className="hero__subtitle hero__copyline">ONE MAN. NO LIMITS.</p>
            </div>
            <div className="transition-copy" aria-hidden="true">
              <span className="transition-copy__line" />
              <span>THE DECODE</span>
              <strong>FEAR IS NOT<br /> IN HIS CODE<span>.</span></strong>
            </div>
            <div className="final">
              {!imageError && <img className="final__photo" src={source} alt="Rohith in the uploaded action photograph" />}
              <div className="final__copy" aria-hidden="true">
                <p><span /> THE REVEAL</p>
                <strong>ONE MAN.<br /> NO LIMITS<span>.</span></strong>
              </div>
            </div>

            <span className="stage__hint"><span aria-hidden="true">⊹</span> MOVE TO DISTORT</span>
          </div>

          <footer className="stage__footer">
            <nav className="chapters" aria-label="Chapters">
              {chapters.map(({ id, title }, index) => (
                <a
                  key={id}
                  href={'#' + id}
                  onClick={(event) => move(event, id)}
                  aria-current={chapter === index ? 'step' : undefined}
                >
                  <span className="chapters__index">{pad(index + 1)}</span>
                  <span>{title}</span>
                </a>
              ))}
            </nav>
            <div className="stage__progress" aria-hidden="true"><i /></div>
            {chapter < 2
              ? <a className="scroll-cue" href={'#' + next.id} onClick={(event) => move(event, next.id)}>SCROLL TO {chapter === 0 ? 'DECODE' : 'REVEAL'} <Arrow /></a>
              : <a className="scroll-cue" href="#signal" onClick={(event) => move(event, 'signal')}>REPLAY <Arrow up /></a>}
          </footer>
        </section>
      </main>

      {!loaded && (
        <div className="loader" ref={loaderRef} role="status" aria-label="Loading ROHITH">
          <div className="loader__panel">
            <div className="loader__head"><Mark /> <span>INITIALIZING PORTRAIT</span></div>
            <p className="loader__number">{pad(loading)}<span>%</span></p>
            <div className="loader__track"><span style={{ width: loading + '%' }} /></div>
          </div>
        </div>
      )}
      <div className="cursor" ref={cursorRef} aria-hidden="true"><span /><i /></div>
    </>
  )
}
