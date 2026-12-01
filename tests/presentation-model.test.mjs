import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  exportLaurelStyle, importLaurelStyle, LAUREL_STYLE_MAX_LENGTH,
  normalizePresentationValue, normalizeWallpaper, normalizeShadows,
} from '../lib/presentation-model.js'

test('0.6 is the only design; retired theme ids collapse onto it',()=>{
  assert.equal(normalizePresentationValue({}).theme,'center-v06')
  for(const theme of ['endfield','wuling','endfield-v02','wuling-v02','particle-v03','wuling-particle-v03','center-v06'])assert.equal(normalizePresentationValue({theme}).theme,'center-v06')
  const p=normalizePresentationValue({theme:'particle-v03',wallpaper:{enabled:true,global:{image:'a'.repeat(64)+'.webp',opacity:40}},favorites:['origin-stone','origin-stone']})
  assert.equal(p.theme,'center-v06');assert.equal(p.wallpaper.enabled,true);assert.equal(p.wallpaper.global.opacity,40);assert.deepEqual(p.favorites,['origin-stone'])
  assert.deepEqual(normalizePresentationValue(JSON.parse(JSON.stringify(p))),p)
})

test('retired preference fields are dropped and never come back',()=>{
  const p=normalizePresentationValue({colorMode:'dark',motion:false,followSystemMotion:true,sound:false,music:false,volume:.3,areaVolume:.9,rewardVolume:.95,musicVolume:.18,hover:true,view:'list'})
  for(const key of ['colorMode','motion','followSystemMotion','sound','music','volume','areaVolume','rewardVolume','musicVolume','hover','view'])assert.equal(key in p,false,key)
})

test('wallpaper and shadow values stay bounded',()=>{
  const w=normalizeWallpaper({enabled:true,mode:'separate',sidebar:{image:'not-an-image',opacity:900,blur:-4,fit:'weird'},global:{image:'b'.repeat(64)+'.webp'}})
  assert.equal(w.mode,'separate');assert.equal(w.sidebar.image,'');assert.equal(w.sidebar.opacity,100);assert.equal(w.sidebar.blur,0);assert.equal(w.sidebar.fit,'cover');assert.equal(w.global.image,'b'.repeat(64)+'.webp')
  const s=normalizeShadows({sidebar:{strength:999,distance:-2},header:{strength:12}})
  assert.equal(s.sidebar.strength,60);assert.equal(s.sidebar.distance,0);assert.equal(s.header.strength,12)
})

test('sidebar stencil style survives persistence and legacy preferences keep the character design', () => {
  const legacy = { opacity: 73, blur: 5, size: 100 }
  assert.deepEqual(normalizePresentationValue({ sidebarStencil: legacy }).sidebarStencil, { style: 'character', ...legacy })
  const selected = normalizePresentationValue({ sidebarStencil: { style: 'orbit', ...legacy } })
  assert.deepEqual(normalizePresentationValue(JSON.parse(JSON.stringify(selected))).sidebarStencil, { style: 'orbit', ...legacy })
  assert.equal(normalizePresentationValue({ sidebarStencil: { style: '/someone/else.webp' } }).sidebarStencil.style, 'character')
})

test('shared style files and codes transfer both modes and preserve the recipient’s local images', () => {
  const senderImage = 'a'.repeat(64) + '.webp'
  const localImage = 'b'.repeat(64) + '.webp'
  const sender = {
    themeColors: { light: { sidebar: '#bbcdef' }, dark: { sidebar: '#121829' } },
    composerAppearance: { dark: { blur: 9, glow: 31 } },
    shadows: { composer: { distance: 17, strength: 42 } },
    sidebarStencil: { style: 'orbit', size: 99 },
    centerLayout: { locked: true, edgeRight: 80 },
    sidebarRadius: 6,
    depth: 33,
    wallpaper: { enabled: true, mode: 'separate', sidebar: { image: senderImage, blur: 8, opacity: 54 } },
    favorites: ['private-module'],
    recent: ['private-session'],
  }
  const json = exportLaurelStyle(sender)
  const code = exportLaurelStyle(sender, true)
  assert.match(code, /^LAUREL1\.[A-Za-z0-9_-]+$/)
  assert.ok(!json.includes(senderImage) && !json.includes('private-'))
  const malicious = JSON.parse(json)
  malicious.appearance.wallpaper.sidebar.image = senderImage
  malicious.appearance.favorites = ['private-module']
  malicious.appearance.centerLayout.locked = false
  const localWallpaper = { sidebar: { image: localImage } }
  const result = importLaurelStyle(JSON.stringify(malicious), localWallpaper)
  assert.deepEqual(result.centerLayout, { edgeRight: 80, edgeBottom: 60 })
  assert.deepEqual(importLaurelStyle(` ${code}\n`, localWallpaper), result)
  assert.equal(exportLaurelStyle(result), json)
  assert.deepEqual(result.wallpaper.sidebar, { image: localImage, fit: 'cover', blur: 8, opacity: 54 })
  assert.ok(!Object.hasOwn(result, 'favorites') && !Object.hasOwn(result, 'recent'))
})

test('style import rejects unrelated, oversized, corrupt and unsupported inputs', () => {
  assert.throws(() => importLaurelStyle('{}'), /不是 Laurel/)
  assert.throws(() => importLaurelStyle('x'.repeat(LAUREL_STYLE_MAX_LENGTH + 1)), /太大/)
  assert.throws(() => importLaurelStyle('LAUREL1.!'), /格式有误/)
  assert.throws(() => importLaurelStyle('LAUREL2.e30'), /版本暂不支持/)
  assert.throws(() => importLaurelStyle('{"format":"laurel-style","version":1,"appearance":{}}'), /缺少必要设置/)
})
