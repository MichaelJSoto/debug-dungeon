/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.2
 * Intent: The sandbox's file walls: a fresh scratch folder for every round, and a reset that puts Pyodide's in-memory file system back to how it was at boot.
 * Decision: Everything here goes through Emscripten's FS object from JavaScript, never through Python's os or shutil, so a round that rewrites Python modules can't change how the cleanup runs. Permission checks are switched off while it works, so a folder a round locked with chmod can still be emptied, and every walk uses lstat, so a link a round planted (even one standing in for /tmp or the home folder) is removed as a link and never followed into /lib. The reset keeps a snapshot of every path except under /proc taken at boot (folders, the device files in /dev, and outside /lib any file's bytes), deletes every path not in it, and puts back anything missing, its permissions and, outside /lib, its contents; /tmp and the home folder are empty at boot today, so in practice they are emptied. Under /lib only the names, kinds and permissions (modes) are kept, so a file a round adds there is deleted but a standard library file it rewrites keeps the new bytes (the known limit in docs/sandboxing.md); /proc is the process's own view. Version 1.1 (stage 5 fix round 1): /lib is swept too, against its boot listing. A round can replace JavaScript built-in methods in the worker through _pyodide_core.to_js, so the walk calls none a round could swap: index loops instead of for...of, filter, includes or Map, a prototype-free record for the snapshot, and the FS methods bound the first time fsOf sees an instance, which is at boot. Emscripten's own FS code still uses built-ins, so this narrows that route rather than closing it; docs/sandboxing.md says so. Version 1.2 (stage 5, Task 11): each snapshot entry is built with no prototype, as the record holding them already was, so a round that sets data on Object.prototype can't make the reset write those bytes over a /lib file (whose entry keeps no bytes); the words above say the /lib snapshot keeps permissions too, as it always did.
 */
import type { PyodideInterface } from 'pyodide'

/** The round's scratch folder: made fresh before every round, the working folder while the player's code runs, and removed after. */
export const SCRATCH = '/scratch'

/** The standard library folder: swept for paths a round added, but its files' bytes are never kept or put back. */
const LIB = '/lib'

/** The process's own view, which the reset never walks into. */
const PROC = '/proc'

/** What lstat gives back that the reset needs. */
interface Stat {
  mode: number
  rdev: number
}

/** The part of Emscripten's FS object the walls use; Pyodide's own typing of it depends on types this project doesn't install. */
export interface Fs {
  ignorePermissions: boolean
  lstat(path: string): Stat
  readdir(path: string): string[]
  readlink(path: string): string
  readFile(path: string, options: { encoding: 'binary' }): Uint8Array
  writeFile(path: string, data: Uint8Array): void
  mkdir(path: string, mode?: number): void
  mknod(path: string, mode: number, dev: number): void
  symlink(target: string, path: string): void
  chmod(path: string, mode: number): void
  rmdir(path: string): void
  unlink(path: string): void
  chdir(path: string): void
  cwd(): string
  isDir(mode: number): boolean
  isFile(mode: number): boolean
  isLink(mode: number): boolean
}

/** One path as it was at boot: its kind and mode, plus a link's target, a device's number and, outside /lib, a file's bytes. Built with no prototype, so a field it doesn't set reads as undefined whatever a round puts on Object.prototype. */
interface BootEntry {
  kind: 'dir' | 'file' | 'link' | 'node'
  mode: number
  rdev: number
  data?: Uint8Array
  target?: string
}

/** The file system at boot: every path except under /proc in walk order (a folder before what it holds), each path's entry in a record with no prototype, and the working folder. */
export interface FileSnapshot {
  paths: string[]
  entries: Record<string, BootEntry | undefined>
  cwd: string
}

/** FS objects fsOf has already seen, and the bound copy made for each, matched by position. */
const seenFs: unknown[] = []
const pinnedFs: Fs[] = []

// Makes a frozen copy of an FS object whose methods are bound now, so a later change to the FS object or to Function.prototype doesn't change what the walls call.
function pin(raw: Fs): Fs {
  return Object.freeze({
    get ignorePermissions(): boolean {
      return raw.ignorePermissions
    },
    set ignorePermissions(value: boolean) {
      raw.ignorePermissions = value
    },
    lstat: raw.lstat.bind(raw),
    readdir: raw.readdir.bind(raw),
    readlink: raw.readlink.bind(raw),
    readFile: raw.readFile.bind(raw),
    writeFile: raw.writeFile.bind(raw),
    mkdir: raw.mkdir.bind(raw),
    mknod: raw.mknod.bind(raw),
    symlink: raw.symlink.bind(raw),
    chmod: raw.chmod.bind(raw),
    rmdir: raw.rmdir.bind(raw),
    unlink: raw.unlink.bind(raw),
    chdir: raw.chdir.bind(raw),
    cwd: raw.cwd.bind(raw),
    isDir: raw.isDir.bind(raw),
    isFile: raw.isFile.bind(raw),
    isLink: raw.isLink.bind(raw),
  })
}

// Returns the Pyodide instance's Emscripten FS object with the methods the walls use, bound the first time this instance is seen (at boot, before any round).
export function fsOf(py: PyodideInterface): Fs {
  const raw = py.FS as unknown as Fs
  for (let i = 0; i < seenFs.length; i += 1) {
    if (seenFs[i] === raw) return pinnedFs[i]
  }
  const pinned = pin(raw)
  seenFs.push(raw)
  pinnedFs.push(pinned)
  return pinned
}

// Returns a path's lstat, or null when nothing is there; any other failure is thrown.
function look(fs: Fs, path: string): Stat | null {
  try {
    return fs.lstat(path)
  } catch (error) {
    if (error !== null && typeof error === 'object' && 'errno' in error) return null
    throw error
  }
}

// Names a path's kind from its mode: folder, file, link, or another node such as a device.
function kindOf(fs: Fs, mode: number): BootEntry['kind'] {
  if (fs.isDir(mode)) return 'dir'
  if (fs.isLink(mode)) return 'link'
  if (fs.isFile(mode)) return 'file'
  return 'node'
}

// Joins a folder and a name into a path.
function join(folder: string, name: string): string {
  return folder === '/' ? '/' + name : folder + '/' + name
}

// Says whether a name in a folder listing is . or .., which every walk skips.
function isDots(name: string): boolean {
  return name === '.' || name === '..'
}

// Says whether a path is /lib or under it.
function inLib(path: string): boolean {
  if (path === LIB) return true
  const prefix = LIB + '/'
  if (path.length <= prefix.length) return false
  for (let i = 0; i < prefix.length; i += 1) {
    if (path[i] !== prefix[i]) return false
  }
  return true
}

// Runs work with Emscripten's permission checks off, so locked folders can still be read and emptied, and turns them back on after.
function withoutPermissions<T>(fs: Fs, work: () => T): T {
  const before = fs.ignorePermissions
  fs.ignorePermissions = true
  try {
    return work()
  } finally {
    fs.ignorePermissions = before
  }
}

// Deletes a path and everything under it, unlinking links and files without following them; a path that isn't there is fine.
function removeTree(fs: Fs, path: string): void {
  const stat = look(fs, path)
  if (stat === null) return
  if (fs.isDir(stat.mode)) {
    const names = fs.readdir(path)
    for (let i = 0; i < names.length; i += 1) {
      if (!isDots(names[i])) removeTree(fs, join(path, names[i]))
    }
    fs.rmdir(path)
  } else {
    fs.unlink(path)
  }
}

// Makes a fresh, empty scratch folder, makes it the working folder, and returns the working folder to go back to afterwards.
export function enterScratch(fs: Fs): string {
  return withoutPermissions(fs, () => {
    const back = fs.cwd()
    removeTree(fs, SCRATCH)
    fs.mkdir(SCRATCH, 0o777)
    fs.chdir(SCRATCH)
    return back
  })
}

// Goes back to the working folder from before the round and deletes the scratch folder; tidying only, so it never throws, since the round reset makes the same guarantee before the next round.
export function leaveScratch(fs: Fs, back: string): void {
  try {
    withoutPermissions(fs, () => {
      fs.chdir(back)
      removeTree(fs, SCRATCH)
    })
  } catch {
    // The next round's reset deletes whatever is left and sets the working folder again.
  }
}

// Records every path except under /proc as it is now (the scratch folder left out), with the bytes of any file outside /lib, for restoreFiles to put back; it runs at boot, so it may use built-ins freely.
export function snapshotFiles(fs: Fs): FileSnapshot {
  const paths: string[] = []
  const entries = Object.create(null) as Record<string, BootEntry | undefined>
  // Records one path, then the paths under it when it is a folder the reset walks into.
  const record = (path: string): void => {
    const stat = fs.lstat(path)
    const kind = kindOf(fs, stat.mode)
    const entry = Object.create(null) as BootEntry
    entry.kind = kind
    entry.mode = stat.mode
    entry.rdev = stat.rdev
    if (kind === 'file' && !inLib(path)) entry.data = fs.readFile(path, { encoding: 'binary' })
    if (kind === 'link') entry.target = fs.readlink(path)
    paths.push(path)
    entries[path] = entry
    if (kind === 'dir' && path !== PROC) {
      for (const name of fs.readdir(path)) {
        const child = join(path, name)
        if (!isDots(name) && child !== SCRATCH) record(child)
      }
    }
  }
  withoutPermissions(fs, () => record('/'))
  return { paths, entries, cwd: fs.cwd() }
}

// Says whether what is at a path now is the same kind of thing that was there at boot (the same link target, the same device).
function sameAsBoot(fs: Fs, path: string, stat: Stat, boot: BootEntry): boolean {
  const kind = kindOf(fs, stat.mode)
  if (kind !== boot.kind) return false
  if (kind === 'link') return fs.readlink(path) === boot.target
  if (kind === 'node') return stat.rdev === boot.rdev && stat.mode === boot.mode
  return true
}

// Deletes, under a folder, every path that wasn't there at boot or is now a different kind of thing, walking into the folders that were there at boot.
function sweep(fs: Fs, snapshot: FileSnapshot, folder: string): void {
  const names = fs.readdir(folder)
  for (let i = 0; i < names.length; i += 1) {
    if (isDots(names[i])) continue
    const path = join(folder, names[i])
    const boot = snapshot.entries[path]
    const stat = fs.lstat(path)
    if (boot === undefined || !sameAsBoot(fs, path, stat, boot)) removeTree(fs, path)
    else if (boot.kind === 'dir' && path !== PROC) sweep(fs, snapshot, path)
  }
}

// Puts one boot path back: makes it if it is missing and gives it its boot permissions; a file outside /lib also gets its boot bytes, and a missing /lib file stays missing.
function putBack(fs: Fs, path: string, boot: BootEntry): void {
  const missing = look(fs, path) === null
  if (boot.kind === 'link') {
    if (missing) fs.symlink(boot.target ?? '', path)
    return
  }
  if (missing && boot.kind === 'dir') fs.mkdir(path, boot.mode)
  if (missing && boot.kind === 'node') fs.mknod(path, boot.mode, boot.rdev)
  if (boot.kind === 'file') {
    if (boot.data !== undefined) fs.writeFile(path, boot.data)
    else if (missing) return
  }
  fs.chmod(path, boot.mode)
}

// Puts the file system back to the boot snapshot: deletes what a round added anywhere (the scratch folder and new paths under /lib included) or swapped, puts back what it removed and its permissions, puts back the bytes of every file outside /lib, and sets the boot working folder again.
export function restoreFiles(fs: Fs, snapshot: FileSnapshot): void {
  withoutPermissions(fs, () => {
    fs.chdir('/')
    sweep(fs, snapshot, '/')
    const paths = snapshot.paths
    for (let i = 0; i < paths.length; i += 1) {
      const boot = snapshot.entries[paths[i]]
      if (boot !== undefined) putBack(fs, paths[i], boot)
    }
    fs.chdir(snapshot.cwd)
  })
}
