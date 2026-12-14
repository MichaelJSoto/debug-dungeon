# Programmer: Michael Soto
# Date: 2026-12-14
# Version: 1.0
# Intent: The sandbox's import blocker: a sys.meta_path finder that refuses the blocked modules, and a boot step that drops any copy Pyodide already imported.
# Decision: The worker runs this file into a fresh namespace before every round and puts a brand new finder first, so a round that rewrites the finder's class or empties sys.meta_path cannot carry that into the next round.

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
