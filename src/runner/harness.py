# Programmer: Michael Soto
# Date: 2026-12-21
# Version: 1.8
# Intent: Runs a player's Python answer against one typed challenge and reports the tests, behavior checks, output and any error as JSON.
# Decision: Everything crosses the JS boundary as JSON text, and the player's code is compiled as "<your code>" so error lines come only from the player's own frames (or the def line when calling the entry fails), never from this file. Values are shown with repr, but printed text is shown as the lines the player would see, unless it holds something the eye would miss. Behavior checks read the parsed tree, never the text, so a word in a comment or a string can't pass or fail one; usesLoop counts comprehensions and generator expressions as loops. callsFunction looks only inside the last top-level def of the caller, the one Python keeps, and passes on any load of the callee's name there (a direct call, map(bite, ...), or an alias), but not one inside a nested def or lambda body, which may never run. A check's own why line, when it has one, is echoed into its result row for the screen to show under a failed rule. Version 1.4 (stage 5): the player's recursion limit is set only while the player's code runs (the program, each call into the player's function, and the repr, == and str the harness asks of the player's values and exceptions), with getrecursionlimit, setrecursionlimit and open captured when this file loads, so a missing base case is a normal RecursionError and the harness's own code always runs under the interpreter's limit; an exception message that can't be made reads as a stand-in instead of breaking the round. Each value test's files are written into the scratch folder just before that test (before the program, for a printed-output round), so a test can't lose its file to the test before it. Version 1.5 (stage 5): three tier 7 checks walk the tree the same way. usesRecursion follows callsFunction's rule with the function as both caller and callee, so a self call inside a nested def or lambda doesn't count; usesComprehension passes any list, set or dict comprehension or generator expression; usesWith passes any with statement, so a with that only wraps a file opened on the line before counts, since it still closes the file. Version 1.6 (stage 5 fix round 1): any with or async with counts as using with; the earlier rule that a with item must be a call failed a correct answer and then told the player the file was left open, which was untrue. Version 1.7 (stage 5 leftovers): usesRecursion follows the player's own top-level functions, so recursion through a helper (f calls g, which calls f) or inside a helper f hands the work to passes; it looks for a call cycle reachable from the named function, using the same reading of a body as callsFunction, so a nested def or lambda body still never counts and a recursive function the entry never calls lends it nothing. Version 1.8 (stage 6, Task 6): usesComprehension with a name looks only in that top-level def and the top-level defs it reaches through calls, the same reach usesRecursion follows (now shared as call_graph and reach), with bodies read the same way, so a comprehension in a helper the entry never calls no longer passes; a check with no name still passes any comprehension. Before a printed-output round runs, its tests' files are checked for a name two tests write with different text, since all of them are written before the one run and the later would win; a clash stops the round with an error named by the payload, before any file is written or any player code runs.

import ast
import json
import sys
from contextlib import redirect_stdout

PLAYER_FILE = "<your code>"
NO_MESSAGE = "<a message that can't be shown>"
get_limit = sys.getrecursionlimit
set_limit = sys.setrecursionlimit
write_open = open
OUTPUT_CAP = 10_000
REPR_CAP = 300
PRINTED_LINE_CAP = 10
TRY_NODES = (ast.Try, ast.TryStar) if hasattr(ast, "TryStar") else (ast.Try,)
COMPREHENSION_NODES = (ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp)
LOOP_NODES = (ast.For, ast.While) + COMPREHENSION_NODES
WITH_NODES = (ast.With, ast.AsyncWith)
SCOPE_NODES = (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)


class TooMuchOutput(BaseException):
    """Raised by the output sink past the cap; a BaseException so `except Exception` in player code cannot swallow it."""


class CappedOutput:
    """A stdout stand-in that keeps the first OUTPUT_CAP characters and stops the run past that."""

    # Starts empty and under the cap.
    def __init__(self):
        self.parts = []
        self.size = 0
        self.over = False

    # Keeps text up to the cap, then marks the round as over the cap and raises to stop it.
    def write(self, text):
        text = str(text)
        room = OUTPUT_CAP - self.size
        if len(text) > room:
            self.parts.append(text[:room])
            self.size = OUTPUT_CAP
            self.over = True
            raise TooMuchOutput()
        self.parts.append(text)
        self.size += len(text)
        return len(text)

    # Nothing is buffered, so flushing does nothing.
    def flush(self):
        pass

    # Returns everything kept so far.
    def text(self):
        return "".join(self.parts)


# Calls fn(*args) under the player's recursion limit and puts the harness's own limit back afterwards, even when fn raises.
def as_player(limit, fn, *args):
    saved = get_limit()
    set_limit(limit)
    try:
        return fn(*args)
    finally:
        set_limit(saved)


# Says whether a value the player's function returned equals the expected value, as a plain bool.
def same(value, expected):
    return bool(value == expected)


# Returns an exception's message, or a stand-in when the player's own __str__ fails.
def message_of(exc, limit):
    try:
        return as_player(limit, str, exc)
    except KeyboardInterrupt:
        raise
    except BaseException:
        return NO_MESSAGE


# Writes a value test's files, name to text, into the scratch folder.
def write_files(scratch, files):
    for name, text in files.items():
        with write_open(scratch + "/" + name, "w", encoding="utf-8") as f:
            f.write(text)


# Returns repr(value) cut to REPR_CAP characters, or a stand-in when the value's own repr fails.
def show(value):
    try:
        text = repr(value)
    except Exception:
        return "<a value that can't be shown>"
    return text if len(text) <= REPR_CAP else text[: REPR_CAP - 3] + "..."


# Says whether printed text has nothing the eye would miss, such as a space at the end of a line or a tab.
def easy_to_see(text):
    return all(line.isprintable() and line == line.rstrip() for line in text.split("\n"))


# Returns printed text on its own lines, cut to PRINTED_LINE_CAP lines and REPR_CAP characters.
def show_printed(text):
    lines = text.split("\n")
    kept = "\n".join(lines[:PRINTED_LINE_CAP])
    if len(kept) > REPR_CAP:
        return kept[: REPR_CAP - 3] + "..."
    return kept + "\n..." if len(lines) > PRINTED_LINE_CAP else kept


# Says whether the parsed code passes one behavior check.
def check_behavior(tree, check):
    kind = check["kind"]
    nodes = list(ast.walk(tree))
    if kind == "usesLoop":
        return any(isinstance(n, LOOP_NODES) for n in nodes)
    if kind == "usesIf":
        return any(isinstance(n, ast.If) for n in nodes)
    if kind == "noLibraryCall":
        name = check["name"]
        for n in nodes:
            if isinstance(n, ast.Call):
                f = n.func
                if (isinstance(f, ast.Name) and f.id == name) or (isinstance(f, ast.Attribute) and f.attr == name):
                    return False
        return True
    if kind == "usesTry":
        return any(isinstance(n, TRY_NODES) for n in nodes)
    if kind == "noGlobal":
        return not any(isinstance(n, (ast.Global, ast.Nonlocal)) for n in nodes)
    if kind == "callsFunction":
        return calls_function(tree, check["caller"], check["callee"])
    if kind == "usesRecursion":
        return recurses(tree, check["name"])
    if kind == "usesComprehension":
        if "name" in check:
            return uses_comprehension(tree, check["name"])
        return any(isinstance(n, COMPREHENSION_NODES) for n in nodes)
    if kind == "usesWith":
        return any(isinstance(n, WITH_NODES) for n in nodes)
    return False


# Yields node and every node under it that runs in the same scope: a def or lambda gives only its decorators and defaults, never its body.
def same_scope_nodes(node):
    if isinstance(node, SCOPE_NODES):
        outer = list(getattr(node, "decorator_list", []))
        outer += node.args.defaults + [d for d in node.args.kw_defaults if d is not None]
        for part in outer:
            yield from same_scope_nodes(part)
        return
    yield node
    for child in ast.iter_child_nodes(node):
        yield from same_scope_nodes(child)


# Says whether the last top-level def named caller loads callee by name in its own body, nested blocks included, nested def and lambda bodies left out.
def calls_function(tree, caller, callee):
    defs = [n for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == caller]
    if not defs:
        return False
    body = [n for stmt in defs[-1].body for n in same_scope_nodes(stmt)]
    return any(isinstance(n, ast.Name) and n.id == callee and isinstance(n.ctx, ast.Load) for n in body)


# Returns the last top-level def of each name, the one Python keeps.
def top_level_defs(tree):
    defs = {}
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            defs[node.name] = node
    return defs


# Returns the names a def's own body loads, nested blocks included, nested def and lambda bodies left out.
def names_loaded(fn):
    return {n.id for stmt in fn.body for n in same_scope_nodes(stmt) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load)}


# Returns each top-level def's name with the player's top-level defs its own body loads by name, the calls the reach below follows.
def call_graph(defs):
    return {each: names_loaded(fn) & set(defs) for each, fn in defs.items()}


# Returns every def reachable from start by one or more calls in the call graph.
def reach(calls, start):
    seen, todo = set(), list(calls[start])
    while todo:
        each = todo.pop()
        if each not in seen:
            seen.add(each)
            todo.extend(calls[each])
    return seen


# Says whether the top-level def named name recurses, directly or through the player's other top-level defs: some def it can reach leads back to itself.
def recurses(tree, name):
    defs = top_level_defs(tree)
    if name not in defs:
        return False
    calls = call_graph(defs)
    path = {name} | reach(calls, name)
    return any(each in reach(calls, each) for each in path)


# Says whether the top-level def named name, or a top-level def it reaches through calls, builds a comprehension or generator expression in its own body, nested def and lambda bodies left out.
def uses_comprehension(tree, name):
    defs = top_level_defs(tree)
    if name not in defs:
        return False
    path = {name} | reach(call_graph(defs), name)
    body = (n for each in path for stmt in defs[each].body for n in same_scope_nodes(stmt))
    return any(isinstance(n, COMPREHENSION_NODES) for n in body)


# Returns the file names two of a printed-output round's tests write with different text; all of them are written before its one program run, so the later one would win.
def clashing_files(value_tests):
    seen, clashes = {}, []
    for vt in value_tests:
        for name, text in vt.get("files", {}).items():
            if name in seen and seen[name] != text and name not in clashes:
                clashes.append(name)
            seen[name] = text
    return clashes


# Builds one behavior result row: the check's kind, whether it passed, and the check's why line when it has one.
def behavior_row(check, passed):
    row = {"kind": check["kind"], "passed": passed}
    if isinstance(check.get("why"), str):
        row["why"] = check["why"]
    return row


# Finds the player's line for an exception: a SyntaxError in the player's file uses its own lineno, anything else the last player frame.
def player_line(exc):
    if isinstance(exc, SyntaxError) and exc.filename == PLAYER_FILE:
        return exc.lineno
    line = None
    tb = exc.__traceback__
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == PLAYER_FILE:
            line = tb.tb_lineno
        tb = tb.tb_next
    return line


# Returns the line where the player's own function starts, or None when it wasn't defined in the player's code.
def def_line(fn):
    code = getattr(fn, "__code__", None)
    if code is not None and code.co_filename == PLAYER_FILE:
        return code.co_firstlineno
    return None


# Turns an exception from the player's code into the result's error fields and status; `blocked_message` is the import blocker's text, `limit` the player's recursion limit and `called` the entry the harness was calling, if any.
def describe_error(exc, blocked_message, limit, called=None):
    message = exc.msg if isinstance(exc, SyntaxError) else message_of(exc, limit)
    blocked = isinstance(exc, ImportError) and message == blocked_message
    line = player_line(exc)
    if line is None and called is not None:
        line = def_line(called)
    error = {"name": type(exc).__name__, "line": line, "message": message}
    return ("blocked" if blocked else "error"), error


# Returns the Python-style call label for a function test, such as bug_size(15).
def call_label(name, args):
    return name + "(" + ", ".join(show(a) for a in args) + ")"


# Runs the player's code against the challenge in the payload and returns the result as JSON.
def run(payload_json):
    payload = json.loads(payload_json)
    code = payload["code"]
    entry = payload["entry"]
    value_tests = payload["valueTests"]
    checks = payload["behaviorChecks"]
    blocked_message = payload["blockedMessage"]
    limit = payload["recursionLimit"]
    scratch = payload["scratch"]
    file_clash = payload["fileClash"]
    result = {"status": "failed", "tests": [], "behavior": [], "stdout": ""}

    try:
        compiled = compile(code, PLAYER_FILE, "exec")
        tree = ast.parse(code, PLAYER_FILE)
    except SyntaxError as exc:
        result["behavior"] = [behavior_row(c, False) for c in checks]
        result["status"], result["error"] = describe_error(exc, blocked_message, limit)
        return json.dumps(result)

    result["behavior"] = [behavior_row(c, check_behavior(tree, c)) for c in checks]
    clashes = clashing_files(value_tests) if entry["kind"] == "stdout" else []
    if clashes:
        result["status"] = "error"
        result["error"] = {"name": file_clash, "line": None, "message": "two tests need different files named " + ", ".join(clashes)}
        return json.dumps(result)
    out = CappedOutput()
    namespace = {"__name__": "__main__"}
    tests = result["tests"]
    calling = None

    try:
        with redirect_stdout(out):
            if entry["kind"] == "stdout":
                for vt in value_tests:
                    write_files(scratch, vt.get("files", {}))
            as_player(limit, exec, compiled, namespace)
            if not out.over and entry["kind"] == "function":
                name = entry["name"]
                fn = namespace.get(name)
                if not callable(fn):
                    got = "no function named " + name if fn is None else name + " is a " + type(fn).__name__ + ", not a function"
                    tests.append({"label": "def " + name, "passed": False, "expected": "a function named " + name, "got": got})
                else:
                    for vt in value_tests:
                        row = {"label": call_label(name, vt["args"]), "passed": False, "expected": show(vt["expected"]), "got": ""}
                        tests.append(row)
                        write_files(scratch, vt.get("files", {}))
                        calling = fn
                        value = as_player(limit, fn, *vt["args"])
                        calling = None
                        if out.over:
                            break
                        row["got"] = as_player(limit, show, value)
                        row["passed"] = as_player(limit, same, value, vt["expected"])
    except TooMuchOutput:
        pass
    except KeyboardInterrupt:
        raise
    except BaseException as exc:
        result["status"], result["error"] = describe_error(exc, blocked_message, limit, calling)
        if tests and tests[-1]["got"] == "":
            tests[-1]["got"] = type(exc).__name__

    result["stdout"] = out.text()
    if out.over:
        tests.append({"label": "output", "passed": False, "expected": "10,000 characters or fewer", "got": "Too much output"})
        result["status"] = "failed"
        result.pop("error", None)
        return json.dumps(result)
    if "error" in result:
        return json.dumps(result)

    if entry["kind"] == "stdout":
        printed = out.text().strip()
        for vt in value_tests:
            want = vt["stdout"].strip()
            write = show_printed if easy_to_see(want) and easy_to_see(printed) else show
            tests.append({"label": "output", "passed": printed == want, "expected": write(want), "got": write(printed)})

    all_passed = all(t["passed"] for t in tests) and all(b["passed"] for b in result["behavior"])
    result["status"] = "passed" if tests and all_passed else "failed"
    return json.dumps(result)
