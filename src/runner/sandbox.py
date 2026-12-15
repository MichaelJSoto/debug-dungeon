# Programmer: Michael Soto
# Date: 2026-12-14
# Version: 1.0
# Intent: The sandbox's import blocker: a sys.meta_path finder that refuses the blocked modules, and boot steps that drop any copy Pyodide already imported, cut what still leads to it and take away sys.addaudithook.
# Decision: The worker runs this file into a fresh namespace before every round and puts a brand new finder first, so a round that rewrites the finder's class or empties sys.meta_path cannot carry that into the next round; at boot, sever() empties every leftover blocked module and every JsLoader found through gc, because dropping them from sys.modules does not free them and gc.get_objects() would still hand a round the Pyodide API; seal() deletes addaudithook from sys and from the builtin module cache gc can see, because an audit hook can never be removed and would run round code after every reset.

import sys


class BlockedImport:
    """A meta path finder that raises ImportError for each blocked module and its submodules."""

    # Keeps the blocked top-level names and the message to raise.
    def __init__(self, blocked, message):
        self.blocked = frozenset(blocked)
        self.message = message

    # Refuses a blocked module or any of its submodules, and passes on everything else.
    def find_spec(self, name, path=None, target=None):
        if name.partition(".")[0] in self.blocked:
            raise ImportError(self.message)
        return None


# Removes every blocked module, and its submodules, that is already in sys.modules, so an import cannot reach it from the cache.
def forget(blocked):
    for name in list(sys.modules):
        if name.partition(".")[0] in blocked:
            del sys.modules[name]


# Cuts the references Python still holds to the JS side once the blocked modules are forgotten: every JsLoader lets go of its
# JsProxy (the Pyodide API and its internal API), and every leftover module of a blocked package is emptied, which drops what
# it imported from them (webloop's scheduleCallback, the package loader's loadedPackages and the rest).
def sever(blocked):
    import gc
    from _pyodide._importhook import JsLoader

    module_type = type(sys)
    for obj in gc.get_objects():
        if isinstance(obj, JsLoader):
            obj.jsproxy = None
        elif isinstance(obj, module_type):
            name = obj.__dict__.get("__name__")
            if isinstance(name, str) and name.partition(".")[0] in blocked and sys.modules.get(name) is not obj:
                obj.__dict__.clear()


# Takes sys.addaudithook out of reach for good: deletes it from sys and from every other dict that holds that same builtin
# under its own name (the interpreter's cached copy of the sys module, which gc.get_objects(), _imp.create_builtin and
# importlib.reload would otherwise hand back). Nothing in the harness or the standard library it uses adds audit hooks.
def seal():
    import gc

    hook = sys.__dict__.get("addaudithook")
    if hook is None:
        return
    for obj in gc.get_objects():
        if type(obj) is dict and obj.get("addaudithook") is hook:
            del obj["addaudithook"]
    sys.__dict__.pop("addaudithook", None)
