import assert from 'node:assert/strict'
import { test } from 'node:test'
import { injectRemoteConfig, parseArgs, previewPort, workspaceName } from './web-local.mjs'

test('reads the vault path and the skip-build flag', () => {
  assert.deepEqual(parseArgs([]), { vault: null, skipBuild: false })
  assert.deepEqual(parseArgs(['--', '--vault', '~/notes', '--skip-build']), { vault: '~/notes', skipBuild: true })
  assert.throws(() => parseArgs(['--vault']), /needs a path/)
  assert.throws(() => parseArgs(['--live']), /Unknown argument/)
})

test('names the workspace after the vault folder', () => {
  assert.equal(workspaceName(null), 'throwaway')
  assert.equal(workspaceName('/Users/sumi/projects/sumi-vault'), 'sumi-vault')
  assert.equal(workspaceName('/tmp/remote.git'), 'remote')
  assert.equal(workspaceName('/tmp/a b'), 'a-b')
})

test('puts the remote config before every other script in head', () => {
  const html = injectRemoteConfig('<html><head><script src="/app.js"></script></head></html>', 'tok"en')
  assert.match(html, /^<html><head><script>window\.METIS_REMOTE_URL=location\.origin;window\.METIS_REMOTE_TOKEN="tok\\"en";<\/script><script src/)
  assert.throws(() => injectRemoteConfig('<html></html>', 'token'), /no <head>/)
})

test('gives each vault its own stable preview port', () => {
  assert.equal(previewPort('throwaway'), 4173)
  assert.equal(previewPort('hugo-os'), previewPort('hugo-os'))
  assert.notEqual(previewPort('hugo-os'), 4173)
  for (const name of ['a', 'sumi-vault', 'hugo-os', 'x'.repeat(200)]) {
    assert.ok(previewPort(name) >= 4174 && previewPort(name) <= 4273)
  }
})
