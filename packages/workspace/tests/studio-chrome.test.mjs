import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'

// Isolate the actual component: no saved projects, account, native shell or simulation.
test('Studio menu bar, workspaces and shortcut mapping', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false, appType: 'custom',
    server: {middlewareMode: true, hmr: false, ws: false, watch: null},
    optimizeDeps: {noDiscovery: true, include: []}
  })
  try {
    const {StudioChrome, studioShortcut} = await server.ssrLoadModule('/src/studio-chrome.tsx')
    for (const language of ['ru', 'kk']) {
      await t.test('One keyboard entry per row, translated and escaped: ' + language, () => {
        for (const workspace of ['studio', 'space', 'engineering', 'intelligence']) {
          const result = renderToStaticMarkup(createElement(StudioChrome, {
            title: '<Көл> № 1', status: 'A & B', workspace, language,
            recentProjects: [{slot: 'private-slot', title: 'private-title', open: assert.fail}],
            onWorkspace: assert.fail, actions: {open: assert.fail, preferences: assert.fail},
          }))
          assert.ok(result.includes('&lt;Көл&gt; № 1') && result.includes('A &amp; B'))
          assert.ok(result.includes('id="studio-guide-target"'))
          assert.doesNotMatch(result, /private-(slot|title)/, 'recents stay out of the DOM until requested')
          assert.ok(result.includes(language === 'ru' ? '>Правка<' : '>Өңдеу<'))
          assert.ok(result.includes(language === 'ru' ? '>Космос<' : '>Ғарыш<'))
          const buttons = result.match(/<button [^>]+>/g) ?? []
          const menus = buttons.filter(b => b.includes('data-studio-menu='))
          const tabs = buttons.filter(b => b.includes('data-studio-workspace='))
          assert.deepEqual(menus.map(b => b.match(/data-studio-menu="([^"]+)"/)[1]),
            ['file','edit','view','project','simulation','window','help'])
          assert.ok(menus.every(b => b.includes('aria-expanded="false"') && b.includes('aria-haspopup="menu"')))
          assert.equal(tabs.length, 3)
          for (const row of [menus, tabs]) assert.equal(row.filter(b => /tabindex="0"/i.test(b)).length, 1)
          const selected = tabs.filter(b => b.includes('aria-selected="true"'))
          assert.equal(selected.length, workspace === 'studio' ? 0 : 1)
          if (selected.length) assert.ok(selected[0].includes('data-studio-workspace="' + workspace + '"'))
          assert.ok(!result.includes('data-studio-command='), 'closed menus must not leave live controls')
        }
      })
    }
    await t.test('Physical key positions, Cyrillic layout, OS modifiers and native text shortcuts', () => {
      const ctrl = (code, shiftKey = false) => studioShortcut({ctrlKey: true, code, shiftKey})
      assert.equal(studioShortcut({ctrlKey: true, code: 'KeyS', key: 'ы'}), 'save')
      assert.equal(studioShortcut({metaKey: true, code: 'KeyS', shiftKey: true}), 'saveAs')
      assert.equal(ctrl('KeyZ'), 'undo')
      assert.equal(ctrl('KeyZ', true), 'redo')
      assert.equal(ctrl('KeyY'), 'redo')
      assert.equal(ctrl('Space'), 'maximize')
      assert.equal(ctrl('Comma'), 'preferences')
      assert.equal(ctrl('KeyN'), 'new')
      assert.equal(ctrl('KeyO'), 'open')
      assert.equal(ctrl('Digit0'), 'camera')
      assert.equal(ctrl('KeyC'), 'copy')
      assert.equal(ctrl('KeyV'), 'paste')
      assert.equal(ctrl('KeyD'), 'duplicate')
      assert.equal(studioShortcut({key: 'Delete'}), 'delete')
      assert.equal(studioShortcut({key: 'F1'}), 'docs')
      assert.equal(studioShortcut({key: '+'}), 'zoomIn')
      assert.equal(studioShortcut({key: '-'}), 'zoomOut')
      for (const input of [
        {ctrlKey: true, code: 'Equal', key: '+'}, {code: 'KeyS', key: 'ы'},
        {ctrlKey: true, code: 'KeyS', altKey: true}, {key: 'Delete', shiftKey: true},
        {ctrlKey: true, code: 'KeyS', defaultPrevented: true}, {key: 'Delete', isComposing: true},
      ]) assert.equal(studioShortcut(input), undefined)
    })
  } finally {
    await server.close()
  }
})
