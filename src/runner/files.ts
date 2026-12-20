/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: The sandbox's file walls: a fresh scratch folder for every round, and a reset that puts Pyodide's in-memory file system back to how it was at boot, outside the standard library.
 * Decision: Everything here goes through Emscripten's FS object from JavaScript, never through Python's os or shutil, so nothing a round rewrites in Python can change how the cleanup runs. Permission checks are switched off while it works, so a folder a round locked with chmod can still be emptied, and every walk uses lstat, so a link a round planted (even one standing in for /tmp or the home folder) is removed as a link and never followed into /lib. The reset keeps a snapshot of every path outside /lib and /proc taken at boot (folders, the device files in /dev, and any file's bytes), deletes every path not in it, and puts back anything missing, its permissions and its contents; /tmp and the home folder are empty at boot today, so in practice they are emptied. /lib is left alone because rewriting the standard library is the known limit in docs/sandboxing.md, and /proc is the process's own view.
 */
import type { PyodideInterface } from 'pyodide'

/** The round's scratch folder: made fresh before every round, the working folder while the player's code runs, and removed after. */
export const SCRATCH = '/scratch'

/** Folders the reset never walks into: the standard library (the known limit) and the process's own view. */
const LEFT_ALONE = ['/lib', '/proc']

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

/** One path as it was at boot: its kind and mode, plus a file's bytes, a link's target or a device's number. */
interface BootEntry {
  kind: 'dir' | 'file' | 'link' | 'node'
  mode: number
  rdev: number
  data?: Uint8Array
  target?: string
}

/** The file system at boot: every path outside /lib and /proc in walk order (a folder before what it holds), and the working folder. */
export interface FileSnapshot {
  entries: Map<string, BootEntry>
  cwd: string
}

// Returns the Pyodide instance's Emscripten FS object with the methods the walls use.
export function fsOf(py: PyodideInterface): Fs {
  return py.FS as unknown as Fs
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
  return folder === '/' ? `/${name}` : `${folder}/${name}`
}

// Returns a folder's entries without . and ..
function children(fs: Fs, folder: string): string[] {
  return fs.readdir(folder).filter((name) => name !== '.' && name !== '..')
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
    for (const name of children(fs, path)) removeTree(fs, join(path, name))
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

// Records every path outside /lib and /proc as it is now (the scratch folder left out), with the bytes of any file, for restoreFiles to put back.
export function snapshotFiles(fs: Fs): FileSnapshot {
  const entries = new Map<string, BootEntry>()
  // Records one path, then the paths under it when it is a folder the reset walks into.
  const record = (path: string): void => {
    const stat = fs.lstat(path)
    const kind = kindOf(fs, stat.mode)
    const entry: BootEntry = { kind, mode: stat.mode, rdev: stat.rdev }
    if (kind === 'file') entry.data = fs.readFile(path, { encoding: 'binary' })
    if (kind === 'link') entry.target = fs.readlink(path)
    entries.set(path, entry)
    if (kind === 'dir' && !LEFT_ALONE.includes(path)) {
      for (const name of children(fs, path)) {
        const child = join(path, name)
        if (child !== SCRATCH) record(child)
      }
    }
  }
  withoutPermissions(fs, () => record('/'))
  return { entries, cwd: fs.cwd() }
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
  for (const name of children(fs, folder)) {
    const path = join(folder, name)
    const boot = snapshot.entries.get(path)
    const stat = fs.lstat(path)
    if (boot === undefined || !sameAsBoot(fs, path, stat, boot)) removeTree(fs, path)
    else if (boot.kind === 'dir' && !LEFT_ALONE.includes(path)) sweep(fs, snapshot, path)
  }
}

// Puts one boot path back: makes it if it is missing, then gives it its boot permissions and, for a file, its boot bytes.
function putBack(fs: Fs, path: string, boot: BootEntry): void {
  const missing = look(fs, path) === null
  if (boot.kind === 'link') {
    if (missing) fs.symlink(boot.target ?? '', path)
    return
  }
  if (missing && boot.kind === 'dir') fs.mkdir(path, boot.mode)
  if (missing && boot.kind === 'node') fs.mknod(path, boot.mode, boot.rdev)
  if (boot.kind === 'file') fs.writeFile(path, boot.data ?? new Uint8Array())
  fs.chmod(path, boot.mode)
}

// Puts the file system outside /lib and /proc back to the boot snapshot: deletes what a round added (the scratch folder included) or swapped, puts back what it removed, its permissions and its bytes, and sets the boot working folder again.
export function restoreFiles(fs: Fs, snapshot: FileSnapshot): void {
  withoutPermissions(fs, () => {
    fs.chdir('/')
    sweep(fs, snapshot, '/')
    for (const [path, boot] of snapshot.entries) putBack(fs, path, boot)
    fs.chdir(snapshot.cwd)
  })
}
