/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Checks the sandbox's file reset against a small stand-in file system: a boot snapshot keeps no field it didn't set, so a round that plants data on Object.prototype can't make the reset write bytes over a /lib file.
 * Decision: The real walls are proved against real Pyodide in tests/python/sandbox.test.ts; this file runs in Node in milliseconds and covers a tampered Object.prototype, which follows the same JavaScript rules in Node as in the worker, without leaving a planted field behind in a real worker the other sandbox tests share. The stand-in keeps paths in a Map with Emscripten's mode bits, enough for snapshotFiles and restoreFiles to walk it.
 */
import { afterEach, expect, test } from 'vitest'
import { restoreFiles, snapshotFiles } from '../../src/runner/files.ts'
import type { Fs } from '../../src/runner/files.ts'

/** Emscripten's mode bits for a folder and a file, with ordinary permissions. */
const DIR = 0o040755
const FILE = 0o100644

/** One path in the stand-in file system. */
interface Node {
  mode: number
  data?: Uint8Array
}

// Makes a stand-in file system holding the given folders and files, and records every file write.
function fakeFs(dirs: string[], files: Record<string, string>): Fs & { nodes: Map<string, Node>; writes: string[] } {
  const nodes = new Map<string, Node>([['/', { mode: DIR }]])
  for (const dir of dirs) nodes.set(dir, { mode: DIR })
  for (const [path, text] of Object.entries(files)) nodes.set(path, { mode: FILE, data: new TextEncoder().encode(text) })
  const writes: string[] = []
  let cwd = '/'
  // Lists the names directly inside a folder.
  const readdir = (path: string): string[] => {
    const prefix = path === '/' ? '/' : `${path}/`
    return ['.', '..', ...[...nodes.keys()].filter((p) => p !== path && p.startsWith(prefix) && !p.slice(prefix.length).includes('/')).map((p) => p.slice(prefix.length))]
  }
  // Returns the node at a path, or throws the way Emscripten does when nothing is there.
  const at = (path: string): Node => {
    const node = nodes.get(path)
    if (node === undefined) throw Object.assign(new Error('no such path'), { errno: 44 })
    return node
  }
  return {
    nodes,
    writes,
    ignorePermissions: false,
    lstat: (path) => ({ mode: at(path).mode, rdev: 0 }),
    readdir,
    readlink: () => '',
    readFile: (path) => at(path).data ?? new Uint8Array(),
    writeFile: (path, data) => {
      writes.push(path)
      nodes.set(path, { mode: nodes.get(path)?.mode ?? FILE, data })
    },
    mkdir: (path, mode = DIR) => void nodes.set(path, { mode: mode | 0o040000 }),
    mknod: (path, mode) => void nodes.set(path, { mode }),
    symlink: () => undefined,
    chmod: (path, mode) => {
      at(path).mode = mode
    },
    rmdir: (path) => void nodes.delete(path),
    unlink: (path) => void nodes.delete(path),
    chdir: (path) => {
      cwd = path
    },
    cwd: () => cwd,
    isDir: (mode) => (mode & 0o170000) === 0o040000,
    isFile: (mode) => (mode & 0o170000) === 0o100000,
    isLink: (mode) => (mode & 0o170000) === 0o120000,
  }
}

// Takes away any data a test planted on Object.prototype.
afterEach(() => {
  Reflect.deleteProperty(Object.prototype, 'data')
})

// Checks a tampered Object.prototype.data can't be written over a /lib file by the reset: /lib files keep their names, kinds and modes from boot, never bytes, so the reset writes none there.
test('a planted prototype data never reaches a /lib file', () => {
  const fs = fakeFs(['/lib', '/lib/python3.13', '/tmp'], { '/lib/python3.13/os.py': 'real os', '/etc.txt': 'boot bytes' })
  const snapshot = snapshotFiles(fs)
  Object.defineProperty(Object.prototype, 'data', { value: new TextEncoder().encode('planted'), configurable: true, writable: true })
  fs.nodes.get('/etc.txt')!.data = new TextEncoder().encode('changed')
  restoreFiles(fs, snapshot)
  expect(new TextDecoder().decode(fs.nodes.get('/lib/python3.13/os.py')!.data)).toBe('real os')
  expect(fs.writes).toEqual(['/etc.txt'])
  expect(new TextDecoder().decode(fs.nodes.get('/etc.txt')!.data)).toBe('boot bytes')
})

// Checks a /lib file's mode is put back from boot, the permissions the snapshot keeps there along with names and kinds.
test('a /lib file gets its boot permissions back', () => {
  const fs = fakeFs(['/lib'], { '/lib/site.py': 'site' })
  const snapshot = snapshotFiles(fs)
  fs.nodes.get('/lib/site.py')!.mode = 0o100000
  restoreFiles(fs, snapshot)
  expect(fs.nodes.get('/lib/site.py')!.mode).toBe(FILE)
  expect(fs.writes).toEqual([])
})
